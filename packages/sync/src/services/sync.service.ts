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
import type { ISyncError, ISyncState } from '../models/state';
import { createIdentifier } from '@termlnk/core';

export interface ISyncSettings {
  readonly enabled: boolean;
  readonly url: string;
  readonly username: string;
  readonly hasPassword: boolean;
  readonly remoteDir: string;
}

export interface ISyncSettingsInput {
  readonly url: string;
  readonly username: string;
  // Omitted keeps the stored password.
  readonly password?: string;
  readonly remoteDir: string;
}

export interface ISyncTestResult {
  readonly ok: boolean;
  readonly error: ISyncError | null;
}

// WebDAV sync of the syncable resources. Implemented in the main process by @termlnk/sync-core
// and in the renderer by the @termlnk/rpc-client facade.
export interface ISyncService {
  readonly state$: Observable<ISyncState>;

  getSettings(): Promise<ISyncSettings>;

  // Changing url / username / remoteDir points at a different remote, so local sync
  // metadata is reset and the next sync re-joins it.
  saveSettings(input: ISyncSettingsInput): Promise<void>;

  testConnection(input: ISyncSettingsInput): Promise<ISyncTestResult>;

  // Disabling clears local sync metadata; the next enable re-joins the remote.
  setEnabled(enabled: boolean): Promise<void>;

  // Never rejects for sync failures; they surface through state$.
  syncNow(): Promise<void>;

  // Derives the key for an encrypted remote; resolves the failure instead of rejecting so
  // the error code survives IPC.
  unlock(passphrase: string): Promise<ISyncError | null>;

  // Re-writes the remote file encrypted with `passphrase`, or in plaintext when null.
  setEncryption(passphrase: string | null): Promise<ISyncError | null>;
}

export const ISyncService = createIdentifier<ISyncService>('sync.sync-service');
