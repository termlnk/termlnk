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

import { describe, expect, it } from 'vitest';
import { SyncError } from '../common/sync-error';
import { createEncryptionHeader, deriveSyncKey } from '../crypto/sync-cipher';
import { parseSyncFile, readSnapshot, serializeSyncFile } from '../crypto/sync-file';

const SNAPSHOT = { resources: { host: { h1: { updatedAt: 1, deviceId: 'd', data: { name: 'x' } } } } };

describe('sync file', () => {
  it('round-trips a plaintext snapshot', () => {
    const file = parseSyncFile(serializeSyncFile(SNAPSHOT, null));
    expect(file.encryption).toBeNull();
    expect(readSnapshot(file, null)).toEqual(SNAPSHOT);
  });

  it('round-trips an encrypted snapshot and rejects a wrong passphrase', async () => {
    const header = createEncryptionHeader();
    const key = await deriveSyncKey('correct horse', header);
    const content = serializeSyncFile(SNAPSHOT, { key, header });
    expect(content).not.toContain('"name"');

    const file = parseSyncFile(content);
    expect(file.encryption?.salt).toBe(header.salt);
    expect(readSnapshot(file, key)).toEqual(SNAPSHOT);

    const wrongKey = await deriveSyncKey('wrong', header);
    expect(() => readSnapshot(file, wrongKey)).toThrow(SyncError);
    expect(() => readSnapshot(file, null)).toThrow(expect.objectContaining({ code: 'wrong_passphrase' }));
  });

  it('rejects files that are not Termlnk sync files', () => {
    expect(() => parseSyncFile('not json')).toThrow(expect.objectContaining({ code: 'invalid_remote' }));
    expect(() => parseSyncFile('{"format":"other"}')).toThrow(expect.objectContaining({ code: 'invalid_remote' }));
    expect(() => parseSyncFile('{"format":"termlnk-sync","version":99}')).toThrow(expect.objectContaining({ code: 'invalid_remote' }));
  });
});
