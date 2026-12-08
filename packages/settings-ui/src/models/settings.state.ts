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

/** Built-in tab ids only; other packages register their own ids via ISettingsTabRegistryService. */
export enum SettingsTab {
  APPEARANCE = 'appearance',
  INTERFACE = 'interface',
  TERMINAL = 'terminal',
  COLOR_SCHEME = 'color-scheme',
  NETWORK = 'network',
  MCP = 'mcp',
  SKILL = 'skill',
  SYNC = 'sync',
  SHORTCUTS = 'shortcuts',
  ABOUT = 'about',
}

export interface ISettingsState {
  open: boolean;
  /** String-typed because plugins/extensions can register tabs with arbitrary ids. */
  activeTab: string;
}
