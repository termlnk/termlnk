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

import type { ILocalTerminalConfig, ITerminalAppearanceConfig, IWindowTransparencyConfig } from '../config/config';
import type { IShellIntegrationConfig } from '../config/shell-integration-config';
import type { ITerminalIdentityConfig } from '../config/terminal-identity-config';

export const TERMINAL_PLUGIN_CONFIG_KEY = 'terminal.config';

export interface ITerminalConfig {
  appearance?: ITerminalAppearanceConfig;
  localTerminal?: ILocalTerminalConfig;
  transparency?: IWindowTransparencyConfig;
  shellIntegration?: IShellIntegrationConfig;
  identity?: ITerminalIdentityConfig;
}

export const defaultPluginConfig: ITerminalConfig = {};
