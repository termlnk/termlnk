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

import type { IConfigService } from '@termlnk/core';
import type { ITerminalConfigService } from '@termlnk/terminal';
import type { IRPCServerConfig } from '../controllers/config.schema';
import { resolveTerminalIdentityEnv } from '@termlnk/terminal';
import { RPC_SERVER_PLUGIN_CONFIG_KEY } from '../controllers/config.schema';

export async function resolveSessionIdentityEnv(
  terminalConfigService: ITerminalConfigService,
  configService: IConfigService
): Promise<Record<string, string>> {
  const appVersion = configService.getConfig<IRPCServerConfig>(RPC_SERVER_PLUGIN_CONFIG_KEY)?.appVersion;
  if (!appVersion) {
    throw new Error(`${RPC_SERVER_PLUGIN_CONFIG_KEY} has no appVersion; the host must pass it to RPCServerPlugin`);
  }
  const { identity } = await terminalConfigService.get('identity');
  return resolveTerminalIdentityEnv(identity, appVersion);
}
