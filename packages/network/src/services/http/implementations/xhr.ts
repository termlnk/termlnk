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

import type { Observer } from 'rxjs';
import type { HTTPRequest } from '../request';
import type { IHTTPImplementation } from './implementation';
import { ILogService } from '@termlnk/core';
import { Observable } from 'rxjs';
import { HTTPHeaders } from '../headers';
import { HTTPStatusCode } from '../http';
import { HTTPResponse, HTTPResponseError } from '../response';
import { parseFetchParamsFromRequest } from './util';

export class XHRHTTPImplementation implements IHTTPImplementation {
  constructor(
    @ILogService private readonly _logService: ILogService
  ) { }

  send(request: HTTPRequest): Observable<HTTPResponse<unknown>> {
    return new Observable((observer: Observer<HTTPResponse<unknown>>) => {
      const xhr = new XMLHttpRequest();
      const urlWithParams = request.getUrlWithParams();
      const fetchParams = parseFetchParamsFromRequest(request);

      const { responseType } = request;

      xhr.open(request.method, urlWithParams);
      if (request.withCredentials) {
        xhr.withCredentials = true;
      }

      if (fetchParams.headers) {
        Object.entries(fetchParams.headers).forEach(([key, value]) => xhr.setRequestHeader(key, value));
      }

      const readResponseHeaders = () => ({
        headers: new HTTPHeaders(xhr.getAllResponseHeaders()),
        status: xhr.status,
        statusText: xhr.statusText || 'OK',
      });

      const onLoadHandler = () => {
        const { headers, statusText, status } = readResponseHeaders();

        let body: any = null;
        let error: any = null;
        if (status !== HTTPStatusCode.NoContent) {
          body = typeof xhr.response === 'undefined' ? xhr.responseText : xhr.response;
        }

        let success = status >= HTTPStatusCode.Ok && status < HTTPStatusCode.MultipleChoices;

        if (responseType === 'json' && typeof body === 'string') {
          const originalBody = body;
          try {
            body = body ? JSON.parse(body) : null;
          } catch (e) {
            success = false;
            body = originalBody;
            error = e;
          }
        }

        if (responseType === 'blob' && !(body instanceof Blob)) {
          success = false;
          error = new Error('Response is not a Blob object');
        }

        if (success) {
          observer.next(
            new HTTPResponse({
              body,
              headers,
              status,
              statusText,
            })
          );
        } else {
          const e = new HTTPResponseError({
            request,
            error,
            headers,
            status,
            statusText,
          });

          this._logService.error('[XHRHTTPImplementation]: network error', e);

          observer.error(e);
        }
      };

      const onErrorHandler = (error: ProgressEvent) => {
        const e = new HTTPResponseError({
          request,
          error,
          status: xhr.status || 0,
          statusText: xhr.statusText || 'Unknown Error',
          headers: readResponseHeaders().headers,
        });

        this._logService.error('[XHRHTTPImplementation]: network error', e);

        observer.error(e);
      };

      xhr.responseType = responseType || '';

      xhr.addEventListener('load', onLoadHandler);
      xhr.addEventListener('error', onErrorHandler);
      xhr.addEventListener('abort', onErrorHandler);
      xhr.addEventListener('timeout', onErrorHandler);

      const body = request.getBody();
      xhr.send(body);

      this._logService.debug('[XHRHTTPImplementation]', `sending request to url ${urlWithParams} with params ${fetchParams}`);

      return () => {
        if (xhr.readyState !== xhr.DONE) {
          xhr.abort();
        }

        xhr.removeEventListener('load', onLoadHandler);
        xhr.removeEventListener('error', onErrorHandler);
        xhr.removeEventListener('abort', onErrorHandler);
        xhr.removeEventListener('timeout', onErrorHandler);
      };
    });
  }
}
