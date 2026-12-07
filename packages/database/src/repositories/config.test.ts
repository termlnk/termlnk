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

import type { Database, IDBAdaptorService } from '../services/db-adaptor.service';
import { beforeEach, describe, expect, it } from 'vitest';
import { ConfigRepository } from './config';

interface IFakeConfigRow {
  key: string;
  value: unknown;
  accessedAt: string;
  createdAt: string;
  updatedAt: string;
}

// Extracts the bound value from a drizzle `eq(column, value)` condition.
function extractEqValue(condition: unknown): string {
  const chunks = (condition as { queryChunks?: unknown[] }).queryChunks ?? [];
  for (const chunk of chunks) {
    if (chunk && typeof chunk === 'object' && 'value' in chunk && 'encoder' in chunk) {
      return (chunk as { value: string }).value;
    }
  }
  throw new Error('[FakeConfigDb] eq() param not found');
}

/**
 * The workspace better-sqlite3 binary is compiled for Electron and cannot load under Node.
 * Awaited queries resolve on a microtask (so unsynchronized read-modify-write interleaves);
 * `transaction(cb)` runs synchronously like better-sqlite3.
 */
class FakeConfigDb {
  readonly rows = new Map<string, IFakeConfigRow>();

  select() {
    return {
      from: () => ({
        where: (condition: unknown) => {
          const key = extractEqValue(condition);
          const read = () => {
            const row = this.rows.get(key);
            return row ? [structuredClone(row)] : [];
          };
          return {
            limit: () => ({
              all: () => read(),
              then: (resolve: (rows: IFakeConfigRow[]) => void, reject: (error: unknown) => void) =>
                Promise.resolve().then(read).then(resolve, reject),
            }),
          };
        },
      }),
    };
  }

  insert() {
    return {
      values: (row: { key: string; value: unknown; updatedAt: string }) => ({
        onConflictDoUpdate: () => {
          const upsert = () => {
            const existing = this.rows.get(row.key);
            this.rows.set(row.key, {
              key: row.key,
              value: structuredClone(row.value),
              accessedAt: existing?.accessedAt ?? row.updatedAt,
              createdAt: existing?.createdAt ?? row.updatedAt,
              updatedAt: row.updatedAt,
            });
          };
          return {
            run: () => upsert(),
            then: (resolve: (value: void) => void, reject: (error: unknown) => void) =>
              Promise.resolve().then(upsert).then(resolve, reject),
          };
        },
      }),
    };
  }

  transaction<T>(callback: (tx: this) => T): T {
    return callback(this);
  }
}

function createTestBed() {
  const db = new FakeConfigDb();
  const adaptor: IDBAdaptorService = {
    db: db as unknown as Database,
    initialize: async () => {},
    close: async () => {},
  };
  return { repository: new ConfigRepository(adaptor) };
}

describe('ConfigRepository field operations', () => {
  let repository: ConfigRepository;

  beforeEach(() => {
    ({ repository } = createTestBed());
  });

  it('sets and reads back a single field', async () => {
    await repository.setField('terminal.config', 'fontFamily', { name: 'a' });
    expect(await repository.getField('terminal.config', 'fontFamily')).toEqual({ name: 'a' });
  });

  it('does not lose sibling fields when different sub-keys are written concurrently', async () => {
    // Fire all writers without awaiting in between so a stale read would roll back siblings.
    await Promise.all([
      repository.setField('terminal.config', 'fontFamily', { name: 'a' }),
      repository.setField('terminal.config', 'fontSize', 14),
      repository.setField('terminal.config', 'cursor', { style: 'bar' }),
      repository.setField('terminal.config', 'theme', 'nord'),
    ]);

    expect(await repository.get('terminal.config')).toEqual({
      fontFamily: { name: 'a' },
      fontSize: 14,
      cursor: { style: 'bar' },
      theme: 'nord',
    });
  });

  it('does not lose sibling fields when deleteField runs concurrently with setField', async () => {
    await repository.setField('terminal.config', 'stale', 'to-remove');

    await Promise.all([
      repository.deleteField('terminal.config', 'stale'),
      repository.setField('terminal.config', 'fontFamily', { name: 'a' }),
    ]);

    expect(await repository.get('terminal.config')).toEqual({
      fontFamily: { name: 'a' },
    });
  });

  it('deleteField on a missing row is a no-op and emits no change event', async () => {
    const events: unknown[] = [];
    repository.changed$.subscribe((event) => events.push(event));

    await repository.deleteField('missing.config', 'field');

    expect(await repository.get('missing.config')).toBeNull();
    expect(events).toEqual([]);
  });

  it('emits change events with the sub-key for field writes', async () => {
    const events: unknown[] = [];
    repository.changed$.subscribe((event) => events.push(event));

    await repository.setField('terminal.config', 'fontFamily', 't');
    await repository.deleteField('terminal.config', 'fontFamily');

    expect(events).toEqual([
      { type: 'set', key: 'terminal.config', subKey: 'fontFamily' },
      { type: 'delete', key: 'terminal.config', subKey: 'fontFamily' },
    ]);
  });
});
