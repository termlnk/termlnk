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

import type { ISyncRecord, ISyncRecordMap } from '../models/snapshot';
import { SEED_TIMESTAMP } from '../common/constants';
import { hashData } from './hash';

export interface ILocalMeta {
  readonly hash: string;
  readonly updatedAt: number;
  readonly deviceId: string;
  readonly deleted: boolean;
}

export interface IMergeInput {
  // Current local rows keyed by entityId.
  readonly local: ReadonlyMap<string, unknown>;
  // Local state as of the last sync, keyed by entityId.
  readonly meta: ReadonlyMap<string, ILocalMeta>;
  readonly remote: ISyncRecordMap | undefined;
}

export interface IMergeContext {
  readonly deviceId: string;
  // First sync against this remote: rows without meta predate joining and get SEED_TIMESTAMP.
  readonly seeding: boolean;
  // Tombstones stamped before this are dropped.
  readonly tombstoneCutoff: number;
  // Allocates the stamp for a local change detected on `entityId`.
  readonly stamp: (entityId: string) => number;
}

export type MergeApply =
  | { readonly entityId: string; readonly op: 'upsert'; readonly data: unknown }
  | { readonly entityId: string; readonly op: 'delete' };

export interface IMergeResult {
  readonly records: Record<string, ISyncRecord>;
  // Remote wins that must be written to the local database.
  readonly applies: MergeApply[];
  // Meta for keys the remote won; safe to persist once the applies land.
  readonly remoteMetas: Map<string, ILocalMeta>;
  // Meta for keys the local side won; persist only after the snapshot is uploaded.
  readonly localMetas: Map<string, ILocalMeta>;
  // Keys whose meta should be removed (expired tombstones).
  readonly dropped: string[];
  readonly remoteChanged: boolean;
}

// Row-level last-writer-wins between the local database and the remote snapshot. Ties go to
// the remote: the conditional PUT serializes writers, so whoever uploaded first wins.
export function mergeResource(input: IMergeInput, ctx: IMergeContext): IMergeResult {
  const records: Record<string, ISyncRecord> = {};
  const applies: MergeApply[] = [];
  const remoteMetas = new Map<string, ILocalMeta>();
  const localMetas = new Map<string, ILocalMeta>();
  const dropped: string[] = [];
  let remoteChanged = false;

  const remote = input.remote ?? {};
  const keys = new Set<string>([...input.local.keys(), ...input.meta.keys(), ...Object.keys(remote)]);

  for (const entityId of keys) {
    const localRecord = resolveLocalRecord(entityId, input, ctx);
    const remoteRecord = Object.hasOwn(remote, entityId) ? remote[entityId] : undefined;
    const localWins = localRecord !== null && (!remoteRecord || localRecord.updatedAt > remoteRecord.updatedAt);
    const winner = localWins ? localRecord : remoteRecord;
    if (!winner) {
      continue;
    }

    if (winner.deleted && winner.updatedAt < ctx.tombstoneCutoff) {
      dropped.push(entityId);
      if (remoteRecord) {
        remoteChanged = true;
      }
      continue;
    }

    records[entityId] = winner;
    const meta = toMeta(winner);
    if (localWins) {
      localMetas.set(entityId, meta);
      remoteChanged = true;
      continue;
    }

    remoteMetas.set(entityId, meta);
    const hasLocal = input.local.has(entityId);
    if (winner.deleted) {
      if (hasLocal) {
        applies.push({ entityId, op: 'delete' });
      }
    } else if (!hasLocal || hashData(input.local.get(entityId)) !== meta.hash) {
      applies.push({ entityId, op: 'upsert', data: winner.data });
    }
  }

  return { records, applies, remoteMetas, localMetas, dropped, remoteChanged };
}

function resolveLocalRecord(entityId: string, input: IMergeInput, ctx: IMergeContext): ISyncRecord | null {
  const meta = input.meta.get(entityId);
  if (input.local.has(entityId)) {
    const data = input.local.get(entityId);
    if (meta && !meta.deleted && meta.hash === hashData(data)) {
      return { updatedAt: meta.updatedAt, deviceId: meta.deviceId, data };
    }
    const updatedAt = !meta && ctx.seeding ? SEED_TIMESTAMP : ctx.stamp(entityId);
    return { updatedAt, deviceId: ctx.deviceId, data };
  }
  if (!meta) {
    return null;
  }
  if (meta.deleted) {
    return { updatedAt: meta.updatedAt, deviceId: meta.deviceId, deleted: true };
  }
  return { updatedAt: ctx.stamp(entityId), deviceId: ctx.deviceId, deleted: true };
}

function toMeta(record: ISyncRecord): ILocalMeta {
  return {
    hash: record.deleted ? '' : hashData(record.data),
    updatedAt: record.updatedAt,
    deviceId: record.deviceId,
    deleted: record.deleted === true,
  };
}

export function maxUpdatedAt(records: ISyncRecordMap | undefined): number {
  let max = 0;
  for (const record of Object.values(records ?? {})) {
    if (record.updatedAt > max) {
      max = record.updatedAt;
    }
  }
  return max;
}
