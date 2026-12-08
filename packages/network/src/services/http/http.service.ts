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

import type { IDisposable, Nullable } from '@termlnk/core';
import type { Observable } from 'rxjs';
import type { HTTPResponseType } from './http';
import type { HTTPHandlerFn, HTTPInterceptorFn, RequestPipe } from './interceptor';
import type { HTTPRequestMethod } from './request';
import type { HTTPResponse } from './response';
import { Disposable, removeAt, toDisposable } from '@termlnk/core';
import { firstValueFrom } from 'rxjs';
import { HTTPHeaders } from './headers';
import { IHTTPImplementation } from './implementations/implementation';
import { HTTPParams } from './params';
import { HTTPRequest } from './request';

export interface IRequestParams {
  params?: { [param: string]: string | number | boolean };

  headers?: { [key: string]: string | number | boolean };

  responseType?: HTTPResponseType;

  withCredentials?: boolean;
}

export interface IPostRequestParams extends IRequestParams {
  body?: unknown;
}

export interface IHTTPInterceptor {
  /** Lower values run earlier (closer to the caller). Defaults to 0. */
  priority?: number;

  interceptor: HTTPInterceptorFn;
}

export class HTTPService extends Disposable {
  private readonly _interceptors: IHTTPInterceptor[] = [];

  private _pipe: Nullable<RequestPipe>;

  constructor(@IHTTPImplementation private readonly _http: IHTTPImplementation) {
    super();
  }

  registerHTTPInterceptor(interceptor: IHTTPInterceptor): IDisposable {
    if (this._interceptors.includes(interceptor)) {
      throw new Error('[HTTPService]: The interceptor has already been registered!');
    }

    this._interceptors.push(interceptor);
    this._interceptors.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
    this._pipe = null;

    return toDisposable(() => removeAt(this._interceptors, interceptor));
  }

  get<T>(url: string, params?: IRequestParams): Promise<HTTPResponse<T>> {
    return this.request<T>('GET', url, params);
  }

  post<T>(url: string, params?: IPostRequestParams): Promise<HTTPResponse<T>> {
    return this.request<T>('POST', url, params);
  }

  put<T>(url: string, params?: IPostRequestParams): Promise<HTTPResponse<T>> {
    return this.request<T>('PUT', url, params);
  }

  delete<T>(url: string, params?: IRequestParams): Promise<HTTPResponse<T>> {
    return this.request<T>('DELETE', url, params);
  }

  patch<T>(url: string, params?: IPostRequestParams): Promise<HTTPResponse<T>> {
    return this.request<T>('PATCH', url, params);
  }

  async request<T>(method: HTTPRequestMethod, url: string, options?: IRequestParams): Promise<HTTPResponse<T>> {
    const request = new HTTPRequest(method, url, {
      headers: new HTTPHeaders(options?.headers),
      params: new HTTPParams(options?.params),
      withCredentials: options?.withCredentials ?? false,
      responseType: options?.responseType ?? 'json',
      body: (['GET', 'DELETE'].includes(method)) ? undefined : (options as IPostRequestParams)?.body,
    });

    return await firstValueFrom(this._runInterceptorsAndImplementation(request)) as HTTPResponse<T>;
  }

  private _runInterceptorsAndImplementation(request: HTTPRequest): Observable<HTTPResponse<unknown>> {
    this._pipe ??= this._interceptors
      .map((handler) => handler.interceptor)
      .reduceRight<RequestPipe>(
        (nextHandlerFunction, interceptorFunction) => chainInterceptorFn(nextHandlerFunction, interceptorFunction),
        (requestFromPrevInterceptor, finalHandler) => finalHandler(requestFromPrevInterceptor)
      );

    return this._pipe(request, (requestToNext) => this._http.send(requestToNext));
  }
}

function chainInterceptorFn(afterInterceptorChain: RequestPipe, currentInterceptorFn: HTTPInterceptorFn): RequestPipe {
  return (prevRequest: HTTPRequest, nextHandlerFn: HTTPHandlerFn) =>
    currentInterceptorFn(prevRequest, (nextRequest) => afterInterceptorChain(nextRequest, nextHandlerFn));
}
