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

/**
 * The slice of `fetch` the cloud transports (auth, sync, collab invites) depend on. Lives in
 * core so contract-package config schemas can accept the proxy-aware fetch from the app layer;
 * `globalThis.fetch` ignores the user's SOCKS5 / HTTP proxy.
 *
 * Narrower than DOM `fetch` on purpose: testable with a plain object literal and free of
 * lib.dom / undici typings.
 */
export type CloudFetchFn = (url: string, init: {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}) => Promise<{ ok: boolean; status: number; statusText: string; json: () => Promise<unknown>; text: () => Promise<string> }>;
