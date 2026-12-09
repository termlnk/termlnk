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

import type { ExtensionPermission, IExtensionConfig, IExtensionDataService, IExtensionPermissionChange, PermissionGrant } from '@termlnk/extension';
import type { Observable } from 'rxjs';
import { Disposable, ILogService, Inject } from '@termlnk/core';
import { ConfigRepository, ISecretCipherService } from '@termlnk/database';
import { EXTENSION_PLUGIN_CONFIG_KEY } from '@termlnk/extension';
import { filter, Subject } from 'rxjs';

type PerExtensionField = 'globalState' | 'secrets' | 'permissionDecisions';
type FieldEntry<K extends PerExtensionField> = NonNullable<IExtensionConfig[K]>[string];
type PermissionDecisions = NonNullable<IExtensionConfig['permissionDecisions']>;

const PERMISSION_DECISIONS_FIELD = 'permissionDecisions';

export class ExtensionDataService extends Disposable implements IExtensionDataService {
  private _queue: Promise<unknown> = Promise.resolve();
  private _decisions: PermissionDecisions = {};

  private readonly _permissionChanged$ = new Subject<IExtensionPermissionChange>();
  readonly permissionChanged$: Observable<IExtensionPermissionChange> = this._permissionChanged$.asObservable();

  constructor(
    @Inject(ConfigRepository) private readonly _configRepository: ConfigRepository,
    @ISecretCipherService private readonly _cipher: ISecretCipherService,
    @ILogService private readonly _logService: ILogService
  ) {
    super();

    // Derived from storage so decisions written by WebDAV sync reach running clients as well.
    this._trackDecisions(async () => {
      this._decisions = await this._readDecisions();
    });
    this.disposeWithMe(this._configRepository.changed$.pipe(
      filter((e) => e.key === EXTENSION_PLUGIN_CONFIG_KEY && (e.subKey === undefined || e.subKey === PERMISSION_DECISIONS_FIELD))
    ).subscribe(() => this._trackDecisions(() => this._announceDecisionChanges())));
  }

  override dispose(): void {
    super.dispose();
    this._permissionChanged$.complete();
  }

  async getGlobalState(extensionId: string): Promise<Record<string, unknown>> {
    return { ...(await this._read('globalState', extensionId)) };
  }

  setGlobalState(extensionId: string, key: string, value: unknown): Promise<void> {
    return this._update('globalState', extensionId, (entry) => {
      if (value === undefined) {
        delete entry[key];
      } else {
        entry[key] = value;
      }
    });
  }

  async getSecret(extensionId: string, key: string): Promise<string | null> {
    const ciphertext = (await this._read('secrets', extensionId))[key];
    return ciphertext === undefined ? null : this._cipher.decrypt(ciphertext);
  }

  storeSecret(extensionId: string, key: string, value: string): Promise<void> {
    const ciphertext = this._cipher.encrypt(value);
    return this._update('secrets', extensionId, (entry) => {
      entry[key] = ciphertext;
    });
  }

  deleteSecret(extensionId: string, key: string): Promise<void> {
    return this._update('secrets', extensionId, (entry) => {
      delete entry[key];
    });
  }

  async getPermissionDecisions(extensionId: string): Promise<Partial<Record<ExtensionPermission, PermissionGrant>>> {
    return { ...(await this._read('permissionDecisions', extensionId)) };
  }

  setPermissionDecision(extensionId: string, permission: ExtensionPermission, decision: PermissionGrant): Promise<void> {
    return this._update('permissionDecisions', extensionId, (entry) => {
      entry[permission] = decision;
    });
  }

  async clear(extensionId: string): Promise<void> {
    for (const field of ['globalState', 'secrets', 'permissionDecisions'] as const) {
      await this._update(field, extensionId, (entry) => {
        for (const key of Object.keys(entry)) {
          delete (entry as Record<string, unknown>)[key];
        }
      });
    }
  }

  private async _read<K extends PerExtensionField>(field: K, extensionId: string): Promise<FieldEntry<K>> {
    await this._queue;
    const all = await this._configRepository.getField<IExtensionConfig[K]>(EXTENSION_PLUGIN_CONFIG_KEY, field);
    return (all?.[extensionId] ?? {}) as FieldEntry<K>;
  }

  private async _readDecisions(): Promise<PermissionDecisions> {
    return (await this._configRepository.getField<PermissionDecisions>(EXTENSION_PLUGIN_CONFIG_KEY, PERMISSION_DECISIONS_FIELD)) ?? {};
  }

  /** An absent decision means the declared default, `granted`. */
  private async _announceDecisionChanges(): Promise<void> {
    const previous = this._decisions;
    const next = await this._readDecisions();
    this._decisions = next;

    for (const extensionId of new Set([...Object.keys(previous), ...Object.keys(next)])) {
      const before = previous[extensionId] ?? {};
      const after = next[extensionId] ?? {};
      for (const permission of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<ExtensionPermission>) {
        const decision = after[permission] ?? 'granted';
        if ((before[permission] ?? 'granted') !== decision) {
          this._permissionChanged$.next({ extensionId, permission, decision });
        }
      }
    }
  }

  private _trackDecisions(work: () => Promise<void>): void {
    this._enqueue(work).catch((err) => this._logService.error('[ExtensionDataService]', 'Failed to read permission decisions', err));
  }

  private _enqueue(work: () => Promise<void>): Promise<void> {
    const task = this._queue.then(work);
    this._queue = task.catch(() => {});
    return task;
  }

  /** Read-modify-write of one shared field, serialized so concurrent writers never drop each other's keys. */
  private _update<K extends PerExtensionField>(field: K, extensionId: string, mutate: (entry: FieldEntry<K>) => void): Promise<void> {
    return this._enqueue(async () => {
      const all = { ...(await this._configRepository.getField<IExtensionConfig[K]>(EXTENSION_PLUGIN_CONFIG_KEY, field)) } as Record<string, FieldEntry<K>>;
      const entry = { ...all[extensionId] } as FieldEntry<K>;
      mutate(entry);
      if (Object.keys(entry).length === 0) {
        delete all[extensionId];
      } else {
        all[extensionId] = entry;
      }
      await this._configRepository.setField(EXTENSION_PLUGIN_CONFIG_KEY, field, all);
    });
  }
}
