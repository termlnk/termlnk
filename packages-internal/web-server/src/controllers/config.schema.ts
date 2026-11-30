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

import type { DependencyOverride } from '@termlnk/core';

export const WEB_SERVER_PLUGIN_CONFIG_KEY = 'web-server.config';

export const TRPC_HTTP_PATH_PREFIX = '/trpc';

export const TRPC_WS_PATH = '/trpc-ws';

export const TERMLNK_WEB_AUTH_PATH_PREFIX = '/__termlnk-web';

export interface IWebServerConfig {
  port?: number;

  /** Use `0.0.0.0` only for direct (non reverse-proxied) deployment. */
  host?: string;

  /** SPA build output containing index.html; when unset, non-API paths 404. */
  staticRoot?: string;

  /** Must be set together with tlsKey; omit both to serve plain HTTP. */
  tlsCert?: string;

  tlsKey?: string;

  /**
   * Resolution order: `masterPassword` (tests only), then the file at
   * `<masterPasswordEnv>_FILE`, then the `masterPasswordEnv` env var.
   */
  masterPassword?: string;
  masterPasswordEnv?: string;

  sessionIdleTimeoutMs?: number;

  /** Bypasses browser login; never enable in a deployment holding real credentials. */
  demo?: boolean;

  override?: DependencyOverride;
}

export const DEFAULT_MASTER_PASSWORD_ENV = 'TERMLNK_MASTER_PASSWORD';

export const DEFAULT_SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;

export const defaultPluginConfig: IWebServerConfig = {
  port: 3000,
  host: '127.0.0.1',
  masterPasswordEnv: DEFAULT_MASTER_PASSWORD_ENV,
  sessionIdleTimeoutMs: DEFAULT_SESSION_IDLE_TIMEOUT_MS,
};
