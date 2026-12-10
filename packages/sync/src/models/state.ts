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

export enum SyncStatus {
  Disabled = 'disabled',
  Idle = 'idle',
  Syncing = 'syncing',
  Error = 'error',
  // The remote file is encrypted and this device has no matching key.
  Locked = 'locked',
}

export type SyncErrorCode =
  | 'not_configured'
  | 'unauthorized'
  | 'network'
  | 'wrong_passphrase'
  | 'invalid_remote'
  | 'conflict'
  | 'bucket_not_found'
  | 'clock_skew'
  | 'unknown';

export interface ISyncError {
  readonly code: SyncErrorCode;
  readonly message: string;
}

export interface ISyncState {
  readonly status: SyncStatus;
  readonly lastSyncedAt: number | null;
  readonly error: ISyncError | null;
  // Whether the remote file is encrypted, as of the last successful read.
  readonly encrypted: boolean;
  // Whether writes to the remote are compare-and-swap. False when the server ignores or rejects
  // conditional requests (or sends no ETag): concurrent writers can overwrite each other until
  // the overwritten device re-uploads its rows on its next sync.
  readonly atomicWrites: boolean;
}
