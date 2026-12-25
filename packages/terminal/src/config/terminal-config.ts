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

import type { ILocalTerminalConfig, ITerminalAppearanceConfig, IWindowTransparencyConfig } from './config';
import type { ITerminalConnectionConfig } from './connection-config';
import type { ITerminalInputConfig } from './input-config';
import type { IShellIntegrationConfig } from './shell-integration-config';
import type { ITerminalIdentityConfig } from './terminal-identity-config';
import { normalizeLocalTerminalConfig, normalizeTerminalAppearanceConfig, normalizeWindowTransparencyConfig } from './config';
import { normalizeTerminalConnectionConfig } from './connection-config';
import { normalizeTerminalInputConfig } from './input-config';
import { normalizeShellIntegrationConfig } from './shell-integration-config';
import { normalizeTerminalIdentityConfig } from './terminal-identity-config';

/** Persisted sub-keys of TERMINAL_PLUGIN_CONFIG_KEY. */
export interface ITerminalConfigFields {
  appearance: ITerminalAppearanceConfig;
  localTerminal: ILocalTerminalConfig;
  transparency: IWindowTransparencyConfig;
  shellIntegration: IShellIntegrationConfig;
  identity: ITerminalIdentityConfig;
  input: ITerminalInputConfig;
  connection: ITerminalConnectionConfig;
}

export type TerminalConfigField = keyof ITerminalConfigFields;

type FieldNormalizers = { [K in TerminalConfigField]: (value: never) => ITerminalConfigFields[K] };

const TERMINAL_CONFIG_NORMALIZERS: FieldNormalizers = {
  appearance: normalizeTerminalAppearanceConfig,
  localTerminal: (value: Partial<ILocalTerminalConfig> | null) => normalizeLocalTerminalConfig(value),
  transparency: normalizeWindowTransparencyConfig,
  shellIntegration: normalizeShellIntegrationConfig,
  identity: normalizeTerminalIdentityConfig,
  input: normalizeTerminalInputConfig,
  connection: normalizeTerminalConnectionConfig,
};

export function normalizeTerminalConfigField<K extends TerminalConfigField>(field: K, value: unknown): ITerminalConfigFields[K] {
  const normalize = TERMINAL_CONFIG_NORMALIZERS[field] as (value: unknown) => ITerminalConfigFields[K];
  return normalize(value && typeof value === 'object' ? value : null);
}

export const DEFAULT_TERMINAL_CONFIG: Readonly<ITerminalConfigFields> = {
  appearance: normalizeTerminalConfigField('appearance', null),
  localTerminal: normalizeTerminalConfigField('localTerminal', null),
  transparency: normalizeTerminalConfigField('transparency', null),
  shellIntegration: normalizeTerminalConfigField('shellIntegration', null),
  identity: normalizeTerminalConfigField('identity', null),
  input: normalizeTerminalConfigField('input', null),
  connection: normalizeTerminalConfigField('connection', null),
};
