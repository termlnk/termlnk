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
import type { ConfigRepository, IConfigChangeEvent } from '@termlnk/database';
import type { IExtensionCatalog, IExtensionDataService, IExtensionDescription, IExtensionStorageService } from '@termlnk/extension';
import type { IExtensionInstallService } from './extension-install.service';
import { ExtensionStatus } from '@termlnk/extension';
import { filter, firstValueFrom, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ExtensionCatalogService } from './extension-catalog.service';
import { ExtensionStateService } from './extension-state.service';

class MemoryConfigRepository {
  readonly rows = new Map<string, Record<string, unknown>>();
  readonly changed$ = new Subject<IConfigChangeEvent>();

  async getField<T>(key: string, field: string): Promise<T | null> {
    return (structuredClone(this.rows.get(key)?.[field]) as T | undefined) ?? null;
  }

  async setField(key: string, field: string, value: unknown): Promise<void> {
    this.rows.set(key, { ...this.rows.get(key), [field]: structuredClone(value) });
    this.changed$.next({ type: 'set', key, subKey: field });
  }
}

function describeExtension(id: string): IExtensionDescription {
  return {
    id,
    extensionPath: `/extensions/${id}`,
    status: ExtensionStatus.Discovered,
    manifest: { id, name: id, version: '1.0.0', main: './index.js', engines: { termlnk: '*' }, activationEvents: ['*'] },
  };
}

function summarize(catalog: IExtensionCatalog): Record<string, boolean> {
  return Object.fromEntries(catalog.extensions.map((entry) => [entry.description.id, entry.enabled]));
}

const log = { log: () => {}, warn: () => {}, error: () => {}, debug: () => {} } as unknown as ILogService;

describe('ExtensionCatalogService', () => {
  let repository: MemoryConfigRepository;
  let onDisk: Map<string, IExtensionDescription>;
  let events: string[];
  let state: ExtensionStateService;
  let catalog: ExtensionCatalogService;
  let published: IExtensionCatalog[];

  beforeEach(() => {
    repository = new MemoryConfigRepository();
    onDisk = new Map([['acme.one', describeExtension('acme.one')]]);
    events = [];
    published = [];

    const storage = {
      scanExtensions: async () => [...onDisk.values()],
    } as unknown as IExtensionStorageService;
    const install = {
      npmInstall: async (_packageName: string, _version: string, extensionId: string) => {
        onDisk.set(extensionId, describeExtension(extensionId));
        return { path: `/extensions/${extensionId}` };
      },
      removeExtension: async (extensionId: string) => {
        onDisk.delete(extensionId);
      },
    } as IExtensionInstallService;
    const data = {
      clear: async (extensionId: string) => {
        events.push(`clear ${extensionId}`);
      },
    } as unknown as IExtensionDataService;

    state = new ExtensionStateService(log, repository as unknown as ConfigRepository);
    catalog = new ExtensionCatalogService(log, storage, install, state, data);
    catalog.catalog$.subscribe((next) => {
      published.push(next);
      events.push(`catalog ${JSON.stringify(summarize(next))}`);
    });
  });

  afterEach(() => {
    catalog.dispose();
    state.dispose();
  });

  it('resolves each mutation with the catalog that includes its effect', async () => {
    expect(summarize(await firstValueFrom(catalog.catalog$))).toEqual({ 'acme.one': true });

    expect(summarize(await catalog.install({ extensionId: 'acme.two', npmPackage: 'acme-two', version: '1.0.0' }))).toEqual({ 'acme.one': true, 'acme.two': true });
    expect(summarize(await catalog.disable('acme.one'))).toEqual({ 'acme.one': false, 'acme.two': true });
    expect(summarize(await catalog.enable('acme.one'))).toEqual({ 'acme.one': true, 'acme.two': true });

    const revisions = published.map((entry) => entry.revision);
    expect(revisions).toEqual([...revisions].sort((x, y) => x - y));
    expect(new Set(published.map((entry) => entry.epoch)).size).toBe(1);
  });

  it('drops an uninstalled extension from the catalog before clearing its data', async () => {
    await firstValueFrom(catalog.catalog$);
    events.length = 0;

    expect(summarize(await catalog.uninstall('acme.one'))).toEqual({});
    expect(onDisk.has('acme.one')).toBe(false);
    expect(events).toEqual(['catalog {}', 'clear acme.one']);
  });

  it('publishes enable state written behind its back, e.g. by WebDAV sync', async () => {
    await firstValueFrom(catalog.catalog$);

    const disabled = firstValueFrom(catalog.catalog$.pipe(filter((next) => !summarize(next)['acme.one'])));
    await repository.setField('extension.config', 'extensionState', { disabled: ['acme.one'] });
    expect(summarize(await disabled)).toEqual({ 'acme.one': false });

    expect(summarize(await catalog.enable('acme.one'))).toEqual({ 'acme.one': true });
    expect(repository.rows.get('extension.config')?.extensionState).toEqual({ disabled: [] });
  });
});
