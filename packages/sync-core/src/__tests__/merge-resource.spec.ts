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

import type { ILocalMeta, IMergeContext } from '../merge/merge-resource';
import type { ISyncRecordMap } from '../models/snapshot';
import { describe, expect, it } from 'vitest';
import { SEED_TIMESTAMP } from '../common/constants';
import { hashData } from '../merge/hash';
import { mergeResource } from '../merge/merge-resource';

const NOW = 1_000_000;

function ctx(overrides: Partial<IMergeContext> = {}): IMergeContext {
  let clock = 500;
  return {
    deviceId: 'local',
    seeding: false,
    tombstoneCutoff: 0,
    stamp: () => ++clock,
    ...overrides,
  };
}

function meta(data: unknown, updatedAt: number, deviceId = 'local'): ILocalMeta {
  return { hash: hashData(data), updatedAt, deviceId, deleted: false };
}

describe('mergeResource', () => {
  it('uploads unchanged local rows that are missing remotely', () => {
    const result = mergeResource({ local: new Map([['a', { v: 1 }]]), meta: new Map(), remote: undefined }, ctx());
    expect(result.remoteChanged).toBe(true);
    expect(result.records.a).toMatchObject({ deviceId: 'local', data: { v: 1 } });
    expect(result.localMetas.get('a')?.hash).toBe(hashData({ v: 1 }));
    expect(result.applies).toEqual([]);
  });

  it('stamps pre-existing rows with SEED_TIMESTAMP on first join so the remote wins', () => {
    const remote: ISyncRecordMap = { a: { updatedAt: 10, deviceId: 'other', data: { v: 2 } } };
    const result = mergeResource(
      { local: new Map<string, unknown>([['a', { v: 1 }], ['b', { v: 3 }]]), meta: new Map(), remote },
      ctx({ seeding: true })
    );
    expect(result.applies).toEqual([{ entityId: 'a', op: 'upsert', data: { v: 2 } }]);
    expect(result.records.b.updatedAt).toBe(SEED_TIMESTAMP);
    expect(result.remoteChanged).toBe(true);
  });

  it('keeps an unchanged local row when the remote matches', () => {
    const remote: ISyncRecordMap = { a: { updatedAt: 10, deviceId: 'local', data: { v: 1 } } };
    const result = mergeResource(
      { local: new Map([['a', { v: 1 }]]), meta: new Map([['a', meta({ v: 1 }, 10)]]), remote },
      ctx()
    );
    expect(result.remoteChanged).toBe(false);
    expect(result.applies).toEqual([]);
  });

  it('applies a newer remote edit over an unchanged local row', () => {
    const remote: ISyncRecordMap = { a: { updatedAt: 20, deviceId: 'other', data: { v: 2 } } };
    const result = mergeResource(
      { local: new Map([['a', { v: 1 }]]), meta: new Map([['a', meta({ v: 1 }, 10)]]), remote },
      ctx()
    );
    expect(result.applies).toEqual([{ entityId: 'a', op: 'upsert', data: { v: 2 } }]);
    expect(result.remoteMetas.get('a')).toMatchObject({ updatedAt: 20, deviceId: 'other' });
    expect(result.remoteChanged).toBe(false);
  });

  it('lets a local edit with a later stamp beat the remote', () => {
    const remote: ISyncRecordMap = { a: { updatedAt: 20, deviceId: 'other', data: { v: 2 } } };
    const result = mergeResource(
      { local: new Map([['a', { v: 3 }]]), meta: new Map([['a', meta({ v: 1 }, 10)]]), remote },
      ctx({ stamp: () => 30 })
    );
    expect(result.records.a).toMatchObject({ updatedAt: 30, data: { v: 3 } });
    expect(result.applies).toEqual([]);
    expect(result.remoteChanged).toBe(true);
  });

  it('resolves equal stamps to the remote', () => {
    const remote: ISyncRecordMap = { a: { updatedAt: 30, deviceId: 'other', data: { v: 2 } } };
    const result = mergeResource(
      { local: new Map([['a', { v: 3 }]]), meta: new Map([['a', meta({ v: 1 }, 10)]]), remote },
      ctx({ stamp: () => 30 })
    );
    expect(result.applies).toEqual([{ entityId: 'a', op: 'upsert', data: { v: 2 } }]);
  });

  it('turns a local delete into a tombstone', () => {
    const remote: ISyncRecordMap = { a: { updatedAt: 10, deviceId: 'local', data: { v: 1 } } };
    const result = mergeResource(
      { local: new Map(), meta: new Map([['a', meta({ v: 1 }, 10)]]), remote },
      ctx({ stamp: () => 11 })
    );
    expect(result.records.a).toEqual({ updatedAt: 11, deviceId: 'local', deleted: true });
    expect(result.localMetas.get('a')).toMatchObject({ deleted: true, hash: '' });
  });

  it('deletes locally when the remote holds a newer tombstone', () => {
    const remote: ISyncRecordMap = { a: { updatedAt: 20, deviceId: 'other', deleted: true } };
    const result = mergeResource(
      { local: new Map([['a', { v: 1 }]]), meta: new Map([['a', meta({ v: 1 }, 10)]]), remote },
      ctx()
    );
    expect(result.applies).toEqual([{ entityId: 'a', op: 'delete' }]);
  });

  it('drops expired tombstones from the snapshot and meta', () => {
    const remote: ISyncRecordMap = { a: { updatedAt: 5, deviceId: 'other', deleted: true } };
    const result = mergeResource(
      { local: new Map(), meta: new Map([['a', { hash: '', updatedAt: 5, deviceId: 'other', deleted: true }]]), remote },
      ctx({ tombstoneCutoff: NOW })
    );
    expect(result.records).toEqual({});
    expect(result.dropped).toEqual(['a']);
    expect(result.remoteChanged).toBe(true);
  });

  it('re-creates a row whose remote was lost', () => {
    const result = mergeResource(
      { local: new Map([['a', { v: 1 }]]), meta: new Map([['a', meta({ v: 1 }, 10)]]), remote: {} },
      ctx()
    );
    expect(result.records.a).toMatchObject({ updatedAt: 10, data: { v: 1 } });
    expect(result.remoteChanged).toBe(true);
  });
});
