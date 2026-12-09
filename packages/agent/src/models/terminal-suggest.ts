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
 * - `nl2cmd`: user typed `# <query>` at the prompt.
 * - `errorFix`: a command exited non-zero.
 */
export type TerminalSuggestionKind = 'nl2cmd' | 'errorFix';

/** `cleared` is always emitted from a `finally` block so the renderer never gets stuck spinning. */
export type TerminalSuggestionPhase = 'pending' | 'cleared';

export interface ITerminalSuggestionPhaseEvent {
  sessionId: string;
  kind: TerminalSuggestionKind;
  phase: TerminalSuggestionPhase;
  /** Matches a `pending` event with its `cleared`, so superseded requests don't stop the indicator early. */
  requestId: string;
  at: number;
}

export const DEFAULT_NL_PREFIX_CHAR = '#';

export interface ITerminalSuggestion {
  id: string;
  sessionId: string;
  kind: TerminalSuggestionKind;
  /** Single-line, sanitized — no embedded newlines. */
  command: string;
  /** One-sentence summary of what the command does (<= 72 chars). */
  summary: string;
  dangerous: boolean;
  injected: boolean;
  createdAt: number;
}

export interface ITerminalSuggestConfig {
  enabled: boolean;
  /** Requires shell integration (zsh / fish only). */
  naturalLanguageEnabled: boolean;
  /** Works in any shell that emits OSC 633;D with a non-zero exit code. */
  errorAutoSuggest: boolean;
  /** Format: `<provider>/<modelId>`. Falls back to the active chat model when unset. */
  suggestModelId?: string;
}

export const DEFAULT_TERMINAL_SUGGEST_CONFIG: ITerminalSuggestConfig = {
  enabled: true,
  naturalLanguageEnabled: true,
  errorAutoSuggest: true,
};

export function normalizeTerminalSuggestConfig(value: Partial<ITerminalSuggestConfig> | null | undefined): ITerminalSuggestConfig {
  const defaults = DEFAULT_TERMINAL_SUGGEST_CONFIG;
  const config: ITerminalSuggestConfig = {
    enabled: typeof value?.enabled === 'boolean' ? value.enabled : defaults.enabled,
    naturalLanguageEnabled: typeof value?.naturalLanguageEnabled === 'boolean' ? value.naturalLanguageEnabled : defaults.naturalLanguageEnabled,
    errorAutoSuggest: typeof value?.errorAutoSuggest === 'boolean' ? value.errorAutoSuggest : defaults.errorAutoSuggest,
  };
  if (typeof value?.suggestModelId === 'string' && value.suggestModelId.length > 0) {
    config.suggestModelId = value.suggestModelId;
  }
  return config;
}
