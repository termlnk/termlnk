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

import type { Terminal } from '@xterm/xterm';
import type { RefObject } from 'react';
import { useDependency } from '@termlnk/design';
import { IAIAgentMessagingService } from '@termlnk/rpc-client';
import { useCallback, useEffect, useRef } from 'react';

/**
 * Braille frames are one cell wide in every common monospace font, so the
 * DECSC/DECRC trick stays accurate even where `✦`/`✶` render double-width.
 */
const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'] as const;

const FRAME_INTERVAL_MS = 80;

/**
 * DECSC, dim grey, blank gap + glyph, reset SGR, DECRC. Restoring the cursor
 * keeps the shell's (ZLE / readline / fish) idea of cursor position in sync.
 */
function buildFrameSequence(frame: string): string {
  return `\x1B7\x1B[38;5;244m ${frame}\x1B[0m\x1B8`;
}

/** Blanks the spinner cells for when no shell repaint follows (e.g. the LLM produced no command). */
const CLEAR_SEQUENCE = '\x1B7  \x1B8';

export interface IUseSuggestionSpinnerOptions {
  sessionId: string;
  xtermRef: RefObject<Terminal | null>;
}

export interface IUseSuggestionSpinnerResult {
  /**
   * Call from the terminal view's `onData` handler; aborts the in-flight LLM
   * request while a spinner is active. Does not swallow the input.
   */
  notifyUserInput: () => void;
}

export function useSuggestionSpinner(options: IUseSuggestionSpinnerOptions): IUseSuggestionSpinnerResult {
  const { sessionId, xtermRef } = options;
  const aiAgentService = useDependency(IAIAgentMessagingService);

  // Active request ids, tracked so superseded requests don't race-stop the indicator.
  const activeRef = useRef<Set<string>>(new Set());
  const intervalIdRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopSpinner = useCallback((emitClear: boolean) => {
    if (intervalIdRef.current !== null) {
      clearInterval(intervalIdRef.current);
      intervalIdRef.current = null;
    }
    if (emitClear) {
      try {
        xtermRef.current?.write(CLEAR_SEQUENCE);
      } catch {
        // Terminal may already be disposed; ignore.
      }
    }
  }, [xtermRef]);

  const startSpinner = useCallback(() => {
    if (intervalIdRef.current !== null) {
      return;
    }
    let frameIdx = 0;
    intervalIdRef.current = setInterval(() => {
      const term = xtermRef.current;
      if (!term) {
        return;
      }
      const frame = SPINNER_FRAMES[frameIdx % SPINNER_FRAMES.length];
      frameIdx += 1;
      try {
        term.write(buildFrameSequence(frame));
      } catch {
        // Terminal may have been disposed mid-tick.
      }
    }, FRAME_INTERVAL_MS);
  }, [xtermRef]);

  useEffect(() => {
    const active = activeRef.current;
    const sub = aiAgentService.terminalSuggestionPhase$.subscribe((event) => {
      if (event.sessionId !== sessionId) {
        return;
      }
      const wasEmpty = active.size === 0;
      if (event.phase === 'pending') {
        active.add(event.requestId);
      } else {
        active.delete(event.requestId);
      }
      const isEmpty = active.size === 0;
      if (wasEmpty && !isEmpty) {
        startSpinner();
      } else if (!wasEmpty && isEmpty) {
        stopSpinner(true);
      }
    });
    return () => {
      sub.unsubscribe();
      // xterm may already be disposed, so skip the clear sequence.
      stopSpinner(false);
      active.clear();
    };
  }, [aiAgentService, sessionId, startSpinner, stopSpinner]);

  const notifyUserInput = useCallback(() => {
    if (activeRef.current.size === 0) {
      return;
    }
    // The main-process handler emits `cleared` for each requestId; the event
    // stream stays the single source of truth for `activeRef`.
    aiAgentService.cancelTerminalSuggestion(sessionId).catch(() => {
      // Best-effort cancel; UI continues to spin until cleared event arrives.
    });
  }, [aiAgentService, sessionId]);

  return { notifyUserInput };
}
