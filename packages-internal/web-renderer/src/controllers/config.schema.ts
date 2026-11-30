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

export const WEB_RENDERER_PLUGIN_CONFIG_KEY = 'web-renderer.config';

/** Mirrors @termlnk/web-server's TRPC_HTTP_PATH_PREFIX. */
export const TRPC_HTTP_PATH = '/trpc';

/** Mirrors @termlnk/web-server's TRPC_WS_PATH. */
export const TRPC_WS_PATH = '/trpc-ws';

export interface IWebUpdaterConfig {
  /** `<owner>/<repo>` slug. */
  repo?: string;
  /** Override for GitHub Enterprise. */
  githubApiBase?: string;
  initialDelayMs?: number;
  checkIntervalMs?: number;
  /** Falls back to Vite-injected `__APP_VERSION__`, then `'0.0.0'`. */
  currentVersion?: string;
}

export interface IWebRendererConfig {
  /** Empty means same-origin; set only when the SPA and API are on different origins. */
  origin?: string;

  updater?: IWebUpdaterConfig;

  override?: DependencyOverride;
}

export const defaultPluginConfig: IWebRendererConfig = {
  origin: '',
};
