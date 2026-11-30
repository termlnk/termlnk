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

import type { IFetchProvider } from '@termlnk/network';
import type { IProxy } from '@termlnk/terminal';
import type { IProxyFetchHandle } from '../mcp/proxy-fetch';
import { Disposable, ILogService, Inject } from '@termlnk/core';
import { ConfigRepository } from '@termlnk/database';
import { NETWORK_PLUGIN_CONFIG_KEY } from '@termlnk/network';
import { debounceTime, filter, from, switchMap } from 'rxjs';
import { fetch as undiciFetch } from 'undici';
import { createProxyFetch, proxyConfigEqual } from '../mcp/proxy-fetch';

/**
 * Routes node-side fetches through the user's HTTP / SOCKS5 proxy. Lives in agent-core so undici / socks
 * never leak into the browser-isomorphic @termlnk/network package.
 *
 * Fetches before the initial config load resolves go out direct; acceptable because the proxy is opt-in.
 */
export class NodeProxyFetchProvider extends Disposable implements IFetchProvider {
  private _cachedProxy: IProxy | null = null;
  private _cachedHandle: IProxyFetchHandle | null = null;

  // The cast is safe: undici tracks the WHATWG spec and only stream init types differ.
  readonly fetch: typeof fetch = (input, init) => {
    const handle = this._cachedHandle;
    if (handle) {
      return handle.fetch(input as URL, init);
    }
    return undiciFetch(input as URL, init as never) as unknown as Promise<Response>;
  };

  constructor(
    @Inject(ConfigRepository) private readonly _configRepository: ConfigRepository,
    @ILogService private readonly _logService: ILogService
  ) {
    super();

    void this._refreshFromConfig().catch((err) => {
      this._logService.warn('[NodeProxyFetchProvider] Initial proxy load failed:', err);
    });

    this.disposeWithMe(
      this._configRepository.changed$.pipe(
        filter((event) =>
          event.key === NETWORK_PLUGIN_CONFIG_KEY
          && (event.subKey === 'proxy' || event.subKey === undefined)
        ),
        debounceTime(200),
        switchMap(() => from(this._refreshFromConfig().catch((err) => {
          this._logService.warn('[NodeProxyFetchProvider] proxy reload failed:', err);
        })))
      ).subscribe()
    );
  }

  private async _refreshFromConfig(): Promise<void> {
    const proxy = await this._configRepository.getField<IProxy>(NETWORK_PLUGIN_CONFIG_KEY, 'proxy');
    if (!proxy?.enabled) {
      this._cachedProxy = null;
      this._closeCachedHandle();
      return;
    }
    if (this._cachedProxy && proxyConfigEqual(this._cachedProxy, proxy)) {
      return;
    }
    this._closeCachedHandle();
    this._cachedProxy = proxy;
    this._cachedHandle = createProxyFetch(proxy);
  }

  private _closeCachedHandle(): void {
    const handle = this._cachedHandle;
    this._cachedHandle = null;
    if (handle) {
      handle.close().catch((err) => {
        this._logService.warn('[NodeProxyFetchProvider] failed to close stale proxy dispatcher:', err);
      });
    }
  }

  override dispose(): void {
    super.dispose();
    this._cachedProxy = null;
    this._closeCachedHandle();
  }
}
