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

import { createIdentifier } from '@termlnk/core';

/**
 * Node-only deployments override this binding via `NetworkPlugin`'s `override` config to route
 * traffic through proxies, so @termlnk/network never imports node-only modules.
 * Implementations must keep standard `fetch` semantics (upstream status, AbortSignal).
 */
export interface IFetchProvider {
  fetch: typeof fetch;
}

export const IFetchProvider = createIdentifier<IFetchProvider>('network.fetch-provider');

export class DefaultFetchProvider implements IFetchProvider {
  readonly fetch: typeof fetch = (input, init) => globalThis.fetch(input as RequestInfo, init);
}
