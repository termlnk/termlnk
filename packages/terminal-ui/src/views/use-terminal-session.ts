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

import type { IXtermTheme } from '@termlnk/themes';
import type { IWindowsPty } from '@xterm/xterm';
import type { RefObject } from 'react';
import type { TerminalCommandTracker } from '../services/terminal-context-menu/terminal-command-tracker';
import type { IUseXtermResult } from './hooks';
import type { IUseTerminalSearchResult } from './terminal/use-terminal-search';
import { ILogService } from '@termlnk/core';
import { useDependency, useObservable } from '@termlnk/design';
import { useCallback, useEffect, useRef } from 'react';
import { ITerminalInputService } from '../services/terminal-input/terminal-input.service';
import { ITerminalPersistenceService } from '../services/terminal/terminal-persistence.service';
import { ITerminalUIService } from '../services/terminal/terminal-ui.service';
import { useGlobalTerminalAppearance, useXterm } from './hooks';
import { useTerminalSearch } from './terminal/use-terminal-search';
import { useErrorFixNotice } from './use-error-fix-notice';
import { useOscNotification } from './use-osc-notification';
import { useReportTerminalProgress } from './use-report-terminal-progress';
import { useSuggestionSpinner } from './use-suggestion-spinner';
import { useTerminalContextMenu } from './use-terminal-context-menu';
import { useXtVersionReply } from './use-xtversion-reply';

/** The backend a terminal view streams to; ISSHService and IPTYService both fit. */
export interface ITerminalSessionIO {
  write(sessionId: string, data: string): Promise<void>;
  resize(sessionId: string, rows: number, cols: number): Promise<void>;
}

export interface IUseTerminalSessionOptions {
  sessionId: string;
  io: ITerminalSessionIO;
  /** Input and resizes are dropped until the backend session is live. */
  connectedRef: RefObject<boolean>;
  theme?: IXtermTheme;
  allowTransparency?: boolean;
  fontFamily?: string;
  fontSize?: number;
  windowsPty?: IWindowsPty;
  onTitleChange?: (title: string) => void;
  /** Working directory saved alongside the buffer so a restored session reopens there. */
  getCwd?: () => string | undefined;
  /** Re-establishes the backend session; omit when that is not possible. */
  reconnect?: () => void;
  onUserInput?: () => void;
  /** Receives what the user typed while the backend is gone; it is never sent later. */
  onDisconnectedInput?: (data: string) => void;
}

export interface IUseTerminalSessionResult extends IUseXtermResult {
  isReady: boolean;
  scopeRef: RefObject<HTMLDivElement | null>;
  search: IUseTerminalSearchResult;
  commandTrackerRef: RefObject<TerminalCommandTracker | null>;
  /** Sends input to the backend regardless of connection gating, e.g. dropped file paths. */
  writeInput: (data: string) => void;
}

/** xterm wiring shared by every terminal view: appearance, I/O, persistence, search and AI hooks. */
export function useTerminalSession(options: IUseTerminalSessionOptions): IUseTerminalSessionResult {
  const { sessionId, io, connectedRef, getCwd } = options;
  const logService = useDependency(ILogService);
  const terminalUIService = useDependency(ITerminalUIService);
  const persistenceService = useDependency(ITerminalPersistenceService);
  const terminalInputService = useDependency(ITerminalInputService);
  const appearance = useGlobalTerminalAppearance();
  const activeSessionId = useObservable(terminalUIService.activeSessionId$, null);
  const scopeRef = useRef<HTMLDivElement>(null);
  const getCwdRef = useRef(getCwd);
  getCwdRef.current = getCwd;
  const inputHandlersRef = useRef(options);
  inputHandlersRef.current = options;

  // onData is built before useSuggestionSpinner runs (it needs xtermRef), so reach it via ref.
  const notifyUserInputRef = useRef<() => void>(() => {});

  const writeInput = useCallback((data: string) => {
    io.write(sessionId, data).catch((err) => logService.error('[TerminalSession]', 'Write failed:', err));
  }, [io, sessionId, logService]);

  const xterm = useXterm({
    enabled: appearance.isReady,
    onData: useCallback((data: string, isUserInput: boolean) => {
      if (connectedRef.current) {
        if (isUserInput) {
          notifyUserInputRef.current();
          inputHandlersRef.current.onUserInput?.();
        }
        writeInput(data);
      } else if (isUserInput) {
        inputHandlersRef.current.onDisconnectedInput?.(data);
      }
    }, [connectedRef, writeInput]),
    onResize: useCallback((rows: number, cols: number) => {
      if (connectedRef.current) {
        io.resize(sessionId, rows, cols).catch((err) => logService.error('[TerminalSession]', 'Resize failed:', err));
      }
    }, [connectedRef, io, sessionId, logService]),
    onTitleChange: options.onTitleChange,
    shouldFocusOnOpen: activeSessionId === sessionId,
    theme: options.theme,
    fontFamily: options.fontFamily || appearance.fontFamily,
    fontSize: options.fontSize || appearance.fontSize,
    letterSpacing: appearance.letterSpacing,
    cursorStyle: appearance.cursorStyle,
    cursorBlink: appearance.cursorBlink,
    rendererEngine: appearance.rendererEngine,
    allowTransparency: options.allowTransparency,
    ctrlOrMetaOpenTerminalLink: appearance.ctrlOrMetaOpenTerminalLink,
    windowsPty: options.windowsPty,
    terminalInputService,
  });
  const { xtermRef, serialize, focus, findNext, findPrevious, clearSearchDecorations, progressState } = xterm;

  useOscNotification({ sessionId, xtermRef, enabled: appearance.isReady });
  useXtVersionReply({ xtermRef, enabled: appearance.isReady, writeInput });

  const { notifyUserInput } = useSuggestionSpinner({ sessionId, xtermRef });
  useEffect(() => {
    notifyUserInputRef.current = notifyUserInput;
  }, [notifyUserInput]);
  useErrorFixNotice({ sessionId, xtermRef });
  useReportTerminalProgress(sessionId, progressState);
  const commandTrackerRef = useTerminalContextMenu({
    sessionId,
    enabled: appearance.isReady,
    terminalRef: xterm.terminalRef,
    xtermRef,
    hoveredLinkRef: xterm.hoveredLinkRef,
    reconnect: options.reconnect,
  });

  useEffect(() => {
    if (!appearance.isReady) {
      return;
    }

    const disposable = persistenceService.registerSerializer(sessionId, () => {
      const result = serialize();
      return result && { ...result, cwd: getCwdRef.current?.() || undefined };
    });
    return () => disposable.dispose();
  }, [appearance.isReady, sessionId, persistenceService, serialize]);

  const search = useTerminalSearch({
    sessionId,
    scopeRef,
    terminalUIService,
    focus,
    findNext,
    findPrevious,
    clearSearchDecorations,
  });

  return { ...xterm, isReady: appearance.isReady, scopeRef, search, commandTrackerRef, writeInput };
}
