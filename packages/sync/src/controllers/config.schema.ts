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

import type { DependencyOverride } from '@termlnk/core';
import type { IS3SyncTarget, IWebDAVSyncTarget, SyncProvider } from '../models/target';

export const SYNC_PLUGIN_CONFIG_KEY = 'sync.config';

// Stored connection settings: the target minus its discriminant, with the WebDAV password and
// the S3 secret key as SecretCipher ciphertext.
export type IWebDAVSyncConfig = Omit<IWebDAVSyncTarget, 'provider'>;
export type IS3SyncConfig = Omit<IS3SyncTarget, 'provider'>;

// Runtime fields (override) plus persisted fields read/written via ConfigRepository subKeys.
// This key is device-specific and never enters the sync snapshot itself.
export interface ISyncPluginConfig {
  override?: DependencyOverride;

  enabled?: boolean;
  // Active remote; absent means 'webdav'. Both connection settings are kept so switching back
  // does not lose the other one.
  provider?: SyncProvider;
  webdav?: IWebDAVSyncConfig;
  s3?: IS3SyncConfig;

  // Cloud data encryption passphrase (SecretCipher ciphertext); absent means plaintext.
  encryptionPassphrase?: string;
  // Cache of the key derived from the passphrase (SecretCipher ciphertext, base64 inside) and
  // the remote salt it was derived with; a salt mismatch means the remote was re-encrypted.
  encryptionKey?: string;
  encryptionSalt?: string;

  // Random per-device id; LWW tie-breaker and author stamp of local changes.
  deviceId?: string;
  lastSyncedAt?: number;
  // Highest updatedAt seen locally or remotely; keeps local stamps monotonic under clock skew.
  clockHigh?: number;
}

export const defaultPluginConfig: ISyncPluginConfig = {};
