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

import type { SyncResourceId } from '../common/constants';

export interface ISyncRecord {
  readonly updatedAt: number;
  readonly deviceId: string;
  // Tombstones carry no data.
  readonly deleted?: true;
  readonly data?: unknown;
}

export type ISyncRecordMap = Readonly<Record<string, ISyncRecord>>;

export interface ISyncSnapshot {
  readonly resources: Readonly<Partial<Record<SyncResourceId, ISyncRecordMap>>>;
}

export interface ISyncEncryptionHeader {
  readonly kdf: 'argon2id';
  readonly salt: string;
  readonly memoryKiB: number;
  readonly iterations: number;
  readonly parallelism: number;
  readonly cipher: 'aes-256-gcm';
}

// On-disk layout of the remote file. `payload` is the snapshot itself when `encryption` is
// null, otherwise base64(iv || tag || ciphertext) of its JSON.
export interface ISyncFile {
  readonly format: string;
  readonly version: number;
  readonly encryption: ISyncEncryptionHeader | null;
  readonly payload: ISyncSnapshot | string;
}
