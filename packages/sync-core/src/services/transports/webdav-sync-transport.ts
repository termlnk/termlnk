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

import type { IWebDAVSyncTarget } from '@termlnk/sync';
import type { ResponseDataDetailed, WebDAVClient } from 'webdav';
import type { IRemoteSyncFile, ISyncTransport, WritePrecondition, WriteResult } from './sync-transport';
import { Disposable, Inject } from '@termlnk/core';
import { IFetchProvider } from '@termlnk/network';
import { DEFAULT_SYNC_REMOTE_DIR } from '@termlnk/sync';
import { createClient, getPatcher } from 'webdav';
import { SYNC_FILE_NAME } from '../../common/constants';
import { SyncError } from '../../common/sync-error';

export class WebDAVSyncTransport extends Disposable implements ISyncTransport<IWebDAVSyncTarget> {
  readonly provider = 'webdav';

  constructor(@Inject(IFetchProvider) fetchProvider: IFetchProvider) {
    super();
    // The webdav client fetches through a module-wide hot-patcher; routing it through
    // IFetchProvider makes sync honor the user's proxy settings.
    getPatcher().patch('fetch', (...args: unknown[]) => fetchProvider.fetch(args[0] as string, args[1] as RequestInit));
  }

  override dispose(): void {
    super.dispose();
    getPatcher().restore('fetch');
  }

  identity(target: IWebDAVSyncTarget): string {
    return `webdav|${target.url.trim()}|${target.username}|${dirPath(target)}`;
  }

  // A missing ETag is detected per read by SyncService.
  atomicWrites(): boolean {
    return true;
  }

  async testConnection(target: IWebDAVSyncTarget): Promise<void> {
    const client = this._createClient(target);
    await this._call(async () => {
      if (!(await client.exists(dirPath(target)))) {
        await client.createDirectory(dirPath(target), { recursive: true });
      }
    });
  }

  async readFile(target: IWebDAVSyncTarget): Promise<IRemoteSyncFile | null> {
    const client = this._createClient(target);
    try {
      const response = await client.getFileContents(filePath(target), { format: 'text', details: true }) as ResponseDataDetailed<string>;
      return { content: response.data, etag: response.headers.etag ?? null };
    } catch (err) {
      if (statusOf(err) === 404) {
        return null;
      }
      throw toTransportError(err);
    }
  }

  async writeFile(target: IWebDAVSyncTarget, content: string, precondition: WritePrecondition): Promise<WriteResult> {
    const client = this._createClient(target);
    const headers = preconditionHeaders(precondition);
    try {
      return await this._put(client, target, content, headers);
    } catch (err) {
      // 404/409 on PUT: the parent collection does not exist yet.
      const status = statusOf(err);
      if (status !== 404 && status !== 409) {
        throw toTransportError(err);
      }
    }
    await this._call(() => client.createDirectory(dirPath(target), { recursive: true }));
    try {
      return await this._put(client, target, content, headers);
    } catch (err) {
      throw toTransportError(err);
    }
  }

  private async _put(client: WebDAVClient, target: IWebDAVSyncTarget, content: string, headers: Record<string, string>): Promise<WriteResult> {
    try {
      await client.putFileContents(filePath(target), content, { overwrite: true, headers });
      return 'ok';
    } catch (err) {
      if (statusOf(err) === 412) {
        return 'conflict';
      }
      throw err;
    }
  }

  private async _call<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      throw toTransportError(err);
    }
  }

  private _createClient(target: IWebDAVSyncTarget): WebDAVClient {
    return createClient(target.url.trim(), {
      username: target.username || undefined,
      password: target.password || undefined,
    });
  }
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

function dirPath(target: IWebDAVSyncTarget): string {
  const trimmed = target.remoteDir.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return DEFAULT_SYNC_REMOTE_DIR;
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function filePath(target: IWebDAVSyncTarget): string {
  const dir = dirPath(target);
  return dir === '/' ? `/${SYNC_FILE_NAME}` : `${dir}/${SYNC_FILE_NAME}`;
}

function statusOf(err: unknown): number | undefined {
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
}

function toTransportError(err: unknown): SyncError {
  if (err instanceof SyncError) {
    return err;
  }
  const status = statusOf(err);
  const message = err instanceof Error ? err.message : String(err);
  if (status === 401 || status === 403) {
    return new SyncError('unauthorized', message);
  }
  if (status === undefined) {
    return new SyncError('network', message);
  }
  return new SyncError('unknown', message);
}
