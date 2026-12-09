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

import type { ILogService } from '@termlnk/core';
import type { ConfigRepository, IConfigChangeEvent, ISecretCipherService } from '@termlnk/database';
import { Subject } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { ExtensionDataService } from './extension-data.service';

class MemoryConfigRepository {
  readonly rows = new Map<string, Record<string, unknown>>();
  readonly changed$ = new Subject<IConfigChangeEvent>();

  async getField<T>(key: string, field: string): Promise<T | null> {
    return (structuredClone(this.rows.get(key)?.[field]) as T | undefined) ?? null;
  }

  async setField(key: string, field: string, value: unknown): Promise<void> {
    // Yield so concurrent read-modify-write cycles would interleave without serialization.
    await Promise.resolve();
    this.rows.set(key, { ...this.rows.get(key), [field]: structuredClone(value) });
    this.changed$.next({ type: 'set', key, subKey: field });
  }
}

const cipher: ISecretCipherService = {
  scheme: 'local-derived',
  encrypt: (plaintext) => `enc:${[...plaintext].reverse().join('')}`,
  decrypt: (ciphertext) => [...ciphertext.slice(4)].reverse().join(''),
} as ISecretCipherService;

function createService(repository: MemoryConfigRepository): ExtensionDataService {
  return new ExtensionDataService(repository as unknown as ConfigRepository, cipher, { error: () => {} } as unknown as ILogService);
}

describe('ExtensionDataService', () => {
  it('persists permission decisions across service instances and announces them', async () => {
    const repository = new MemoryConfigRepository();
    const service = createService(repository);
    const changes: unknown[] = [];
    service.permissionChanged$.subscribe((change) => changes.push(change));

    await service.setPermissionDecision('acme.tools', 'tools:register', 'denied');
    await service.setPermissionDecision('acme.tools', 'commands', 'granted');
    await service.getPermissionDecisions('acme.tools');

    // An explicit `granted` equals the default, so it is not a transition.
    expect(changes).toEqual([
      { extensionId: 'acme.tools', permission: 'tools:register', decision: 'denied' },
    ]);
    expect(await createService(repository).getPermissionDecisions('acme.tools')).toEqual({
      'tools:register': 'denied',
      commands: 'granted',
    });
  });

  it('announces decisions written behind its back, e.g. by WebDAV sync', async () => {
    const repository = new MemoryConfigRepository();
    repository.rows.set('extension.config', { permissionDecisions: { 'acme.ui': { 'ui:statusBar': 'denied' } } });
    const service = createService(repository);
    const changes: unknown[] = [];
    service.permissionChanged$.subscribe((change) => changes.push(change));

    await repository.setField('extension.config', 'permissionDecisions', { 'acme.ui': { 'ui:components': 'denied' } });
    await service.getPermissionDecisions('acme.ui');

    expect(changes).toEqual([
      { extensionId: 'acme.ui', permission: 'ui:statusBar', decision: 'granted' },
      { extensionId: 'acme.ui', permission: 'ui:components', decision: 'denied' },
    ]);
  });

  it('does not lose concurrent writes from different extensions', async () => {
    const service = createService(new MemoryConfigRepository());

    await Promise.all([
      service.setPermissionDecision('a.one', 'commands', 'denied'),
      service.setPermissionDecision('b.two', 'commands', 'granted'),
      service.setGlobalState('a.one', 'count', 1),
      service.setGlobalState('b.two', 'count', 2),
    ]);

    expect(await service.getPermissionDecisions('a.one')).toEqual({ commands: 'denied' });
    expect(await service.getPermissionDecisions('b.two')).toEqual({ commands: 'granted' });
    expect(await service.getGlobalState('a.one')).toEqual({ count: 1 });
    expect(await service.getGlobalState('b.two')).toEqual({ count: 2 });
  });

  it('stores secrets encrypted and clears everything for an extension', async () => {
    const repository = new MemoryConfigRepository();
    const service = createService(repository);

    await service.storeSecret('acme.tools', 'token', 'abc');
    expect(repository.rows.get('extension.config')?.secrets).toEqual({ 'acme.tools': { token: 'enc:cba' } });
    expect(await service.getSecret('acme.tools', 'token')).toBe('abc');

    await service.setGlobalState('acme.tools', 'k', 'v');
    await service.setPermissionDecision('acme.tools', 'commands', 'denied');
    await service.clear('acme.tools');

    expect(await service.getSecret('acme.tools', 'token')).toBeNull();
    expect(await service.getGlobalState('acme.tools')).toEqual({});
    expect(await service.getPermissionDecisions('acme.tools')).toEqual({});
  });
});
