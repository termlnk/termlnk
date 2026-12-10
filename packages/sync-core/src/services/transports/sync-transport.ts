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

import type { ISyncTarget, SyncProvider } from '@termlnk/sync';
import { createIdentifier } from '@termlnk/core';

export interface IRemoteSyncFile {
  readonly content: string;
  // Null when the server sends no ETag; writes then fall back to unconditional PUT.
  readonly etag: string | null;
}

export type WriteResult = 'ok' | 'conflict';

// `match`: overwrite only the version we read; `absent`: create only; `none`: the server sent
// no ETag, so the write cannot be conditional.
export type WritePrecondition =
  | { readonly kind: 'match'; readonly etag: string }
  | { readonly kind: 'absent' }
  | { readonly kind: 'none' };

// Stores the sync file on one kind of remote. SyncService picks the transport by the target's
// provider; failures are thrown as SyncError.
export interface ISyncTransport<T extends ISyncTarget = ISyncTarget> {
  readonly provider: SyncProvider;

  // Two targets with the same identity are the same remote; a change resets sync metadata.
  identity(target: T): string;

  // Whether conditional writes to this target are enforced, as far as known.
  atomicWrites(target: T): boolean;

  testConnection(target: T): Promise<void>;

  // Null when the sync file does not exist yet.
  readFile(target: T): Promise<IRemoteSyncFile | null>;

  writeFile(target: T, content: string, precondition: WritePrecondition): Promise<WriteResult>;
}

export const ISyncTransport = createIdentifier<ISyncTransport>('sync-core.sync-transport');
