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

export interface ITerminalConnectionConfig {
  /** Reconnect SSH sessions whose network link broke. */
  autoReconnect: boolean;
}

export const DEFAULT_TERMINAL_CONNECTION_CONFIG: ITerminalConnectionConfig = {
  autoReconnect: true,
};

export function normalizeTerminalConnectionConfig(value: Partial<ITerminalConnectionConfig> | null | undefined): ITerminalConnectionConfig {
  const defaults = DEFAULT_TERMINAL_CONNECTION_CONFIG;
  return {
    autoReconnect: typeof value?.autoReconnect === 'boolean' ? value.autoReconnect : defaults.autoReconnect,
  };
}
