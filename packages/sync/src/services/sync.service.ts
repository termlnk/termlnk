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
  readonly password: string;
  readonly remoteDir: string;
  // Cloud data encryption passphrase; empty means the remote is stored in plaintext.
  readonly passphrase: string;
}

export interface ISyncSettingsInput {
  readonly url: string;
  readonly username: string;
  // Empty means no password.
  readonly password: string;
  readonly remoteDir: string;
  // Omitted keeps the current encryption; empty rewrites the remote in plaintext. While the
  // remote is unreadable (Locked) a new passphrase is only tried against it, never written.
  readonly passphrase?: string;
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
  // metadata is reset and the next sync re-joins it. Resolves sync failures (also published
  // on state$) instead of rejecting so the error code survives IPC.
  saveSettings(input: ISyncSettingsInput): Promise<ISyncError | null>;

  testConnection(input: ISyncSettingsInput): Promise<ISyncTestResult>;

  // Disabling clears local sync metadata; the next enable re-joins the remote.
  setEnabled(enabled: boolean): Promise<void>;

  // Never rejects for sync failures; they surface through state$.
  syncNow(): Promise<void>;
}

export const ISyncService = createIdentifier<ISyncService>('sync.sync-service');
