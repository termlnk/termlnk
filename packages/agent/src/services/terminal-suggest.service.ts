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

import type { Observable } from 'rxjs';
import type { ITerminalSuggestConfig, ITerminalSuggestion, ITerminalSuggestionPhaseEvent } from '../models/terminal-suggest';
import { createIdentifier } from '@termlnk/core';

/** Injected commands get a `Ctrl+U` prefix and never a trailing `\r`, so the user must confirm. */
export interface ITerminalSuggestService {
  readonly suggestion$: Observable<ITerminalSuggestion>;

  /** `cleared` is always emitted, including on abort, timeout, and session close. */
  readonly phase$: Observable<ITerminalSuggestionPhaseEvent>;

  /** Never throws. */
  getConfig(): ITerminalSuggestConfig;

  /** Aborts the underlying LLM stream and emits `phase: cleared`; no-op when nothing is in flight. */
  cancelInflight(sessionId: string): void;

  /**
   * Writes Ctrl+U + command; `\n` is appended only for non-dangerous commands so dangerous ones still need Enter.
   * Returns false when the session has no current suggestion.
   */
  applyLastErrorFix(sessionId: string): boolean;
}

export const ITerminalSuggestService = createIdentifier<ITerminalSuggestService>(
  'agent.terminal-suggest-service'
);
