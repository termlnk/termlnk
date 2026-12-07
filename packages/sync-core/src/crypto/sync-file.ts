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

import type { ISyncEncryptionHeader, ISyncFile, ISyncSnapshot } from '../models/snapshot';
import { SYNC_FILE_FORMAT, SYNC_FILE_VERSION } from '../common/constants';
import { SyncError } from '../common/sync-error';
import { decryptPayload, encryptPayload } from './sync-cipher';

export interface ISyncFileEncryption {
  readonly key: Uint8Array;
  readonly header: ISyncEncryptionHeader;
}

export function parseSyncFile(content: string): ISyncFile {
  let file: ISyncFile;
  try {
    file = JSON.parse(content) as ISyncFile;
  } catch {
    throw new SyncError('invalid_remote', 'The remote sync file is not valid JSON');
  }
  if (!file || file.format !== SYNC_FILE_FORMAT) {
    throw new SyncError('invalid_remote', 'The remote file is not a Termlnk sync file');
  }
  if (file.version !== SYNC_FILE_VERSION) {
    throw new SyncError('invalid_remote', `Unsupported sync file version ${String(file.version)}; update Termlnk on all devices`);
  }
  return file;
}

// `key` must match file.encryption; callers check the salt before decrypting.
export function readSnapshot(file: ISyncFile, key: Uint8Array | null): ISyncSnapshot {
  if (!file.encryption) {
    return asSnapshot(file.payload);
  }
  if (!key || typeof file.payload !== 'string') {
    throw new SyncError('wrong_passphrase', 'The remote sync file is encrypted');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(decryptPayload(key, file.payload));
  } catch (err) {
    if (err instanceof SyncError) {
      throw err;
    }
    throw new SyncError('invalid_remote', 'The decrypted sync payload is not valid JSON');
  }
  return asSnapshot(parsed);
}

export function serializeSyncFile(snapshot: ISyncSnapshot, encryption: ISyncFileEncryption | null): string {
  const file: ISyncFile = {
    format: SYNC_FILE_FORMAT,
    version: SYNC_FILE_VERSION,
    encryption: encryption?.header ?? null,
    payload: encryption ? encryptPayload(encryption.key, JSON.stringify(snapshot)) : snapshot,
  };
  return JSON.stringify(file);
}

function asSnapshot(value: unknown): ISyncSnapshot {
  const resources = (value as ISyncSnapshot | null)?.resources;
  if (!resources || typeof resources !== 'object') {
    throw new SyncError('invalid_remote', 'The remote sync file has no resources');
  }
  return { resources };
}
