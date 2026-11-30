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

import type { MockHTTPImplementation } from '../__testing__/http-testing-utils';
import type { HTTPInterceptorFn } from '../interceptor';
import { describe, expect, it } from 'vitest';
import { createHTTPTestBed } from '../__testing__/http-testing-utils';
import { HTTPHeaders } from '../headers';
import { HTTPService } from '../http.service';
import { IHTTPImplementation } from '../implementations/implementation';
import { __TEST_ONLY_RESET_REQUEST_UID_DO_NOT_USE_IN_PRODUCTION } from '../request';
import { HTTPResponse } from '../response';

describe('hTTPService interceptor priority', () => {
  it('runs lower priority values first regardless of registration order', async () => {
    __TEST_ONLY_RESET_REQUEST_UID_DO_NOT_USE_IN_PRODUCTION();
    const { injector } = createHTTPTestBed();
    const httpService = injector.get(HTTPService);
    const httpImplementation = injector.get(IHTTPImplementation) as MockHTTPImplementation;
    const calls: number[] = [];
    const record = (priority: number): HTTPInterceptorFn => (request, next) => {
      calls.push(priority);
      return next(request);
    };

    httpService.registerHTTPInterceptor({ priority: 20, interceptor: record(20) });
    httpService.registerHTTPInterceptor({ priority: -5, interceptor: record(-5) });
    httpService.registerHTTPInterceptor({ interceptor: record(0) });

    const pending = httpService.get('https://example.test');
    httpImplementation.getHandler(0).emitResponse(new HTTPResponse({
      headers: new HTTPHeaders(),
      status: 200,
      statusText: 'OK',
      body: {},
    }));
    await pending;

    expect(calls).toEqual([-5, 0, 20]);
    injector.dispose();
  });
});
