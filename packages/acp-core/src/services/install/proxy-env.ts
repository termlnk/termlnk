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
 * Proxy settings handed to installer child processes. Kept structural so this
 * package does not depend on the terminal host model it mirrors.
 */
export interface IInstallProxy {
  enabled: boolean;
  type: 'socks5' | 'http';
  host: string;
  port: number;
  username?: string;
  password?: string;
}

/**
 * Env vars that route npm / uv through the app's global proxy. Empty when the
 * proxy is off, so the login-shell proxy env (if any) still applies.
 *
 * npm has no SOCKS support; SOCKS5 is passed as ALL_PROXY, which uv honours.
 */
export function toProxyEnv(proxy: IInstallProxy | null | undefined): Record<string, string> {
  const host = proxy?.host?.trim();
  if (!proxy?.enabled || !host || !Number.isInteger(proxy.port) || proxy.port < 1 || proxy.port > 65535) {
    return {};
  }
  const auth = proxy.username
    ? `${encodeURIComponent(proxy.username)}${proxy.password ? `:${encodeURIComponent(proxy.password)}` : ''}@`
    : '';
  const hostPart = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;

  if (proxy.type === 'socks5') {
    const url = `socks5://${auth}${hostPart}:${proxy.port}`;
    return { ALL_PROXY: url, all_proxy: url };
  }
  const url = `http://${auth}${hostPart}:${proxy.port}`;
  return {
    HTTP_PROXY: url,
    HTTPS_PROXY: url,
    http_proxy: url,
    https_proxy: url,
    npm_config_proxy: url,
    npm_config_https_proxy: url,
  };
}
