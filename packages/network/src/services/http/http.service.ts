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
import type { HTTPEvent, HTTPResponse } from './response';
import { Disposable, removeAt, toDisposable } from '@termlnk/core';
import { firstValueFrom, of } from 'rxjs';
import { concatMap } from 'rxjs/operators';
import { HTTPHeaders } from './headers';
import { IHTTPImplementation } from './implementations/implementation';
import { HTTPParams } from './params';
import { HTTPRequest } from './request';

export interface IRequestParams {
  params?: { [param: string]: string | number | boolean };

  headers?: { [key: string]: string | number | boolean };

  responseType?: HTTPResponseType;

  withCredentials?: boolean;

  reportProgress?: boolean;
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
  private _interceptors: IHTTPInterceptor[] = [];

  private _pipe: Nullable<RequestPipe<any>>;

  constructor(@IHTTPImplementation private readonly _http: IHTTPImplementation) {
    super();
  }

  registerHTTPInterceptor(interceptor: IHTTPInterceptor): IDisposable {
    if (this._interceptors.includes(interceptor)) {
      throw new Error('[HTTPService]: The interceptor has already been registered!');
    }

    this._interceptors.push(interceptor);
    this._interceptors = this._interceptors.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));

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
    const headers = new HTTPHeaders(options?.headers);
    const params = new HTTPParams(options?.params);
    const request = new HTTPRequest(method, url, {
      headers,
      params,
      withCredentials: options?.withCredentials ?? false,
      responseType: options?.responseType ?? 'json',
      body: (['GET', 'DELETE'].includes(method)) ? undefined : (options as IPostRequestParams)?.body,
    });

    const events$: Observable<HTTPEvent<any>> = of(request).pipe(
      concatMap((request) => this._runInterceptorsAndImplementation(request))
    );

    // The event$ may emit multiple values, but we only care about the first one.
    const result = await firstValueFrom(events$);
    return result as HTTPResponse<T>;
  }

  /**
   * @deprecated Please use `stream` method instead.
   */
  stream<T>(method: HTTPRequestMethod, url: string, _params?: IRequestParams): Observable<HTTPEvent<T>> {
    const headers = new HTTPHeaders(_params?.headers);
    const params = new HTTPParams(_params?.params);
    const request = new HTTPRequest(method, url, {
      headers,
      params,
      withCredentials: _params?.withCredentials ?? false,
      reportProgress: true,
      responseType: _params?.responseType ?? 'json',
      body: (['GET', 'DELETE'].includes(method)) ? undefined : (_params as IPostRequestParams)?.body,
    });

    return of(request).pipe(concatMap((request) => this._runInterceptorsAndImplementation(request)));
  }

  private _runInterceptorsAndImplementation(request: HTTPRequest): Observable<HTTPEvent<any>> {
    if (!this._pipe) {
      this._pipe = this._interceptors
        .map((handler) => handler.interceptor)
        .reduceRight(
          (nextHandlerFunction, interceptorFunction: HTTPInterceptorFn) =>
            chainInterceptorFn(nextHandlerFunction, interceptorFunction),
          (requestFromPrevInterceptor, finalHandler) => finalHandler(requestFromPrevInterceptor)
        );
    }

    return this._pipe!(request, (requestToNext) => this._http.send(requestToNext));
  }
}

function chainInterceptorFn(afterInterceptorChain: HTTPInterceptorFn, currentInterceptorFn: HTTPInterceptorFn) {
  return (prevRequest: HTTPRequest, nextHandlerFn: HTTPHandlerFn) =>
    currentInterceptorFn(prevRequest, (nextRequest) => afterInterceptorChain(nextRequest, nextHandlerFn));
}
