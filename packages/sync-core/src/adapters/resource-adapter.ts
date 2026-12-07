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

import type { Observable } from 'rxjs';
import type { SyncResourceId } from '../common/constants';
import { createIdentifier } from '@termlnk/core';

// Bridges one syncable resource to the database. Records are plain JSON with secrets in
// plaintext (repositories re-encrypt with the local cipher on write) and without
// device-local fields, so the content hash only changes on real edits.
export interface IResourceAdapter {
  readonly resource: SyncResourceId;

  // EntityIds touched by local writes, including the engine's own applies.
  readonly changed$: Observable<string>;

  list(): Promise<Map<string, unknown>>;

  upsert(entityId: string, data: unknown): Promise<void>;

  delete(entityId: string): Promise<void>;
}

export const IResourceAdapter = createIdentifier<IResourceAdapter>('sync-core.resource-adapter');

// Drops columns that change without a user edit (e.g. `updatedAt` bumped by $onUpdate).
export function omitFields<T extends object>(row: T, fields: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const field of fields) {
    delete out[field];
  }
  return out;
}

export function toRecordMap<T extends { id: string }>(rows: readonly T[], project: (row: T) => unknown): Map<string, unknown> {
  return new Map(rows.map((row) => [row.id, project(row)]));
}
