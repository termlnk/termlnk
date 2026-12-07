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

import type { ISyncEncryptionHeader } from '../models/snapshot';
import { Buffer } from 'node:buffer';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { argon2id } from 'hash-wasm';
import { SyncError } from '../common/sync-error';

const KEY_BYTES = 32;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export function createEncryptionHeader(): ISyncEncryptionHeader {
  return {
    kdf: 'argon2id',
    salt: randomBytes(SALT_BYTES).toString('base64'),
    memoryKiB: 65_536,
    iterations: 3,
    parallelism: 1,
    cipher: 'aes-256-gcm',
  };
}

export async function deriveSyncKey(passphrase: string, header: ISyncEncryptionHeader): Promise<Uint8Array> {
  return argon2id({
    password: passphrase,
    salt: Buffer.from(header.salt, 'base64'),
    memorySize: header.memoryKiB,
    iterations: header.iterations,
    parallelism: header.parallelism,
    hashLength: KEY_BYTES,
    outputType: 'binary',
  });
}

export function encryptPayload(key: Uint8Array, plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64');
}

// A wrong key and a tampered payload are indistinguishable under GCM; both surface as
// wrong_passphrase so the user is asked again.
export function decryptPayload(key: Uint8Array, payload: string): string {
  const raw = Buffer.from(payload, 'base64');
  if (raw.length < IV_BYTES + TAG_BYTES) {
    throw new SyncError('invalid_remote', 'Encrypted sync payload is truncated');
  }
  const iv = raw.subarray(0, IV_BYTES);
  const tag = raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ciphertext = raw.subarray(IV_BYTES + TAG_BYTES);
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    throw new SyncError('wrong_passphrase', 'Cannot decrypt the remote sync file with this passphrase');
  }
}
