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

import type { Nullable } from '@termlnk/core';
import type { IProxy } from '@termlnk/terminal';
import type { AuthenticationResponseDetails, AuthInfo, Event, ProxyConfig, Session, WebContents } from 'electron';
import { ILogService, Inject, RxDisposable, toDisposable } from '@termlnk/core';
import { ConfigRepository } from '@termlnk/database';
import { BROWSER_PARTITION } from '@termlnk/electron';
import { NETWORK_PLUGIN_CONFIG_KEY } from '@termlnk/network';
import { app, session } from 'electron';
import { concatMap, debounceTime, filter, from, startWith, takeUntil } from 'rxjs';

export function toBrowserProxyConfig(proxy: Nullable<IProxy>): ProxyConfig {
  const host = proxy?.host?.trim();
  if (!proxy?.enabled || !host || !Number.isInteger(proxy.port) || proxy.port < 1 || proxy.port > 65535) {
    return { mode: 'system' };
  }
  const scheme = proxy.type === 'socks5' ? 'socks5' : 'http';
  const hostPart = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
  return { mode: 'fixed_servers', proxyRules: `${scheme}://${hostPart}:${proxy.port}` };
}

/** Chromium has no SOCKS5 auth, so credentials only apply to HTTP proxies. */
export class BrowserProxyController extends RxDisposable {
  private _proxy: IProxy | null = null;
  /** Chromium re-challenges rejected credentials; a repeat key stops the loop. */
  private readonly _answered = new Set<string>();

  constructor(
    @Inject(ConfigRepository) private readonly _configRepository: ConfigRepository,
    @ILogService private readonly _logService: ILogService
  ) {
    super();

    app.on('login', this._onLogin);
    this.disposeWithMe(toDisposable(() => app.off('login', this._onLogin)));

    this._configRepository.changed$.pipe(
      filter((event) =>
        event.key === NETWORK_PLUGIN_CONFIG_KEY
        && (event.subKey === 'proxy' || event.subKey === undefined)
      ),
      // The settings form persists on every keystroke.
      debounceTime(300),
      startWith(null),
      concatMap(() => from(this._apply())),
      takeUntil(this.dispose$)
    ).subscribe();
  }

  override dispose(): void {
    super.dispose();
    this._answered.clear();
    this._proxy = null;
  }

  private async _apply(): Promise<void> {
    try {
      const proxy = await this._configRepository.getField<IProxy>(NETWORK_PLUGIN_CONFIG_KEY, 'proxy');
      await app.whenReady();
      const config = toBrowserProxyConfig(proxy);
      const browserSession = this._browserSession();
      await browserSession.setProxy(config);
      // Pooled sockets keep the previous route otherwise.
      await browserSession.closeAllConnections();

      this._proxy = config.mode === 'fixed_servers' ? proxy : null;
      this._answered.clear();

      if (this._proxy?.type === 'socks5' && this._proxy.username) {
        this._logService.warn('[BrowserProxy] SOCKS5 authentication is not supported by Chromium; credentials are ignored');
      }
      this._logService.debug(`[BrowserProxy] applied ${config.proxyRules ?? config.mode}`);
    } catch (err) {
      this._logService.error('[BrowserProxy] failed to apply proxy', err);
    }
  }

  private _browserSession(): Session {
    return session.fromPartition(BROWSER_PARTITION);
  }

  private readonly _onLogin = (
    event: Event,
    webContents: WebContents | null,
    details: AuthenticationResponseDetails,
    authInfo: AuthInfo,
    callback: (username?: string, password?: string) => void
  ): void => {
    const proxy = this._proxy;
    if (
      !authInfo.isProxy
      || !webContents
      || webContents.session !== this._browserSession()
      || !proxy?.username
      || proxy.type !== 'http'
    ) {
      return;
    }
    const key = `${webContents.id}|${details.url}`;
    if (this._answered.has(key)) {
      this._logService.warn('[BrowserProxy] proxy rejected the stored credentials');
      return;
    }
    this._answered.add(key);
    event.preventDefault();
    callback(proxy.username, proxy.password ?? '');
  };
}
