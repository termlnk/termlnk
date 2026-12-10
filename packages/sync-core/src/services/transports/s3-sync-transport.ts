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

import type { IS3SyncTarget } from '@termlnk/sync';
import type { IRemoteSyncFile, ISyncTransport, WritePrecondition, WriteResult } from './sync-transport';
import { Hash } from '@smithy/hash-node';
import { SignatureV4 } from '@smithy/signature-v4';
import { Inject } from '@termlnk/core';
import { IFetchProvider } from '@termlnk/network';
import { DEFAULT_S3_PREFIX, resolveS3Endpoint, S3_PRESET_SPECS } from '@termlnk/sync';
import { REQUEST_TIMEOUT_MS, SYNC_FILE_NAME } from '../../common/constants';
import { SyncError } from '../../common/sync-error';

interface IS3Response {
  readonly status: number;
  readonly headers: Headers;
  readonly body: string;
  // S3 error <Code>, empty on success.
  readonly code: string;
}

// Reads and writes the sync file as one object over the S3 REST API, signed with SigV4 and sent
// through IFetchProvider so the user's proxy applies. Conditional PUTs are sent only to services
// known to enforce them; a 501 downgrades the remote to unconditional writes for this process.
export class S3SyncTransport implements ISyncTransport<IS3SyncTarget> {
  readonly provider = 's3';

  // Identities of remotes that rejected conditional requests.
  private readonly _unconditional = new Set<string>();

  constructor(@Inject(IFetchProvider) private readonly _fetchProvider: IFetchProvider) {}

  identity(target: IS3SyncTarget): string {
    const { endpoint } = resolveS3Endpoint(target);
    return `s3|${endpoint}|${target.bucket.trim()}|${normalizePrefix(target.prefix)}`;
  }

  atomicWrites(target: IS3SyncTarget): boolean {
    return S3_PRESET_SPECS[target.preset].conditionalWrites === 'supported' && !this._unconditional.has(this.identity(target));
  }

  // GET verifies the bucket, the credentials and read access; S3 has no folders to create.
  async testConnection(target: IS3SyncTarget): Promise<void> {
    await this.readFile(target);
  }

  async readFile(target: IS3SyncTarget): Promise<IRemoteSyncFile | null> {
    const response = await this._send(target, 'GET');
    if (response.status === 200) {
      return { content: response.body, etag: response.headers.get('etag') };
    }
    if (response.status === 404 && response.code !== 'NoSuchBucket') {
      return null;
    }
    throw toS3Error(response);
  }

  async writeFile(target: IS3SyncTarget, content: string, precondition: WritePrecondition): Promise<WriteResult> {
    const headers = this.atomicWrites(target) ? preconditionHeaders(precondition) : {};
    const response = await this._send(target, 'PUT', content, headers);
    if (response.status === 200) {
      return 'ok';
    }
    if (Object.keys(headers).length > 0 && rejectsPrecondition(response, precondition)) {
      this._unconditional.add(this.identity(target));
      return this.writeFile(target, content, precondition);
    }
    // 409: a concurrent conditional request; 404 on If-Match: the object was deleted meanwhile.
    if (response.status === 412 || response.status === 409 || (response.status === 404 && response.code === 'NoSuchKey')) {
      return 'conflict';
    }
    throw toS3Error(response);
  }

  private async _send(target: IS3SyncTarget, method: 'GET' | 'PUT', body?: string, extraHeaders: Record<string, string> = {}): Promise<IS3Response> {
    const url = objectUrl(target);
    const { region } = resolveS3Endpoint(target);
    const signer = new SignatureV4({
      service: 's3',
      region,
      credentials: { accessKeyId: target.accessKeyId.trim(), secretAccessKey: target.secretAccessKey },
      sha256: Hash.bind(null, 'sha256'),
      // The path is already escaped once, which is all S3 expects.
      uriEscapePath: false,
      applyChecksum: true,
    });
    const signed = await signer.sign({
      method,
      protocol: url.protocol,
      hostname: url.hostname,
      port: url.port ? Number(url.port) : undefined,
      path: url.pathname,
      query: {},
      headers: {
        host: url.host,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...extraHeaders,
      },
      body,
    });
    // fetch derives Host from the URL itself.
    const { host: _host, ...headers } = signed.headers;

    let response: Response;
    let text: string;
    try {
      response = await this._fetchProvider.fetch(url.toString(), {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      text = await response.text();
    } catch (err) {
      throw new SyncError('network', err instanceof Error ? err.message : String(err));
    }
    return { status: response.status, headers: response.headers, body: text, code: response.ok ? '' : xmlTag(text, 'Code') };
  }
}

export function objectUrl(target: IS3SyncTarget): URL {
  const { endpoint, pathStyle } = resolveS3Endpoint(target);
  const base = new URL(endpoint);
  const bucket = target.bucket.trim();
  const key = encodeKey(objectKey(target));
  if (pathStyle) {
    return new URL(`${base.protocol}//${base.host}/${encodeURIComponent(bucket)}/${key}`);
  }
  return new URL(`${base.protocol}//${bucket}.${base.host}/${key}`);
}

function objectKey(target: IS3SyncTarget): string {
  const prefix = normalizePrefix(target.prefix);
  return prefix ? `${prefix}/${SYNC_FILE_NAME}` : SYNC_FILE_NAME;
}

function normalizePrefix(prefix: string): string {
  return (prefix.trim() || DEFAULT_S3_PREFIX).replace(/^\/+|\/+$/g, '');
}

// RFC 3986 per segment, as SigV4 canonicalizes S3 paths; encodeURIComponent leaves !'()* as is.
function encodeKey(key: string): string {
  return key
    .split('/')
    .map((segment) => encodeURIComponent(segment).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`))
    .join('/');
}

function preconditionHeaders(precondition: WritePrecondition): Record<string, string> {
  if (precondition.kind === 'match') {
    return { 'If-Match': precondition.etag };
  }
  if (precondition.kind === 'absent') {
    return { 'If-None-Match': '*' };
  }
  return {};
}

// Services without conditional writes answer 501 NotImplemented (some with 400). Older MinIO
// builds answer If-None-Match: * on a missing key with 404 NoSuchKey instead of writing it.
function rejectsPrecondition(response: IS3Response, precondition: WritePrecondition): boolean {
  if (response.status === 501 || response.code === 'NotImplemented') {
    return true;
  }
  return precondition.kind === 'absent' && response.status === 404 && response.code === 'NoSuchKey';
}

function xmlTag(xml: string, tag: string): string {
  return new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml)?.[1] ?? '';
}

function toS3Error(response: IS3Response): SyncError {
  const message = xmlTag(response.body, 'Message') || response.body.slice(0, 200);
  const detail = `${response.status} ${response.code}${message ? `: ${message}` : ''}`;
  if (response.code === 'RequestTimeTooSkewed') {
    return new SyncError('clock_skew', detail);
  }
  if (response.code === 'NoSuchBucket') {
    return new SyncError('bucket_not_found', detail);
  }
  if (response.status === 401 || response.status === 403) {
    return new SyncError('unauthorized', detail);
  }
  return new SyncError('unknown', detail);
}
