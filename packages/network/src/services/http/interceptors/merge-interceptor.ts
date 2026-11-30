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

import type { HTTPHandlerFn } from '../interceptor';
import type { HTTPRequest } from '../request';
import { Observable } from 'rxjs';
import { HTTPEventType, HTTPResponse } from '../response';

const createDefaultFetchCheck = (time = 300) => {
  const noop = () => { };
  let cancel = noop;
  return (_currentConfig: HTTPRequest) => {
    return new Promise<boolean>((res) => {
      cancel();
      const t = setTimeout(() => {
        res(true);
      }, time);
      cancel = () => {
        clearTimeout(t);
        res(false);
      };
    });
  };
};

const createDistributeResult = <T, C>() => {
  return (result: C, list: T[]) => {
    return list.map((config) => ({ config, result }));
  };
};

export const MergeInterceptorFactory = <T, C>(config: {
  isMatch: (requestConfig: HTTPRequest) => boolean;

  /** The result is used as an index key. */
  getParamsFromRequest: (requestConfig: HTTPRequest) => T;

  mergeParamsToRequest: (list: T[], requestConfig: HTTPRequest) => HTTPRequest;

}, options: {
    /** By default, requests within 300ms are aggregated. */
    fetchCheck?: (currentConfig: HTTPRequest) => Promise<boolean>;
    /** By default each request gets the full result of the batch request. */
    distributeResult?: (result: C, list: T[]) => { config: T; result: C }[];
  } = {}) => {
  interface IHook { next: (v: HTTPResponse<C>) => void; config: T; error: (error: string) => void };
  const { isMatch, getParamsFromRequest, mergeParamsToRequest } = config;
  const { fetchCheck = createDefaultFetchCheck(300), distributeResult = createDistributeResult() } = options;
  const hookList: IHook[] = [];
  const getPlainList = (_list: IHook[]) => _list.map((item) => item.config);

  return (requestConfig: HTTPRequest, next: HTTPHandlerFn) => {
    if (!isMatch(requestConfig)) {
      return next(requestConfig);
    }
    return new Observable<HTTPResponse<C>>((observer) => {
      const params = getParamsFromRequest(requestConfig);
      hookList.push({
        next: (v) => observer.next(v),
        error: (error) => observer.error(error),
        config: params,
      });
      const list = getPlainList(hookList);
      fetchCheck(requestConfig).then((isFetch) => {
        if (isFetch) {
          const currentHookList: IHook[] = [];
          list.forEach((config) => {
            const index = hookList.findIndex((item) => item.config === config);
            if (index >= 0) {
              const [hook] = hookList.splice(index, 1);
              currentHookList.push(hook);
            }
          });

          next(mergeParamsToRequest(list, requestConfig)).subscribe({
            next: (e) => {
              if (e.type === HTTPEventType.Response) {
                const body = e.body as C;
                const configList = distributeResult(body, list);
                currentHookList.forEach((hookItem) => {
                  const res = configList.find((item) => item.config === hookItem.config);
                  if (res) {
                    const response = new HTTPResponse({
                      body: res.result,
                      headers: e.headers,
                      status: e.status,
                      statusText: e.statusText,
                    });
                    hookItem.next(response);
                  } else {
                    hookItem.error('batch error');
                  }
                });
              }
            },
            complete: () => observer.complete(),
            error: (e) => observer.error(e),
          });
        }
      });
    });
  };
};
