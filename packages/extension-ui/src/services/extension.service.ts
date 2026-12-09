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

import type { ExtensionPermission, IContributionRegistry, IExtensionCatalog, IExtensionCatalogEntry, IExtensionChangeEvent, IExtensionDescription, IExtensionHostService, IExtensionLifecycleService, IExtensionService, IPermissionService, PermissionGrant } from '@termlnk/extension';
import type { Observable } from 'rxjs';
import { Disposable, ILogService } from '@termlnk/core';
import { ExtensionStatus, IContributionRegistry as IContributionRegistryId, IExtensionCatalogService, IExtensionDataService, IExtensionHostService as IExtensionHostServiceId, IExtensionLifecycleService as IExtensionLifecycleServiceId, IPermissionService as IPermissionServiceId, parseActivationEvent } from '@termlnk/extension';
import { retry, Subject } from 'rxjs';

const CATALOG_RETRY_DELAY_MS = 1000;

interface IAcceptedCatalog {
  readonly epoch: string;
  readonly revision: number;
  readonly entries: ReadonlyMap<string, IExtensionCatalogEntry>;
}

/**
 * Runs this client's extensions. Which extensions exist and whether they are enabled is owned by
 * main (`IExtensionCatalogService`); every client, including the one that made a change,
 * reconciles against the latest catalog.
 */
export class ExtensionService extends Disposable implements IExtensionService {
  private readonly _onChange$ = new Subject<IExtensionChangeEvent>();
  readonly onChange$: Observable<IExtensionChangeEvent> = this._onChange$.asObservable();

  private readonly _extensions = new Map<string, IExtensionDescription>();
  /** Reconciliation and restarts of one extension run one at a time. */
  private readonly _queues = new Map<string, Promise<void>>();
  private readonly _firedEvents = new Set<string>();
  private _catalog: IAcceptedCatalog | null = null;
  private _initialization: Promise<void> | null = null;

  constructor(
    @ILogService private readonly _logService: ILogService,
    @IExtensionCatalogService private readonly _catalogService: IExtensionCatalogService,
    @IExtensionHostServiceId private readonly _hostService: IExtensionHostService,
    @IContributionRegistryId private readonly _contributionRegistry: IContributionRegistry,
    @IExtensionLifecycleServiceId private readonly _lifecycleService: IExtensionLifecycleService,
    @IPermissionServiceId private readonly _permissionService: IPermissionService,
    @IExtensionDataService private readonly _dataService: IExtensionDataService
  ) {
    super();

    // Main broadcasts every persisted decision change, including ones made in other windows, web tabs or by sync.
    this.disposeWithMe(this._dataService.permissionChanged$.subscribe(({ extensionId, permission, decision }) => {
      void this._applyPermission(extensionId, permission, decision);
    }));
  }

  initialize(): Promise<void> {
    this._initialization ??= this._initialize();
    return this._initialization;
  }

  async activateByEvent(event: string): Promise<void> {
    this._firedEvents.add(event);
    for (const desc of [...this._extensions.values()]) {
      if (this._isPending(desc) && listensTo(desc, event)) {
        await this._activateExtension(desc);
      }
    }
  }

  getExtensions(): IExtensionDescription[] {
    return [...this._extensions.values()];
  }

  getExtension(extensionId: string): IExtensionDescription | undefined {
    return this._extensions.get(extensionId);
  }

  async enableExtension(extensionId: string): Promise<void> {
    await this._accept(await this._catalogService.enable(extensionId));
  }

  async disableExtension(extensionId: string): Promise<void> {
    await this._accept(await this._catalogService.disable(extensionId));
  }

  async uninstallExtension(extensionId: string): Promise<void> {
    await this._accept(await this._catalogService.uninstall(extensionId));
  }

  async loadLocalExtension(path: string): Promise<void> {
    this._logService.log('[ExtensionService]', `Loading local extension from: ${path}`);
    await this._accept(await this._catalogService.addDevExtension(path));
  }

  async installRemoteExtension(input: { extensionId: string; npmPackage: string; version: string }): Promise<void> {
    this._logService.log('[ExtensionService]', `Installing remote extension ${input.extensionId} from ${input.npmPackage}@${input.version}`);
    await this._accept(await this._catalogService.install(input));
  }

  async removeLocalExtension(extensionId: string): Promise<void> {
    await this._accept(await this._catalogService.removeDevExtension(extensionId));
  }

  async reloadExtension(extensionId: string): Promise<void> {
    if (!this._extensions.has(extensionId)) {
      return;
    }

    this._logService.log('[ExtensionService]', `Reloading extension: ${extensionId}`);
    try {
      await this._accept(await this._catalogService.rescan(extensionId), extensionId);
    } catch (err) {
      const desc = this._extensions.get(extensionId);
      if (desc) {
        this._setStatus(desc, ExtensionStatus.Error, errorMessage(err));
        this._onChange$.next({ extensionId, kind: 'deactivated' });
      }
      this._logService.error('[ExtensionService]', `Failed to reload extension ${extensionId}`, err);
    }
  }

  async setPermission(extensionId: string, permission: ExtensionPermission, decision: PermissionGrant): Promise<void> {
    if (!this._permissionService.getDeclared(extensionId).includes(permission)) {
      return;
    }
    await this._dataService.setPermissionDecision(extensionId, permission, decision);
    await this._applyPermission(extensionId, permission, decision);
  }

  override dispose(): void {
    this._onChange$.complete();
    this._extensions.clear();
    this._queues.clear();
    this._firedEvents.clear();
    super.dispose();
  }

  private async _initialize(): Promise<void> {
    this._logService.log('[ExtensionService]', 'Initializing extension system...');

    await new Promise<void>((resolve) => {
      let first = true;
      this.disposeWithMe(this._catalogService.catalog$.pipe(
        retry({ delay: CATALOG_RETRY_DELAY_MS })
      ).subscribe((catalog) => {
        const reconciled = this._accept(catalog);
        if (first) {
          first = false;
          resolve(reconciled);
        }
      }));
    });
    this._logService.log('[ExtensionService]', `Found ${this._extensions.size} extension(s)`);

    await this.activateByEvent('*');
  }

  /**
   * Adopts `catalog` unless a newer one from the same main instance was already seen (mutation
   * results and the stream race), then reconciles every known extension against the latest.
   */
  private _accept(catalog: IExtensionCatalog, reloadId?: string): Promise<void> {
    const current = this._catalog;
    if (!current || current.epoch !== catalog.epoch || catalog.revision > current.revision) {
      this._catalog = {
        epoch: catalog.epoch,
        revision: catalog.revision,
        entries: new Map(catalog.extensions.map((entry) => [entry.description.id, entry])),
      };
    }

    const ids = new Set([...this._extensions.keys(), ...this._catalog!.entries.keys()]);
    return Promise.all([...ids].map((id) => this._enqueue(id, () => this._reconcile(id, id === reloadId)))).then(() => {});
  }

  private async _reconcile(extensionId: string, reload: boolean): Promise<void> {
    const entry = this._catalog?.entries.get(extensionId);
    const existing = this._extensions.get(extensionId);

    if (existing && (!entry || reload || isReplaced(existing, entry.description))) {
      // Unlisted first, so `activateByEvent` cannot pick it up while it is torn down.
      this._extensions.delete(extensionId);
      await this._teardown(existing);
      if (!entry) {
        this._forget(extensionId);
        return;
      }
    }
    if (!entry) {
      return;
    }

    let desc = this._extensions.get(extensionId);
    const added = !desc;
    if (!desc) {
      desc = { ...entry.description, status: ExtensionStatus.Discovered };
      this._extensions.set(extensionId, desc);
      await this._seedPermissions(desc);
    }

    if (!entry.enabled) {
      if (desc.status !== ExtensionStatus.Disabled) {
        await this._teardown(desc);
        this._setStatus(desc, ExtensionStatus.Disabled);
        this._onChange$.next({ extensionId, kind: added ? 'installed' : 'disabled' });
      }
      return;
    }

    if (desc.status !== ExtensionStatus.Discovered && desc.status !== ExtensionStatus.Disabled) {
      return;
    }
    this._setStatus(desc, ExtensionStatus.Installed);
    this._registerContributions(desc);
    this._onChange$.next({ extensionId, kind: added ? 'installed' : 'enabled' });
    if ([...this._firedEvents].some((event) => listensTo(desc, event))) {
      await this._activateExtension(desc);
    }
  }

  /** Rebuilds a running extension so everything it registered reflects the new decision. */
  private _applyPermission(extensionId: string, permission: ExtensionPermission, decision: PermissionGrant): Promise<void> {
    const entry = this._catalog?.entries.get(extensionId);
    if (!entry || !this._extensions.has(extensionId) || !this._permissionService.getDeclared(extensionId).includes(permission)) {
      return Promise.resolve();
    }
    if (this._permissionService.check(extensionId, permission) === decision) {
      return this._queues.get(extensionId) ?? Promise.resolve();
    }
    this._permissionService.setDecision(extensionId, permission, decision);
    return entry.enabled ? this._enqueue(extensionId, () => this._restart(extensionId)) : Promise.resolve();
  }

  private async _restart(extensionId: string): Promise<void> {
    const desc = this._extensions.get(extensionId);
    if (!desc || !this._catalog?.entries.get(extensionId)?.enabled || (desc.status !== ExtensionStatus.Activated && desc.status !== ExtensionStatus.Error)) {
      return;
    }

    this._logService.log('[ExtensionService]', `Restarting extension after a permission change: ${extensionId}`);
    await this._teardown(desc);
    this._setStatus(desc, ExtensionStatus.Installed);
    this._registerContributions(desc);
    await this._activateExtension(desc);
  }

  private _enqueue(extensionId: string, work: () => Promise<void>): Promise<void> {
    const run = (this._queues.get(extensionId) ?? Promise.resolve())
      .then(work)
      .catch((err) => this._logService.error('[ExtensionService]', `Failed to update extension ${extensionId}`, err));
    this._queues.set(extensionId, run);
    void run.then(() => {
      if (this._queues.get(extensionId) === run) {
        this._queues.delete(extensionId);
      }
    });
    return run;
  }

  private _isPending(desc: IExtensionDescription): boolean {
    return this._extensions.get(desc.id) === desc
      && (desc.status === ExtensionStatus.Installed || desc.status === ExtensionStatus.Deactivated);
  }

  private async _activateExtension(desc: IExtensionDescription): Promise<void> {
    this._setStatus(desc, ExtensionStatus.Activating);
    try {
      await this._hostService.activateExtension(desc);
      this._setStatus(desc, ExtensionStatus.Activated);
      this._onChange$.next({ extensionId: desc.id, kind: 'activated' });
    } catch (err) {
      this._setStatus(desc, ExtensionStatus.Error, errorMessage(err));
      this._logService.error(
        '[ExtensionService]',
        `Failed to activate extension ${desc.id}`,
        err
      );
    }
  }

  private async _deactivateIfActive(desc: IExtensionDescription): Promise<void> {
    if (desc.status !== ExtensionStatus.Activated && desc.status !== ExtensionStatus.Activating) {
      return;
    }

    this._setStatus(desc, ExtensionStatus.Deactivating);
    try {
      await this._hostService.deactivateExtension(desc.id);
      this._setStatus(desc, ExtensionStatus.Deactivated);
      this._onChange$.next({ extensionId: desc.id, kind: 'deactivated' });
    } catch (err) {
      this._setStatus(desc, ExtensionStatus.Error, errorMessage(err));
      this._logService.error(
        '[ExtensionService]',
        `Failed to deactivate extension ${desc.id}`,
        err
      );
    }
  }

  private async _teardown(desc: IExtensionDescription): Promise<void> {
    await this._deactivateIfActive(desc);
    this._contributionRegistry.unregisterContributions(desc.id);
  }

  private _registerContributions(desc: IExtensionDescription): void {
    if (desc.manifest.contributes) {
      this._contributionRegistry.registerContributions(desc);
    }
  }

  private _forget(extensionId: string): void {
    this._extensions.delete(extensionId);
    this._permissionService.clear(extensionId);
    this._lifecycleService.remove(extensionId);
    this._onChange$.next({ extensionId, kind: 'uninstalled' });
  }

  private _setStatus(desc: IExtensionDescription, status: ExtensionStatus, error?: string): void {
    desc.status = status;
    desc.error = error;
    this._lifecycleService.setStatus(desc.id, status, error);
  }

  private async _seedPermissions(desc: IExtensionDescription): Promise<void> {
    const permissions = desc.manifest.permissions ?? [];
    this._permissionService.clear(desc.id);
    if (permissions.length === 0) {
      return;
    }
    this._permissionService.declare(desc.id, permissions);

    try {
      const decisions = await this._dataService.getPermissionDecisions(desc.id);
      for (const [permission, decision] of Object.entries(decisions)) {
        if (decision && permissions.includes(permission as ExtensionPermission)) {
          this._permissionService.setDecision(desc.id, permission as ExtensionPermission, decision);
        }
      }
    } catch (err) {
      this._logService.error('[ExtensionService]', `Failed to load permission decisions for ${desc.id}`, err);
    }
  }
}

function listensTo(desc: IExtensionDescription, event: string): boolean {
  return desc.manifest.activationEvents.some((ae) => ae === event || parseActivationEvent(ae).type === event);
}

/** A different manifest or location means different code and contributions, so it is reloaded. */
function isReplaced(current: IExtensionDescription, next: IExtensionDescription): boolean {
  return current.extensionPath !== next.extensionPath
    || Boolean(current.isDev) !== Boolean(next.isDev)
    || JSON.stringify(current.manifest) !== JSON.stringify(next.manifest);
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
