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

import type { ISyncRowMetaEntity, ISyncRowMetaKey } from '@termlnk/database';
import type { IS3SyncTarget, ISyncError, ISyncPluginConfig, ISyncService, ISyncSettings, ISyncSettingsInput, ISyncState, ISyncTarget, ISyncTestResult, IWebDAVSyncTarget } from '@termlnk/sync';
import type { Observable } from 'rxjs';
import type { SyncResourceId } from '../common/constants';
import type { ISyncFileEncryption } from '../crypto/sync-file';
import type { ILocalMeta, IMergeResult } from '../merge/merge-resource';
import type { ISyncEncryptionHeader, ISyncFile, ISyncRecordMap, ISyncSnapshot } from '../models/snapshot';
import type { IRemoteSyncFile, WritePrecondition } from './transports/sync-transport';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { Disposable, ILogService, Inject, Many } from '@termlnk/core';
import { ConfigRepository, ISecretCipherService, SyncRowMetaRepository } from '@termlnk/database';
import { DEFAULT_S3_SYNC_TARGET, DEFAULT_WEBDAV_SYNC_TARGET, isSyncTargetComplete, SYNC_PLUGIN_CONFIG_KEY, SyncStatus } from '@termlnk/sync';
import { BehaviorSubject, debounceTime, interval, map, merge, Subject } from 'rxjs';
import { IResourceAdapter } from '../adapters/resource-adapter';
import { LOCAL_CHANGE_DEBOUNCE_MS, MAX_WRITE_ATTEMPTS, POLL_INTERVAL_MS, TOMBSTONE_TTL_MS } from '../common/constants';
import { SyncError, toSyncError } from '../common/sync-error';
import { createEncryptionHeader, deriveSyncKey } from '../crypto/sync-cipher';
import { parseSyncFile, readSnapshot, serializeSyncFile } from '../crypto/sync-file';
import { hashData } from '../merge/hash';
import { maxUpdatedAt, mergeResource } from '../merge/merge-resource';
import { ISyncTransport } from './transports/sync-transport';

interface ILocalKey {
  readonly key: Uint8Array;
  readonly salt: string;
}

interface IRemoteState {
  readonly file: IRemoteSyncFile | null;
  readonly parsed: ISyncFile | null;
  readonly snapshot: ISyncSnapshot | null;
}

interface IRunOptions {
  // null rewrites the remote in plaintext; a string makes sure it is encrypted with that
  // passphrase; undefined keeps an encrypted remote as is and encrypts a plaintext or new one
  // with the local passphrase, if any.
  readonly passphrase?: string | null;
}

interface ITargetEncryption {
  readonly encryption: ISyncFileEncryption | null;
  readonly changed: boolean;
}

const INITIAL_STATE: ISyncState = { status: SyncStatus.Disabled, lastSyncedAt: null, error: null, encrypted: false, atomicWrites: true };

// The remote passphrase is unknown to this device; the user has to unlock first.
class SyncLockedError extends SyncError {
  constructor(message: string) {
    super('wrong_passphrase', message);
  }
}

// Syncs the local resources against one JSON file on a WebDAV server or in an S3 bucket (one
// ISyncTransport per provider). Each run reads the file, merges it row by row with the local
// database (see mergeResource), applies remote wins locally and writes the merged file back
// with an ETag precondition. Runs are serialized.
export class SyncService extends Disposable implements ISyncService {
  private readonly _state$ = new BehaviorSubject<ISyncState>(INITIAL_STATE);
  readonly state$: Observable<ISyncState> = this._state$.asObservable();

  get state(): ISyncState {
    return this._state$.getValue();
  }

  private readonly _localChange$ = new Subject<void>();
  // Wall-clock time of the latest local edit per `<resource>|<entityId>`, used as its LWW stamp.
  private readonly _changeTimes = new Map<string, number>();

  private _queue: Promise<unknown> = Promise.resolve();
  private _pendingSync: Promise<void> | null = null;
  private _applying = false;
  private _key: ILocalKey | null = null;
  private readonly _ready: Promise<void>;

  constructor(
    @Many(IResourceAdapter) private readonly _adapters: IResourceAdapter[],
    @Many(ISyncTransport) private readonly _transports: ISyncTransport[],
    @Inject(ConfigRepository) private readonly _configRepository: ConfigRepository,
    @Inject(SyncRowMetaRepository) private readonly _metaRepository: SyncRowMetaRepository,
    @ISecretCipherService private readonly _cipher: ISecretCipherService,
    @ILogService private readonly _logService: ILogService
  ) {
    super();

    this.disposeWithMe(
      merge(...this._adapters.map((adapter) => adapter.changed$.pipe(map((id) => metaKey(adapter.resource, id)))))
        .subscribe((key) => {
          if (this._applying) {
            return;
          }
          this._changeTimes.set(key, Date.now());
          this._localChange$.next();
        })
    );
    this.disposeWithMe(this._localChange$.pipe(debounceTime(LOCAL_CHANGE_DEBOUNCE_MS)).subscribe(() => void this.syncNow()));
    this.disposeWithMe(interval(POLL_INTERVAL_MS).subscribe(() => void this.syncNow()));

    this._ready = this._init();
  }

  override dispose(): void {
    super.dispose();
    this._state$.complete();
    this._localChange$.complete();
    this._changeTimes.clear();
  }

  async getSettings(): Promise<ISyncSettings> {
    await this._ready;
    const config = await this._readConfig();
    return {
      enabled: config.enabled === true,
      provider: config.provider ?? 'webdav',
      webdav: this._webdavTarget(config),
      s3: this._s3Target(config),
      passphrase: this._decryptOptional(config.encryptionPassphrase),
    };
  }

  saveSettings(input: ISyncSettingsInput): Promise<ISyncError | null> {
    return this._enqueue(async () => {
      const config = await this._readConfig();
      const { target } = input;
      const previous = this._activeTarget(config);
      const transport = this._transport(target);
      const targetChanged = previous.provider !== target.provider || transport.identity(previous) !== transport.identity(target);

      await this._setField('provider', target.provider);
      if (target.provider === 's3') {
        const { provider: _provider, ...s3 } = target;
        await this._setField('s3', { ...s3, secretAccessKey: this._encryptOptional(s3.secretAccessKey) });
      } else {
        const { provider: _provider, ...webdav } = target;
        await this._setField('webdav', { ...webdav, password: this._encryptOptional(webdav.password) });
      }
      if (input.passphrase !== undefined) {
        await this._setField('encryptionPassphrase', input.passphrase ? this._cipher.encrypt(input.passphrase) : undefined);
      }

      if (targetChanged) {
        await this._resetSyncState();
        await this._setLocalKey(null);
      }
      if (!config.enabled) {
        return null;
      }
      return this._runSync(input.passphrase === undefined ? {} : { passphrase: input.passphrase || null });
    });
  }

  async testConnection(target: ISyncTarget): Promise<ISyncTestResult> {
    try {
      assertComplete(target);
      await this._transport(target).testConnection(target);
      return { ok: true, error: null };
    } catch (err) {
      return { ok: false, error: toSyncError(err) };
    }
  }

  setEnabled(enabled: boolean): Promise<void> {
    return this._enqueue(async () => {
      await this._setField('enabled', enabled);
      if (!enabled) {
        await this._resetSyncState();
        this._state$.next(INITIAL_STATE);
        return;
      }
      this._patchState({ status: SyncStatus.Idle, error: null });
      await this._runSync({});
    });
  }

  syncNow(): Promise<void> {
    // Coalesce triggers that arrive while a run is already queued.
    if (this._pendingSync) {
      return this._pendingSync;
    }
    const pending = this._enqueue(async () => {
      this._pendingSync = null;
      const status = this._state$.getValue().status;
      if (status === SyncStatus.Disabled || status === SyncStatus.Locked) {
        return;
      }
      await this._runSync({});
    });
    this._pendingSync = pending;
    return pending;
  }

  private async _init(): Promise<void> {
    try {
      const config = await this._readConfig();
      if (config.encryptionKey && config.encryptionSalt) {
        this._key = {
          key: new Uint8Array(Buffer.from(this._cipher.decrypt(config.encryptionKey), 'base64')),
          salt: config.encryptionSalt,
        };
      }
      if (config.enabled) {
        this._state$.next({ ...INITIAL_STATE, status: SyncStatus.Idle, lastSyncedAt: config.lastSyncedAt ?? null });
        void this.syncNow();
      }
    } catch (err) {
      this._logService.error('[SyncService] failed to load sync settings:', err);
    }
  }

  private _enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this._queue.then(() => this._ready).then(task);
    this._queue = run.catch(() => undefined);
    return run;
  }

  // Returns the failure (also published on state$) or null.
  private async _runSync(options: IRunOptions): Promise<ISyncError | null> {
    const config = await this._readConfig();
    if (!config.enabled) {
      return null;
    }
    this._patchState({ status: SyncStatus.Syncing, error: null });
    try {
      const target = this._activeTarget(config);
      assertComplete(target);
      const transport = this._transport(target);
      this._patchState({ atomicWrites: transport.atomicWrites(target) });
      for (let attempt = 1; attempt <= MAX_WRITE_ATTEMPTS; attempt++) {
        if (await this._syncOnce(transport, target, options)) {
          return null;
        }
        this._logService.log(`[SyncService] remote changed during sync, retrying (${attempt}/${MAX_WRITE_ATTEMPTS})`);
      }
      throw new SyncError('conflict', 'The remote sync file kept changing during sync');
    } catch (err) {
      const error = toSyncError(err);
      if (err instanceof SyncLockedError) {
        // Without a local passphrase the lock is expected; with one, it was wrong.
        this._patchState({ status: SyncStatus.Locked, encrypted: true, error: config.encryptionPassphrase ? error : null });
      } else {
        this._logService.warn('[SyncService] sync failed:', error.message);
        this._patchState({ status: SyncStatus.Error, error });
      }
      return error;
    }
  }

  // One read-merge-write round. Resolves false when the conditional write lost a race.
  private async _syncOnce(transport: ISyncTransport, target: ISyncTarget, options: IRunOptions): Promise<boolean> {
    const config = await this._readConfig();
    const remote = await this._readRemote(transport, target, options);
    const deviceId = await this._deviceId(config);
    const now = Date.now();

    const metaByResource = groupMeta(await this._metaRepository.getAll());
    let clock = config.clockHigh ?? 0;
    const stampedKeys: string[] = [];

    const results = new Map<SyncResourceId, IMergeResult>();
    for (const adapter of this._adapters) {
      const resource = adapter.resource;
      const result = mergeResource(
        {
          local: await adapter.list(),
          meta: metaByResource.get(resource) ?? new Map(),
          remote: remote.snapshot?.resources[resource],
        },
        {
          deviceId,
          seeding: config.lastSyncedAt === undefined,
          tombstoneCutoff: now - TOMBSTONE_TTL_MS,
          stamp: (entityId) => {
            const key = metaKey(resource, entityId);
            stampedKeys.push(key);
            // Stay ahead of every stamp observed in earlier syncs so clock skew cannot make
            // a fresh local edit lose to an older remote one.
            clock = Math.max(this._changeTimes.get(key) ?? now, clock + 1);
            return clock;
          },
        }
      );
      results.set(resource, result);
      await this._applyRemoteWins(adapter, result, metaByResource.get(resource));
      clock = Math.max(clock, maxUpdatedAt(remote.snapshot?.resources[resource]));
    }

    const { encryption, changed: encryptionChanged } = await this._targetEncryption(remote, options);
    const remoteChanged = !remote.file
      || encryptionChanged
      || [...results.values()].some((r) => r.remoteChanged);

    if (remoteChanged) {
      const resources: Partial<Record<SyncResourceId, ISyncRecordMap>> = {};
      for (const [resource, result] of results) {
        resources[resource] = result.records;
      }
      const written = await transport.writeFile(
        target,
        serializeSyncFile({ resources }, encryption),
        writePrecondition(remote.file)
      );
      if (written === 'conflict') {
        return false;
      }
    }

    // The snapshot is on the server now; record what it holds for the local winners.
    const toUpsert: ISyncRowMetaEntity[] = [];
    const toDelete: ISyncRowMetaKey[] = [];
    for (const [resource, result] of results) {
      const existing = metaByResource.get(resource);
      for (const [entityId, meta] of result.localMetas) {
        if (!sameMeta(existing?.get(entityId), meta)) {
          toUpsert.push({ resource, entityId, ...meta });
        }
      }
      for (const entityId of result.dropped) {
        toDelete.push({ resource, entityId });
      }
    }
    await this._metaRepository.upsertMany(toUpsert);
    await this._metaRepository.deleteMany(toDelete);

    for (const key of stampedKeys) {
      this._changeTimes.delete(key);
    }
    if (encryptionChanged) {
      await this._setLocalKey(encryption ? { key: encryption.key, salt: encryption.header.salt } : null);
    }
    const syncedAt = Date.now();
    await this._setField('clockHigh', clock);
    await this._setField('lastSyncedAt', syncedAt);
    this._patchState({
      status: SyncStatus.Idle,
      lastSyncedAt: syncedAt,
      error: null,
      encrypted: encryption !== null,
      // A server that sends no ETag cannot be written conditionally.
      atomicWrites: transport.atomicWrites(target) && remote.file?.etag !== null,
    });
    return true;
  }

  private async _readRemote(transport: ISyncTransport, target: ISyncTarget, options: IRunOptions): Promise<IRemoteState> {
    const file = await transport.readFile(target);
    if (!file) {
      return { file: null, parsed: null, snapshot: null };
    }
    const parsed = parseSyncFile(file.content);
    const header = parsed.encryption;
    if (!header) {
      // Encryption was turned off on another device.
      if (this._key && options.passphrase === undefined) {
        await this._setLocalKey(null);
        await this._setField('encryptionPassphrase', undefined);
      }
      return { file, parsed, snapshot: readSnapshot(parsed, null) };
    }
    if (!this._key || this._key.salt !== header.salt) {
      return { file, parsed, snapshot: await this._unlock(parsed, header) };
    }
    try {
      return { file, parsed, snapshot: readSnapshot(parsed, this._key.key) };
    } catch (err) {
      if (err instanceof SyncError && err.code === 'wrong_passphrase') {
        throw new SyncLockedError(err.message);
      }
      throw err;
    }
  }

  // The remote is new or was re-encrypted elsewhere: derive the key from the local passphrase.
  private async _unlock(parsed: ISyncFile, header: ISyncEncryptionHeader): Promise<ISyncSnapshot> {
    const passphrase = await this._storedPassphrase();
    if (!passphrase) {
      throw new SyncLockedError('The remote sync file is encrypted and this device has no passphrase');
    }
    const key = await deriveSyncKey(passphrase, header);
    let snapshot: ISyncSnapshot;
    try {
      snapshot = readSnapshot(parsed, key);
    } catch (err) {
      if (err instanceof SyncError && err.code === 'wrong_passphrase') {
        throw new SyncLockedError(err.message);
      }
      throw err;
    }
    await this._setLocalKey({ key, salt: header.salt });
    return snapshot;
  }

  private async _targetEncryption(remote: IRemoteState, options: IRunOptions): Promise<ITargetEncryption> {
    const header: ISyncEncryptionHeader | null = remote.parsed?.encryption ?? null;
    const current = header && this._key ? { key: this._key.key, header } : null;
    let passphrase = options.passphrase;
    if (passphrase === undefined) {
      if (current) {
        return { encryption: current, changed: false };
      }
      passphrase = await this._storedPassphrase();
    }
    if (!passphrase) {
      return { encryption: null, changed: current !== null };
    }
    if (current) {
      const key = await deriveSyncKey(passphrase, current.header);
      if (Buffer.from(key).equals(Buffer.from(current.key))) {
        return { encryption: current, changed: false };
      }
    }
    const fresh = createEncryptionHeader();
    return { encryption: { key: await deriveSyncKey(passphrase, fresh), header: fresh }, changed: true };
  }

  // Writes remote wins into the database and records their meta right away: if the upload
  // below fails, these rows must not look like local edits on the next run.
  private async _applyRemoteWins(adapter: IResourceAdapter, result: IMergeResult, existing: Map<string, ILocalMeta> | undefined): Promise<void> {
    const failed = new Set<string>();
    if (result.applies.length > 0) {
      this._applying = true;
      try {
        for (const apply of result.applies) {
          try {
            if (apply.op === 'upsert') {
              await adapter.upsert(apply.entityId, apply.data);
            } else {
              await adapter.delete(apply.entityId);
            }
          } catch (err) {
            failed.add(apply.entityId);
            this._logService.warn(`[SyncService] failed to apply ${adapter.resource}/${apply.entityId}:`, err);
          }
        }
      } finally {
        this._applying = false;
      }
    }

    // Hash rows as the repository stored them, so normalization on write is not mistaken
    // for a local edit next time.
    const stored = result.applies.length > 0 ? await adapter.list() : null;
    const toUpsert: ISyncRowMetaEntity[] = [];
    for (const [entityId, meta] of result.remoteMetas) {
      let next = meta;
      if (stored) {
        const row = stored.get(entityId);
        // A failed apply keeps the local row but takes the remote stamp: the tie resolves to
        // the remote again on the next run and the apply is retried.
        next = {
          ...meta,
          hash: stored.has(entityId) ? hashData(row) : '',
          deleted: failed.has(entityId) ? !stored.has(entityId) : meta.deleted,
        };
      }
      if (!sameMeta(existing?.get(entityId), next)) {
        toUpsert.push({ resource: adapter.resource, entityId, ...next });
      }
    }
    await this._metaRepository.upsertMany(toUpsert);
  }

  private async _resetSyncState(): Promise<void> {
    await this._metaRepository.clear();
    await this._setField('lastSyncedAt', undefined);
    await this._setField('clockHigh', undefined);
    this._changeTimes.clear();
    this._patchState({ lastSyncedAt: null, error: null, encrypted: false });
  }

  private async _setLocalKey(key: ILocalKey | null): Promise<void> {
    this._key = key;
    await this._setField('encryptionKey', key ? this._cipher.encrypt(Buffer.from(key.key).toString('base64')) : undefined);
    await this._setField('encryptionSalt', key?.salt);
  }

  private async _deviceId(config: ISyncPluginConfig): Promise<string> {
    if (config.deviceId) {
      return config.deviceId;
    }
    const deviceId = randomUUID();
    await this._setField('deviceId', deviceId);
    return deviceId;
  }

  private _activeTarget(config: ISyncPluginConfig): ISyncTarget {
    return config.provider === 's3' ? this._s3Target(config) : this._webdavTarget(config);
  }

  private _webdavTarget(config: ISyncPluginConfig): IWebDAVSyncTarget {
    return {
      ...DEFAULT_WEBDAV_SYNC_TARGET,
      ...config.webdav,
      provider: 'webdav',
      password: this._decryptOptional(config.webdav?.password),
    };
  }

  private _s3Target(config: ISyncPluginConfig): IS3SyncTarget {
    return {
      ...DEFAULT_S3_SYNC_TARGET,
      ...config.s3,
      provider: 's3',
      secretAccessKey: this._decryptOptional(config.s3?.secretAccessKey),
    };
  }

  private _transport(target: ISyncTarget): ISyncTransport {
    const transport = this._transports.find((t) => t.provider === target.provider);
    if (!transport) {
      throw new SyncError('not_configured', `No sync transport for ${target.provider}`);
    }
    return transport;
  }

  private async _storedPassphrase(): Promise<string | null> {
    const config = await this._readConfig();
    return config.encryptionPassphrase ? this._cipher.decrypt(config.encryptionPassphrase) : null;
  }

  private _decryptOptional(value: string | undefined): string {
    return value ? this._cipher.decrypt(value) : '';
  }

  private _encryptOptional(value: string): string {
    return value ? this._cipher.encrypt(value) : '';
  }

  private async _readConfig(): Promise<ISyncPluginConfig> {
    return (await this._configRepository.get<ISyncPluginConfig>(SYNC_PLUGIN_CONFIG_KEY)) ?? {};
  }

  private async _setField<K extends keyof ISyncPluginConfig>(field: K, value: ISyncPluginConfig[K]): Promise<void> {
    if (value === undefined) {
      await this._configRepository.deleteField(SYNC_PLUGIN_CONFIG_KEY, field);
      return;
    }
    await this._configRepository.setField(SYNC_PLUGIN_CONFIG_KEY, field, value);
  }

  private _patchState(patch: Partial<ISyncState>): void {
    this._state$.next({ ...this._state$.getValue(), ...patch });
  }
}

function metaKey(resource: string, entityId: string): string {
  return `${resource}|${entityId}`;
}

function groupMeta(rows: readonly ISyncRowMetaEntity[]): Map<string, Map<string, ILocalMeta>> {
  const out = new Map<string, Map<string, ILocalMeta>>();
  for (const row of rows) {
    let byEntity = out.get(row.resource);
    if (!byEntity) {
      byEntity = new Map();
      out.set(row.resource, byEntity);
    }
    byEntity.set(row.entityId, { hash: row.hash, updatedAt: row.updatedAt, deviceId: row.deviceId, deleted: row.deleted });
  }
  return out;
}

function sameMeta(a: ILocalMeta | undefined, b: ILocalMeta): boolean {
  return !!a && a.hash === b.hash && a.updatedAt === b.updatedAt && a.deviceId === b.deviceId && a.deleted === b.deleted;
}

function writePrecondition(file: IRemoteSyncFile | null): WritePrecondition {
  if (!file) {
    return { kind: 'absent' };
  }
  return file.etag ? { kind: 'match', etag: file.etag } : { kind: 'none' };
}

function assertComplete(target: ISyncTarget): void {
  if (!isSyncTargetComplete(target)) {
    throw new SyncError('not_configured', 'The sync settings are incomplete');
  }
}
