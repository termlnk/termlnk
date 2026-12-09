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

import type { ICompactConfig } from '../models/compact';
import type { IMcpSettingsConfig } from '../models/mcp';
import type { ITerminalSuggestConfig } from '../models/terminal-suggest';
import { normalizeCompactConfig } from '../models/compact';
import { normalizeTerminalSuggestConfig } from '../models/terminal-suggest';
import { normalizeMcpSettingsConfig } from './config';

/** User settings persisted as sub-keys of AGENT_PLUGIN_CONFIG_KEY. */
export interface IAgentSettingsFields {
  compact: ICompactConfig;
  terminalSuggest: ITerminalSuggestConfig;
  mcp: IMcpSettingsConfig;
}

export type AgentSettingsField = keyof IAgentSettingsFields;

type FieldNormalizers = { [K in AgentSettingsField]: (value: never) => IAgentSettingsFields[K] };

const AGENT_SETTINGS_NORMALIZERS: FieldNormalizers = {
  compact: normalizeCompactConfig,
  terminalSuggest: normalizeTerminalSuggestConfig,
  mcp: normalizeMcpSettingsConfig,
};

export function normalizeAgentSettingsField<K extends AgentSettingsField>(field: K, value: unknown): IAgentSettingsFields[K] {
  const normalize = AGENT_SETTINGS_NORMALIZERS[field] as (value: unknown) => IAgentSettingsFields[K];
  return normalize(value && typeof value === 'object' ? value : null);
}

export const DEFAULT_AGENT_SETTINGS: Readonly<IAgentSettingsFields> = {
  compact: normalizeAgentSettingsField('compact', null),
  terminalSuggest: normalizeAgentSettingsField('terminalSuggest', null),
  mcp: normalizeAgentSettingsField('mcp', null),
};
