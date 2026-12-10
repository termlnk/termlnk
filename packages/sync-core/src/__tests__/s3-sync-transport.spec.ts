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

// @vitest-environment node

import type { IS3SyncTarget, S3Preset } from '@termlnk/sync';
import { createHash } from 'node:crypto';
import { DEFAULT_S3_SYNC_TARGET } from '@termlnk/sync';
import { describe, expect, it } from 'vitest';
import { objectUrl, S3SyncTransport } from '../services/transports/s3-sync-transport';

interface ISentRequest {
  readonly url: string;
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body: string | undefined;
}

type Reply = (request: ISentRequest) => { status: number; body?: string; headers?: Record<string, string> };

function errorXml(code: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>${code} message</Message></Error>`;
}

function createTransport(...replies: Reply[]) {
  const sent: ISentRequest[] = [];
  const fetch = (async (input: string, init: RequestInit) => {
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const request = { url: input, method: init.method ?? 'GET', headers, body: init.body as string | undefined };
    sent.push(request);
    const reply = replies.shift();
    if (!reply) {
      throw new Error('unexpected request');
    }
    const response = reply(request);
    return new Response(response.body ?? null, { status: response.status, headers: response.headers });
  }) as typeof globalThis.fetch;
  return { transport: new S3SyncTransport({ fetch }), sent };
}

function target(preset: S3Preset, patch: Partial<IS3SyncTarget> = {}): IS3SyncTarget {
  return { ...DEFAULT_S3_SYNC_TARGET, preset, bucket: 'notes', accessKeyId: 'AKID', secretAccessKey: 'secret', ...patch };
}

describe('S3SyncTransport', () => {
  it.each([
    [target('aws', { region: 'eu-west-1' }), 'https://notes.s3.eu-west-1.amazonaws.com/termlnk/termlnk-sync.json'],
    [target('r2', { accountId: 'acc' }), 'https://notes.acc.r2.cloudflarestorage.com/termlnk/termlnk-sync.json'],
    [target('oss', { region: 'cn-shanghai' }), 'https://notes.s3.oss-cn-shanghai.aliyuncs.com/termlnk/termlnk-sync.json'],
    [target('cos', { region: 'ap-beijing', bucket: 'notes-1250000000' }), 'https://notes-1250000000.cos.ap-beijing.myqcloud.com/termlnk/termlnk-sync.json'],
    [target('minio', { endpoint: 'http://nas.local:9000/', pathStyle: true, prefix: '/backups/my termlnk(1)/' }), 'http://nas.local:9000/notes/backups/my%20termlnk%281%29/termlnk-sync.json'],
    [target('other', { endpoint: 'https://s3.example.com', prefix: '' }), 'https://notes.s3.example.com/termlnk/termlnk-sync.json'],
  ])('addresses the sync object of %#', (t, url) => {
    expect(objectUrl(t).toString()).toBe(url);
  });

  it('signs with the resolved region and the payload hash', async () => {
    const { transport, sent } = createTransport(() => ({ status: 200, headers: { etag: '"e2"' } }));
    await transport.writeFile(target('r2', { accountId: 'acc' }), '{"a":1}', { kind: 'match', etag: '"e1"' });

    const { headers, body } = sent[0];
    expect(headers.authorization).toMatch(/Credential=AKID\/\d{8}\/auto\/s3\/aws4_request/);
    expect(headers.authorization).toMatch(/SignedHeaders=[^,]*if-match/);
    expect(headers['x-amz-content-sha256']).toBe(createHash('sha256').update(body!).digest('hex'));
    expect(headers['if-match']).toBe('"e1"');
  });

  it.each([
    [404, 'NoSuchKey', null],
    [404, 'NoSuchBucket', 'bucket_not_found'],
    [403, 'RequestTimeTooSkewed', 'clock_skew'],
    [403, 'AccessDenied', 'unauthorized'],
    [500, 'InternalError', 'unknown'],
  ])('maps a %i %s read', async (status, code, expected) => {
    const { transport } = createTransport(() => ({ status, body: errorXml(code) }));
    const read = transport.readFile(target('aws'));
    if (expected === null) {
      await expect(read).resolves.toBeNull();
    } else {
      await expect(read).rejects.toMatchObject({ code: expected });
    }
  });

  it('falls back to unconditional writes when the service rejects preconditions', async () => {
    const t = target('other', { endpoint: 'https://s3.example.com' });
    const { transport, sent } = createTransport(
      () => ({ status: 501, body: errorXml('NotImplemented') }),
      () => ({ status: 200 }),
      () => ({ status: 200 })
    );

    expect(await transport.writeFile(t, '{}', { kind: 'absent' })).toBe('ok');
    expect(sent[0].headers['if-none-match']).toBe('*');
    expect(sent[1].headers).not.toHaveProperty('if-none-match');
    expect(transport.atomicWrites(t)).toBe(false);

    await transport.writeFile(t, '{}', { kind: 'match', etag: '"e1"' });
    expect(sent).toHaveLength(3);
    expect(sent[2].headers).not.toHaveProperty('if-match');
  });

  it.each(['oss', 'cos', 'b2'] as const)('never sends preconditions to %s', async (preset) => {
    const { transport, sent } = createTransport(() => ({ status: 200 }));
    expect(transport.atomicWrites(target(preset))).toBe(false);
    await transport.writeFile(target(preset), '{}', { kind: 'match', etag: '"e1"' });
    expect(sent[0].headers).not.toHaveProperty('if-match');
  });

  it.each([
    [412, 'PreconditionFailed'],
    [409, 'ConditionalRequestConflict'],
    [404, 'NoSuchKey'],
  ])('reports a lost race (%i %s) as a conflict', async (status, code) => {
    const { transport } = createTransport(() => ({ status, body: errorXml(code) }));
    expect(await transport.writeFile(target('aws'), '{}', { kind: 'match', etag: '"e1"' })).toBe('conflict');
  });
});
