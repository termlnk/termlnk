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

import type { HTTPHeaders } from './headers';
import type { HTTPRequest } from './request';

export type HTTPEvent<T> = HTTPResponse<T> | HTTPProgress;
export enum HTTPEventType {
  DownloadProgress,
  Response,
}

interface IHTTPEvent {
  type: HTTPEventType;
}

export type HTTPResponseBody = string | ArrayBuffer | Blob | object | null;

export class HTTPResponse<T> implements IHTTPEvent {
  readonly type = HTTPEventType.Response;

  readonly body: T;
  readonly headers: HTTPHeaders;
  readonly status: number;
  readonly statusText: string;

  constructor({
    body,
    headers,
    status,
    statusText,
  }: {
    body: T;
    headers: HTTPHeaders;
    status: number;
    statusText: string;
  }) {
    this.body = body;
    this.headers = headers;
    this.status = status;
    this.statusText = statusText;
  }
}

export class HTTPProgress implements IHTTPEvent {
  readonly type = HTTPEventType.DownloadProgress;

  constructor(
    /** May be absent when the total size is not computable. */
    public readonly total: number | undefined,

    public readonly loaded: number,

    /** Only present if the responseType was `text`. */
    public readonly partialText?: string | undefined
  ) {
    // empty
  }
}

export class ResponseHeader {
  constructor(
    readonly headers: HTTPHeaders,
    readonly status: number,
    readonly statusText: string
  ) {
    // empty
  }
}

export class HTTPResponseError {
  readonly request: HTTPRequest;
  readonly headers?: HTTPHeaders;
  readonly status?: number;
  readonly statusText?: string;
  readonly error: any;

  constructor({
    request,
    headers,
    status,
    statusText,
    error,
  }: {
    request: HTTPRequest;
    headers?: HTTPHeaders;
    status?: number;
    statusText?: string;
    error: any;
  }) {
    this.request = request;
    this.headers = headers;
    this.status = status;
    this.statusText = statusText;
    this.error = error;
  }
}
