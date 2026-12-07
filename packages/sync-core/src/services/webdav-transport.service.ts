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

import type { ResponseDataDetailed, WebDAVClient } from 'webdav';
import { createIdentifier, Disposable, Inject } from '@termlnk/core';
import { IFetchProvider } from '@termlnk/network';
import { createClient, getPatcher } from 'webdav';
import { SYNC_FILE_NAME } from '../common/constants';
import { SyncError } from '../common/sync-error';

export interface IWebDAVConnection {
  readonly url: string;
  readonly username: string;
  readonly password: string;
  readonly remoteDir: string;
}

export interface IRemoteSyncFile {
  readonly content: string;
  // Null when the server sends no ETag; writes then fall back to unconditional PUT.
  readonly etag: string | null;
}

export type WriteResult = 'ok' | 'conflict';

// `match`: overwrite only the version we read; `absent`: create only; `none`: the server sent
// no ETag, so the write cannot be conditional.
export type WritePrecondition =
  | { readonly kind: 'match'; readonly etag: string }
  | { readonly kind: 'absent' }
  | { readonly kind: 'none' };

export interface IWebDAVTransportService {
  testConnection(connection: IWebDAVConnection): Promise<void>;

  // Null when the sync file does not exist yet.
  readFile(connection: IWebDAVConnection): Promise<IRemoteSyncFile | null>;

  writeFile(connection: IWebDAVConnection, content: string, precondition: WritePrecondition): Promise<WriteResult>;
}

export const IWebDAVTransportService = createIdentifier<IWebDAVTransportService>('sync-core.webdav-transport.service');

export class WebDAVTransportService extends Disposable implements IWebDAVTransportService {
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

  async testConnection(connection: IWebDAVConnection): Promise<void> {
    const client = this._createClient(connection);
    await this._call(async () => {
      if (!(await client.exists(dirPath(connection)))) {
        await client.createDirectory(dirPath(connection), { recursive: true });
      }
    });
  }

  async readFile(connection: IWebDAVConnection): Promise<IRemoteSyncFile | null> {
    const client = this._createClient(connection);
    try {
      const response = await client.getFileContents(filePath(connection), { format: 'text', details: true }) as ResponseDataDetailed<string>;
      return { content: response.data, etag: response.headers.etag ?? null };
    } catch (err) {
      if (statusOf(err) === 404) {
        return null;
      }
      throw toTransportError(err);
    }
  }

  async writeFile(connection: IWebDAVConnection, content: string, precondition: WritePrecondition): Promise<WriteResult> {
    const client = this._createClient(connection);
    const headers = preconditionHeaders(precondition);
    try {
      return await this._put(client, connection, content, headers);
    } catch (err) {
      // 404/409 on PUT: the parent collection does not exist yet.
      const status = statusOf(err);
      if (status !== 404 && status !== 409) {
        throw toTransportError(err);
      }
    }
    await this._call(() => client.createDirectory(dirPath(connection), { recursive: true }));
    try {
      return await this._put(client, connection, content, headers);
    } catch (err) {
      throw toTransportError(err);
    }
  }

  private async _put(client: WebDAVClient, connection: IWebDAVConnection, content: string, headers: Record<string, string>): Promise<WriteResult> {
    try {
      await client.putFileContents(filePath(connection), content, { overwrite: true, headers });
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

  private _createClient(connection: IWebDAVConnection): WebDAVClient {
    return createClient(connection.url, {
      username: connection.username || undefined,
      password: connection.password || undefined,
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

function dirPath(connection: IWebDAVConnection): string {
  const trimmed = connection.remoteDir.trim().replace(/\/+$/, '');
  return trimmed.startsWith('/') ? trimmed || '/' : `/${trimmed}`;
}

function filePath(connection: IWebDAVConnection): string {
  const dir = dirPath(connection);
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
