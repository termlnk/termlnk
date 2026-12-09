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

/** HTTP endpoints served by @termlnk/web-server and called by browser clients. */
export const TRPC_HTTP_PATH = '/trpc';
export const TRPC_WS_PATH = '/trpc-ws';

export const WEB_AUTH_PATH_PREFIX = '/__termlnk-web';
export const WEB_AUTH_LOGIN_PATH = `${WEB_AUTH_PATH_PREFIX}/login`;
export const WEB_AUTH_LOGOUT_PATH = `${WEB_AUTH_PATH_PREFIX}/logout`;
export const WEB_AUTH_STATUS_PATH = `${WEB_AUTH_PATH_PREFIX}/status`;

export const WEB_BOOT_UI_CONFIG_PATH = '/boot/ui-config';
