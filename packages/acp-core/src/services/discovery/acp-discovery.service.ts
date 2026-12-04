/**
 * Copyright 2026-present Termlnk
 *
 * Licensed under the PolyForm Noncommercial License 1.0.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://polyformproject.org/licenses/noncommercial/1.0.0
 *
 * Use of this software for any commercial purpose is prohibited.
 * The software is provided "AS IS", WITHOUT WARRANTY OR CONDITION OF ANY KIND,
 * either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import type {
  ACPProviderAvailability,
  IACPDiscoveryService,
  IACPPluginConfig,
  IACPProviderCapabilities,
  IACPProviderDescriptor,
  IACPProviderStatus,
} from '@termlnk/acp';
import type { Observable } from 'rxjs';
import type { IACPCorePluginConfig } from '../../controllers/config.schema';
import type { PackageDistribution } from '../install/agent-installer';
import type { IInstallProxy } from '../install/proxy-env';
import process from 'node:process';
import {
  ACP_PLUGIN_CONFIG_KEY,
  ACP_PROVIDER_CATALOG,
  ACP_PROVIDER_REGISTRY,
  compareForMenu,
  DEFAULT_INSTALL_TIMEOUT_MS,
  DEFAULT_PROBE_TIMEOUT_MS,
  isLaunchable,
} from '@termlnk/acp';
import { Disposable, IConfigService, ILogService, Inject } from '@termlnk/core';
import { ConfigRepository } from '@termlnk/database';
import { NETWORK_PLUGIN_CONFIG_KEY } from '@termlnk/network';
import { BehaviorSubject, map } from 'rxjs';
import { ACP_CORE_PLUGIN_CONFIG_KEY, defaultPluginConfig } from '../../controllers/config.schema';
import { installAgent, pruneStaleInstall, removeAgentInstall } from '../install/agent-installer';
import { toProxyEnv } from '../install/proxy-env';
import { probeProviderCapabilities } from './acp-capability-probe';
import { resolveLoginShellEnv } from './login-shell-env';
import { resolveBinaryOnPath } from './probe-binary';
import { resolveProviderAvailability } from './provider-availability';

type RecordField = 'providerCapabilities' | 'customModels';

export class ACPDiscoveryService extends Disposable implements IACPDiscoveryService {
  private readonly _providers$ = new BehaviorSubject<IACPProviderStatus[]>([]);
  readonly providers$: Observable<IACPProviderStatus[]> = this._providers$.asObservable();
  readonly launchableProviders$: Observable<IACPProviderStatus[]> = this.providers$.pipe(
    map((list) => list.filter(isLaunchable).sort(compareForMenu))
  );

  private _refreshing: Promise<void> | null = null;
  private _shellEnv: Record<string, string> = { ...process.env } as Record<string, string>;
  private readonly _probing = new Map<string, Promise<IACPProviderCapabilities>>();
  private readonly _installs = new Map<string, { promise: Promise<void>; abort: AbortController }>();
  /** Last failed install per provider, shown until the next attempt. */
  private readonly _installErrors = new Map<string, string>();

  constructor(
    @IConfigService private readonly _configService: IConfigService,
    @ILogService private readonly _logService: ILogService,
    @Inject(ConfigRepository) private readonly _configRepository: ConfigRepository
  ) {
    super();
    void this.refresh();
  }

  get providers(): IACPProviderStatus[] {
    return this._providers$.getValue();
  }

  get launchableProviders(): IACPProviderStatus[] {
    return this.providers.filter(isLaunchable).sort(compareForMenu);
  }

  getProvider(id: string): IACPProviderStatus | undefined {
    return this._providers$.getValue().find((p) => p.descriptor.id === id);
  }

  async refresh(): Promise<void> {
    if (this._refreshing) {
      return this._refreshing;
    }
    this._refreshing = this._doRefresh().finally(() => {
      this._refreshing = null;
    });
    return this._refreshing;
  }

  async addProvider(id: string): Promise<void> {
    if (ACP_PROVIDER_CATALOG.some((p) => p.id === id)) {
      throw new Error(`Provider is built in: ${id}`);
    }
    if (!ACP_PROVIDER_REGISTRY.some((p) => p.id === id)) {
      throw new Error(`Unknown registry provider: ${id}`);
    }
    const added = await this._loadAdded();
    if (added.includes(id)) {
      return;
    }
    await this._persist('addedProviders', [...added, id]);
    await this.refresh();
  }

  async removeProvider(id: string): Promise<void> {
    const added = await this._loadAdded();
    if (!added.includes(id)) {
      return;
    }
    const install = this._installs.get(id);
    if (install) {
      install.abort.abort();
      await install.promise.catch(() => undefined);
    }
    await this._persist('addedProviders', added.filter((p) => p !== id));
    // Leftover capability / model entries would resurface if the id is re-added.
    await this._patchRecord<IACPProviderCapabilities>('providerCapabilities', (record) => {
      delete record[id];
    });
    await this._patchRecord<string[]>('customModels', (record) => {
      delete record[id];
    });
    this._installErrors.delete(id);
    await removeAgentInstall(this._agentsDir(), id).catch((err) => {
      this._logService.warn(`[ACPDiscovery] failed to delete install of ${id}`, err);
    });
    await this.refresh();
  }

  async install(id: string): Promise<void> {
    // The login-shell env (PATH to npm / uv) is resolved by refresh.
    if (this._refreshing) {
      await this._refreshing;
    }
    // Synchronous from here until the entry is registered.
    const inFlight = this._installs.get(id);
    if (inFlight) {
      return inFlight.promise;
    }
    const status = this.getProvider(id);
    if (!status) {
      throw new Error(`Unknown ACP provider: ${id}`);
    }
    const distribution = status.descriptor.distribution;
    if (distribution.type === 'command') {
      throw new Error(`${status.descriptor.title} is installed by the user, not by Termlnk`);
    }

    // Registered before the attempt starts so availability reads as installing
    // from the first frame and a second click joins this attempt.
    const entry = { abort: new AbortController(), promise: Promise.resolve() };
    this._installs.set(id, entry);
    entry.promise = this._runInstall(status.descriptor, distribution, entry.abort.signal);
    return entry.promise;
  }

  private async _runInstall(
    descriptor: IACPProviderDescriptor,
    distribution: PackageDistribution,
    signal: AbortSignal
  ): Promise<void> {
    const id = descriptor.id;
    this._installErrors.delete(id);
    this._setAvailability(id, { state: 'installing' });
    try {
      const toolchainPath = resolveBinaryOnPath(distribution.type, this._shellEnv);
      if (!toolchainPath) {
        throw new Error(`${distribution.type} was not found on PATH; it is needed to install ${descriptor.title}`);
      }
      const proxy = await this._configRepository.getField<IInstallProxy>(NETWORK_PLUGIN_CONFIG_KEY, 'proxy');
      const manifest = await installAgent({
        agentsDir: this._agentsDir(),
        providerId: id,
        distribution,
        toolchainPath,
        env: { ...this._shellEnv, ...toProxyEnv(proxy) },
        timeoutMs: DEFAULT_INSTALL_TIMEOUT_MS,
        signal,
      });
      this._logService.log(`[ACPDiscovery] installed ${manifest.package}@${manifest.version} for ${id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this._installErrors.set(id, message);
      this._logService.error(`[ACPDiscovery] install of ${id} failed: ${message}`);
      throw err;
    } finally {
      this._installs.delete(id);
      await this._reprobe(id);
    }
  }

  async setProviderEnabled(id: string, enabled: boolean): Promise<void> {
    const disabled = new Set(await this._loadDisabled());
    if (enabled) {
      disabled.delete(id);
    } else {
      disabled.add(id);
    }
    await this._persist('disabledProviders', [...disabled]);
    this._providers$.next(
      this.providers.map((p) => (p.descriptor.id === id ? { ...p, enabled } : p))
    );
  }

  async probeCapabilities(id: string, force = false): Promise<IACPProviderCapabilities> {
    const status = this.getProvider(id);
    if (!status) {
      throw new Error(`Unknown ACP provider: ${id}`);
    }
    if (!force && status.capabilities) {
      return status.capabilities;
    }
    if (status.availability.state !== 'installed') {
      throw new Error(`${status.descriptor.title} is not installed`);
    }

    // Coalesce: the settings dialog can ask more than once for the same provider,
    // and each probe costs a process spawn.
    const inFlight = this._probing.get(id);
    if (inFlight) {
      return inFlight;
    }

    const cfg = this._configService.getConfig<IACPPluginConfig>(ACP_PLUGIN_CONFIG_KEY);
    const run = probeProviderCapabilities(
      {
        descriptor: status.descriptor,
        command: status.availability.command,
        env: this._shellEnv,
        handshakeTimeoutMs: cfg?.handshakeTimeoutMs,
      },
      this._logService
    )
      .then(async (probed) => {
        await this._patchRecord<IACPProviderCapabilities>('providerCapabilities', (record) => {
          record[id] = probed;
        });
        const merged = await this._withCustomModels(id, probed);
        this._providers$.next(
          this.providers.map((p) =>
            p.descriptor.id === id ? { ...p, capabilities: merged } : p
          )
        );
        return merged;
      })
      .finally(() => {
        this._probing.delete(id);
      });

    this._probing.set(id, run);
    return run;
  }

  async addCustomModel(providerId: string, modelId: string): Promise<void> {
    const trimmed = modelId.trim();
    if (!trimmed) {
      return;
    }
    await this._patchRecord<string[]>('customModels', (record) => {
      const existing = record[providerId] ?? [];
      if (!existing.includes(trimmed)) {
        record[providerId] = [...existing, trimmed];
      }
    });
    await this.refresh();
  }

  async removeCustomModel(providerId: string, modelId: string): Promise<void> {
    await this._patchRecord<string[]>('customModels', (record) => {
      const existing = record[providerId] ?? [];
      record[providerId] = existing.filter((id) => id !== modelId);
    });
    await this.refresh();
  }

  override dispose(): void {
    super.dispose();
    for (const install of this._installs.values()) {
      install.abort.abort();
    }
    this._installs.clear();
    this._installErrors.clear();
    this._providers$.complete();
    this._probing.clear();
  }

  private async _doRefresh(): Promise<void> {
    try {
      this._shellEnv = await resolveLoginShellEnv();
    } catch (err) {
      this._logService.warn('[ACPDiscovery] login-shell env resolve failed, using process.env', err);
      this._shellEnv = { ...process.env } as Record<string, string>;
    }

    const [added, disabled, capabilities] = await Promise.all([
      this._loadAdded(),
      this._loadDisabled(),
      this._loadRecord('providerCapabilities') as Promise<Record<string, IACPProviderCapabilities>>,
    ]);
    const disabledSet = new Set(disabled);
    const entries: Array<{ descriptor: IACPProviderDescriptor; source: IACPProviderStatus['source'] }> = [
      ...ACP_PROVIDER_CATALOG.map((descriptor) => ({ descriptor, source: 'builtin' as const })),
      // Ids that left the registry in an app update simply stop resolving.
      ...ACP_PROVIDER_REGISTRY
        .filter((descriptor) => added.includes(descriptor.id))
        .map((descriptor) => ({ descriptor, source: 'added' as const })),
    ];

    await Promise.all(entries.map(({ descriptor }) => this._pruneStaleInstall(descriptor)));

    const statuses = await Promise.all(
      entries.map(async ({ descriptor, source }): Promise<IACPProviderStatus> => {
        const cached = capabilities[descriptor.id];
        return {
          descriptor,
          source,
          availability: await this._resolveAvailability(descriptor),
          enabled: !disabledSet.has(descriptor.id),
          capabilities: cached ? await this._withCustomModels(descriptor.id, cached) : undefined,
        };
      })
    );

    this._providers$.next(statuses);
  }

  private async _pruneStaleInstall(descriptor: IACPProviderDescriptor): Promise<void> {
    if (this._installs.has(descriptor.id)) {
      return;
    }
    const { distribution } = descriptor;
    const packageName = distribution.type === 'command' ? undefined : distribution.package;
    await pruneStaleInstall(this._agentsDir(), descriptor.id, packageName).catch((err) => {
      this._logService.warn(`[ACPDiscovery] failed to prune stale install of ${descriptor.id}`, err);
    });
  }

  /** Re-checks one provider after its install settled. */
  private async _reprobe(id: string): Promise<void> {
    const status = this.getProvider(id);
    if (!status) {
      return;
    }
    this._setAvailability(id, await this._resolveAvailability(status.descriptor));
  }

  private async _resolveAvailability(descriptor: IACPProviderDescriptor): Promise<ACPProviderAvailability> {
    if (this._installs.has(descriptor.id)) {
      return { state: 'installing' };
    }
    const cfg = this._configService.getConfig<IACPPluginConfig>(ACP_PLUGIN_CONFIG_KEY);
    const availability = await resolveProviderAvailability(descriptor, {
      env: this._shellEnv,
      agentsDir: this._agentsDir(),
      probeTimeoutMs: cfg?.probeTimeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS,
    });
    const error = this._installErrors.get(descriptor.id);
    return availability.state === 'installable' && error ? { ...availability, error } : availability;
  }

  private _setAvailability(id: string, availability: ACPProviderAvailability): void {
    if (this._providers$.closed) {
      return;
    }
    this._providers$.next(
      this.providers.map((p) => (p.descriptor.id === id ? { ...p, availability } : p))
    );
  }

  private _agentsDir(): string {
    const cfg = this._configService.getConfig<IACPCorePluginConfig>(ACP_CORE_PLUGIN_CONFIG_KEY);
    return cfg?.agentsDir ?? defaultPluginConfig.agentsDir!;
  }

  /** Merges hand-added ids into a probed model list without duplicating them. */
  private async _withCustomModels(
    providerId: string,
    capabilities: IACPProviderCapabilities
  ): Promise<IACPProviderCapabilities> {
    const record = await this._loadRecord('customModels') as Record<string, string[]>;
    const custom = record[providerId] ?? [];
    if (custom.length === 0) {
      return capabilities;
    }
    const known = new Set(capabilities.models.map((m) => m.id));
    return {
      ...capabilities,
      models: [
        ...capabilities.models,
        ...custom.filter((id) => !known.has(id)).map((id) => ({ id, name: id, custom: true })),
      ],
    };
  }

  private async _loadAdded(): Promise<string[]> {
    const stored = await this._configRepository.getField<string[]>(
      ACP_PLUGIN_CONFIG_KEY,
      'addedProviders'
    );
    return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [];
  }

  private async _loadDisabled(): Promise<string[]> {
    const stored = await this._configRepository.getField<string[]>(
      ACP_PLUGIN_CONFIG_KEY,
      'disabledProviders'
    );
    return Array.isArray(stored) ? stored : [];
  }

  private async _loadRecord(field: RecordField): Promise<Record<string, unknown>> {
    const stored = await this._configRepository.getField<Record<string, unknown>>(
      ACP_PLUGIN_CONFIG_KEY,
      field
    );
    return stored && typeof stored === 'object' ? stored : {};
  }

  private async _patchRecord<T>(
    field: RecordField,
    patch: (record: Record<string, T>) => void
  ): Promise<void> {
    const record = (await this._loadRecord(field)) as Record<string, T>;
    patch(record);
    await this._persistRaw(field, record);
  }

  /**
   * Persisted fields live as subKeys under the single plugin config key, and the
   * in-memory config is kept in sync so synchronous readers see the same value.
   */
  private async _persist<K extends keyof IACPPluginConfig>(
    field: K,
    value: IACPPluginConfig[K]
  ): Promise<void> {
    await this._persistRaw(field, value);
  }

  private async _persistRaw(field: keyof IACPPluginConfig, value: unknown): Promise<void> {
    await this._configRepository.setField(ACP_PLUGIN_CONFIG_KEY, field, value);
    const cfg = this._configService.getConfig<IACPPluginConfig>(ACP_PLUGIN_CONFIG_KEY) ?? {};
    this._configService.setConfig(ACP_PLUGIN_CONFIG_KEY, { ...cfg, [field]: value });
  }
}
