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
import type { ISyncTarget, IWebDAVSyncTarget, SyncProvider } from '@termlnk/sync';
import type { IResourceAdapter } from '../adapters/resource-adapter';
import type { SyncResourceId } from '../common/constants';
import type { IRemoteSyncFile, ISyncTransport, WritePrecondition, WriteResult } from '../services/transports/sync-transport';
import { DEFAULT_S3_SYNC_TARGET, SyncStatus } from '@termlnk/sync';
import { filter, firstValueFrom, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SyncService } from '../services/sync.service';

class FakeServer implements ISyncTransport {
  content: string | null = null;
  private _version = 0;
  failNextWrites = 0;
  writes = 0;
  sendsEtag = true;

  constructor(readonly provider: SyncProvider = 'webdav') {}

  identity(target: ISyncTarget): string {
    return target.provider === 'webdav' ? target.url : target.bucket;
  }

  atomicWrites(): boolean {
    return true;
  }

  async testConnection(): Promise<void> {}

  async readFile(): Promise<IRemoteSyncFile | null> {
    return this.content === null ? null : { content: this.content, etag: this.sendsEtag ? `"${this._version}"` : null };
  }

  async writeFile(_target: ISyncTarget, content: string, precondition: WritePrecondition): Promise<WriteResult> {
    if (this.failNextWrites > 0) {
      this.failNextWrites--;
      // Simulate another device writing in between.
      this._version++;
      return 'conflict';
    }
    if (precondition.kind === 'absent' && this.content !== null) {
      return 'conflict';
    }
    if (precondition.kind === 'match' && precondition.etag !== `"${this._version}"`) {
      return 'conflict';
    }
    this.writes++;
    this.content = content;
    this._version++;
    return 'ok';
  }
}

class FakeAdapter implements IResourceAdapter {
  readonly rows = new Map<string, unknown>();
  private readonly _changed$ = new Subject<string>();
  readonly changed$ = this._changed$.asObservable();

  constructor(readonly resource: SyncResourceId) {}

  async list(): Promise<Map<string, unknown>> {
    return new Map(this.rows);
  }

  async upsert(entityId: string, data: unknown): Promise<void> {
    this.rows.set(entityId, data);
    this._changed$.next(entityId);
  }

  async delete(entityId: string): Promise<void> {
    this.rows.delete(entityId);
    this._changed$.next(entityId);
  }
}

class FakeConfigRepository {
  readonly values = new Map<string, Record<string, unknown>>();

  async get<T>(key: string): Promise<T | null> {
    return (this.values.get(key) as T) ?? null;
  }

  async setField(key: string, field: string, value: unknown): Promise<void> {
    this.values.set(key, { ...this.values.get(key), [field]: value });
  }

  async deleteField(key: string, field: string): Promise<void> {
    const next = { ...this.values.get(key) };
    delete next[field];
    this.values.set(key, next);
  }
}

class FakeMetaRepository {
  readonly rows = new Map<string, ISyncRowMetaEntity>();

  async getAll(): Promise<ISyncRowMetaEntity[]> {
    return [...this.rows.values()];
  }

  async upsertMany(metas: readonly ISyncRowMetaEntity[]): Promise<void> {
    for (const meta of metas) {
      this.rows.set(`${meta.resource}|${meta.entityId}`, meta);
    }
  }

  async deleteMany(keys: readonly ISyncRowMetaKey[]): Promise<void> {
    for (const key of keys) {
      this.rows.delete(`${key.resource}|${key.entityId}`);
    }
  }

  async clear(): Promise<void> {
    this.rows.clear();
  }
}

const cipher = {
  encrypt: (plaintext: string) => `enc:${plaintext}`,
  decrypt: (ciphertext: string) => ciphertext.slice(4),
};

const logService = { log: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };

interface IDevice {
  readonly service: SyncService;
  readonly hosts: FakeAdapter;
  readonly config: FakeConfigRepository;
}

const TARGET: IWebDAVSyncTarget = { provider: 'webdav', url: 'https://dav.example.com', username: 'u', password: 'p', remoteDir: '/termlnk' };

describe('SyncService', () => {
  let server: FakeServer;
  let bucket: FakeServer;
  const devices: IDevice[] = [];
  let now = 1_000_000;

  function createDevice(): IDevice {
    const hosts = new FakeAdapter('host');
    const config = new FakeConfigRepository();
    const service = new SyncService(
      [hosts],
      [server, bucket],
      config as never,
      new FakeMetaRepository() as never,
      cipher as never,
      logService as never
    );
    const device = { service, hosts, config };
    devices.push(device);
    return device;
  }

  async function join(device: IDevice): Promise<void> {
    await device.service.saveSettings({ target: TARGET });
    await device.service.setEnabled(true);
  }

  function tick(ms = 1000): void {
    now += ms;
    vi.setSystemTime(now);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    server = new FakeServer();
    bucket = new FakeServer('s3');
  });

  afterEach(() => {
    for (const device of devices.splice(0)) {
      device.service.dispose();
    }
    vi.useRealTimers();
  });

  it('merges the rows of two devices on join', async () => {
    const a = createDevice();
    const b = createDevice();
    a.hosts.rows.set('h1', { name: 'a' });
    b.hosts.rows.set('h2', { name: 'b' });

    await join(a);
    await join(b);
    await a.service.syncNow();

    expect([...a.hosts.rows.keys()].sort()).toEqual(['h1', 'h2']);
    expect([...b.hosts.rows.keys()].sort()).toEqual(['h1', 'h2']);
    expect(a.service.state.status).toBe(SyncStatus.Idle);
  });

  it('lets the remote win for a row both devices had before joining', async () => {
    const a = createDevice();
    const b = createDevice();
    a.hosts.rows.set('h1', { name: 'from-a' });
    b.hosts.rows.set('h1', { name: 'from-b' });

    await join(a);
    tick();
    await join(b);

    expect(b.hosts.rows.get('h1')).toEqual({ name: 'from-a' });
  });

  it('propagates edits and deletes', async () => {
    const a = createDevice();
    const b = createDevice();
    a.hosts.rows.set('h1', { name: 'v1' });
    a.hosts.rows.set('h2', { name: 'gone soon' });
    await join(a);
    await join(b);

    tick();
    await a.hosts.upsert('h1', { name: 'v2' });
    await a.hosts.delete('h2');
    await a.service.syncNow();
    await b.service.syncNow();

    expect(b.hosts.rows.get('h1')).toEqual({ name: 'v2' });
    expect(b.hosts.rows.has('h2')).toBe(false);

    // The applied rows must not bounce back as local edits.
    const writes = server.writes;
    await b.service.syncNow();
    expect(server.writes).toBe(writes);
  });

  it('keeps the later of two concurrent edits', async () => {
    const a = createDevice();
    const b = createDevice();
    a.hosts.rows.set('h1', { name: 'v1' });
    await join(a);
    await join(b);

    tick();
    await a.hosts.upsert('h1', { name: 'a-edit' });
    tick();
    await b.hosts.upsert('h1', { name: 'b-edit' });
    await a.service.syncNow();
    await b.service.syncNow();
    await a.service.syncNow();

    expect(a.hosts.rows.get('h1')).toEqual({ name: 'b-edit' });
    expect(b.hosts.rows.get('h1')).toEqual({ name: 'b-edit' });
  });

  it('retries when the conditional write loses a race', async () => {
    const a = createDevice();
    a.hosts.rows.set('h1', { name: 'v1' });
    await join(a);

    tick();
    await a.hosts.upsert('h1', { name: 'v2' });
    server.failNextWrites = 1;
    await a.service.syncNow();

    expect(a.service.state.status).toBe(SyncStatus.Idle);
    expect(server.content).toContain('v2');
  });

  it('locks a device that lacks the passphrase until it saves the right one', async () => {
    const a = createDevice();
    const b = createDevice();
    a.hosts.rows.set('h1', { name: 'secret-host' });
    await join(a);
    expect(await a.service.saveSettings({ target: TARGET, passphrase: 'pw' })).toBeNull();
    expect(server.content).not.toContain('secret-host');
    expect(await a.service.getSettings()).toMatchObject({ passphrase: 'pw' });

    await join(b);
    expect(b.service.state).toMatchObject({ status: SyncStatus.Locked, error: null });
    expect(b.hosts.rows.size).toBe(0);

    const writes = server.writes;
    expect(await b.service.saveSettings({ target: TARGET, passphrase: 'nope' })).toMatchObject({ code: 'wrong_passphrase' });
    expect(b.service.state.status).toBe(SyncStatus.Locked);
    // Clearing the passphrase while locked must not overwrite the unreadable remote.
    expect(await b.service.saveSettings({ target: TARGET, passphrase: '' })).toMatchObject({ code: 'wrong_passphrase' });
    expect(server.writes).toBe(writes);

    expect(await b.service.saveSettings({ target: TARGET, passphrase: 'pw' })).toBeNull();
    expect(b.hosts.rows.get('h1')).toEqual({ name: 'secret-host' });
    expect(b.service.state).toMatchObject({ status: SyncStatus.Idle, encrypted: true });
    // Unlocking with the current passphrase does not rewrite the remote.
    expect(server.writes).toBe(writes);

    // Turning encryption off elsewhere is picked up without a prompt.
    expect(await a.service.saveSettings({ target: TARGET, passphrase: '' })).toBeNull();
    expect(server.content).toContain('secret-host');
    await b.service.syncNow();
    expect(b.service.state).toMatchObject({ status: SyncStatus.Idle, encrypted: false });
    expect(await b.service.getSettings()).toMatchObject({ passphrase: '' });
  });

  it('follows a passphrase change made on another device', async () => {
    const a = createDevice();
    const b = createDevice();
    a.hosts.rows.set('h1', { name: 'v1' });
    await join(a);
    await a.service.saveSettings({ target: TARGET, passphrase: 'pw' });
    await b.service.saveSettings({ target: TARGET, passphrase: 'pw' });
    await b.service.setEnabled(true);
    expect(b.service.state.status).toBe(SyncStatus.Idle);

    await a.service.saveSettings({ target: TARGET, passphrase: 'pw2' });
    await b.service.syncNow();
    expect(b.service.state).toMatchObject({ status: SyncStatus.Locked, error: { code: 'wrong_passphrase' } });

    expect(await b.service.saveSettings({ target: TARGET, passphrase: 'pw2' })).toBeNull();
    expect(b.service.state).toMatchObject({ status: SyncStatus.Idle, encrypted: true });
  });

  it('encrypts a new remote with a passphrase saved before enabling', async () => {
    const a = createDevice();
    a.hosts.rows.set('h1', { name: 'secret-host' });
    await a.service.saveSettings({ target: TARGET, passphrase: 'pw' });
    await a.service.setEnabled(true);
    expect(server.writes).toBe(1);
    expect(server.content).not.toContain('secret-host');
    expect(a.service.state).toMatchObject({ status: SyncStatus.Idle, encrypted: true });
  });

  it('clears sync metadata when disabled and re-joins on enable', async () => {
    const a = createDevice();
    a.hosts.rows.set('h1', { name: 'v1' });
    await join(a);

    await a.service.setEnabled(false);
    expect(a.service.state.status).toBe(SyncStatus.Disabled);
    expect(a.config.values.get('sync.config')).not.toHaveProperty('lastSyncedAt');

    await a.service.setEnabled(true);
    expect(a.service.state.status).toBe(SyncStatus.Idle);
  });

  it('re-joins from scratch when switched to another provider', async () => {
    const a = createDevice();
    a.hosts.rows.set('h1', { name: 'v1' });
    await join(a);
    const s3 = { ...DEFAULT_S3_SYNC_TARGET, bucket: 'b', accessKeyId: 'k', secretAccessKey: 's' };

    expect(await a.service.saveSettings({ target: s3 })).toBeNull();
    expect(bucket.content).toContain('v1');
    expect(await a.service.getSettings()).toMatchObject({ provider: 's3', s3, webdav: TARGET });

    // Same remote again: credentials alone do not reset the sync state.
    const writes = bucket.writes;
    await a.service.saveSettings({ target: { ...s3, secretAccessKey: 's2' } });
    expect(bucket.writes).toBe(writes);
  });

  it('reports non-atomic writes when the server sends no ETag', async () => {
    const a = createDevice();
    a.hosts.rows.set('h1', { name: 'v1' });
    await join(a);
    expect(a.service.state.atomicWrites).toBe(true);

    server.sendsEtag = false;
    await a.service.syncNow();
    expect(a.service.state.atomicWrites).toBe(false);
  });

  it('reports a missing server URL as not_configured', async () => {
    const a = createDevice();
    await a.service.setEnabled(true);
    const state = await firstValueFrom(a.service.state$.pipe(filter((s) => s.status === SyncStatus.Error)));
    expect(state.error?.code).toBe('not_configured');
  });
});
