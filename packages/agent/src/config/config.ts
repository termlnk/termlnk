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

import type { IMcpConfig, IMcpSettingsConfig } from '../models/mcp';

export const DEFAULT_MCP_SETTINGS_CONFIG: IMcpSettingsConfig = {
  enabled: false,
  transport: 'http',
  port: 23580,
  host: '127.0.0.1',
};

export const DEFAULT_MCP_CONFIG: IMcpConfig = {
  ...DEFAULT_MCP_SETTINGS_CONFIG,
  serverName: 'termlnk-terminal',
  serverVersion: '0.1.0',
};

export function normalizeMcpSettingsConfig(value: Partial<IMcpSettingsConfig> | null | undefined): IMcpSettingsConfig {
  const defaults = DEFAULT_MCP_SETTINGS_CONFIG;
  const port = Number(value?.port);
  return {
    enabled: typeof value?.enabled === 'boolean' ? value.enabled : defaults.enabled,
    transport: value?.transport === 'stdio' ? 'stdio' : defaults.transport,
    port: value?.port === undefined || !Number.isFinite(port) ? defaults.port : Math.max(0, Math.min(65535, Math.round(port))),
    host: typeof value?.host === 'string' ? value.host : defaults.host,
  };
}
