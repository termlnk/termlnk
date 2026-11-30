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

import type { RemoteSessionEvent } from '@termlnk/shared-terminal';
import type { ITerminalViewProps } from '@termlnk/terminal-ui';
import { ILogService, Quantity } from '@termlnk/core';
import { cn, useDependency, useObservable } from '@termlnk/design';
import { IRemoteSessionService, RemoteSessionStatus } from '@termlnk/shared-terminal';
import { hasMeasurableProgress, ITerminalInputService, ITerminalUIService, TerminalProgressOverlay, TerminalSearch, useGlobalTerminalAppearance, useReportTerminalProgress, useTerminalSearch, useXterm, useXtermGridProjection } from '@termlnk/terminal-ui';
import { useCallback, useEffect, useRef } from 'react';
import { EMPTY } from 'rxjs';
import { DriverChangeOverlay } from './DriverChangeOverlay';

/**
/**
 * Joiner-side terminal view — structural twin of `TerminalView` (SSH) and
 * `LocalTerminalView` (PTY). The owner PTY's cols/rows are authoritative and
 * never change locally.
 */
export function RemoteTerminalView(props: ITerminalViewProps): React.JSX.Element | null {
  const { sessionId, theme, allowTransparency } = props;
  const logService = useDependency(ILogService);
  const terminalUIService = useDependency(ITerminalUIService);
  const terminalInputService = useDependency(ITerminalInputService);
  const remoteService = useDependency(IRemoteSessionService, Quantity.OPTIONAL);
  const globalAppearance = useGlobalTerminalAppearance();
  const activeSessionId = useObservable(terminalUIService.activeSessionId$, null);
  const terminalScopeRef = useRef<HTMLDivElement>(null);
  const projectionContainerRef = useRef<HTMLDivElement>(null);
  const connectedRef = useRef(false);

  const stateObservable = remoteService?.status$(sessionId) ?? EMPTY;
  const connectionState = useObservable<RemoteSessionStatus>(stateObservable, RemoteSessionStatus.IDLE);
  // The onData closure is rebuilt only when sessionId changes.
  useEffect(() => {
    connectedRef.current = connectionState === RemoteSessionStatus.CONNECTED;
  }, [connectionState]);

  const {
    terminalRef,
    xtermRef,
    focus,
    findNext,
    findPrevious,
    clearSearchDecorations,
    searchResult,
    progressState,
  } = useXterm({
    enabled: globalAppearance.isReady,
    // cols/rows must match the owner's PTY exactly or clear-line / cursor escapes
    // (e.g. zsh's PROMPT_EOL_MARK) target the wrong cell; auto-fit would break that.
    autoFit: false,
    onData: useCallback((data: string) => {
      if (!remoteService || !connectedRef.current) {
        return;
      }
      remoteService.write(sessionId, data).catch((err) => {
        logService.warn('[RemoteTerminalView] write failed:', err);
      });
    }, [remoteService, sessionId, logService]),
    onResize: useCallback((_rows: number, _cols: number) => {
      // Joiners must not resize the owner's PTY.
    }, []),
    shouldFocusOnOpen: activeSessionId === sessionId,
    theme,
    fontFamily: globalAppearance.fontFamily,
    fontSize: globalAppearance.fontSize,
    letterSpacing: globalAppearance.letterSpacing,
    cursorStyle: globalAppearance.cursorStyle,
    cursorBlink: globalAppearance.cursorBlink,
    rendererEngine: globalAppearance.rendererEngine,
    allowTransparency,
    ctrlOrMetaOpenTerminalLink: globalAppearance.ctrlOrMetaOpenTerminalLink,
    terminalInputService,
  });

  useReportTerminalProgress(sessionId, progressState);

  // Must run after useXterm so the projected font size wins over the configured one.
  const { gridStyle, refit } = useXtermGridProjection({
    enabled: globalAppearance.isReady,
    xtermRef,
    containerRef: projectionContainerRef,
    fontFamily: globalAppearance.fontFamily,
    fontSize: globalAppearance.fontSize,
    letterSpacing: globalAppearance.letterSpacing,
  });

  // Hydrate the buffer from the inbound snapshot and follow owner-side resize.
  useEffect(() => {
    if (!remoteService || !globalAppearance.isReady) {
      return undefined;
    }
    const sub = remoteService.event$(sessionId).subscribe((event: RemoteSessionEvent) => {
      const term = xtermRef.current;
      if (!term) {
        return;
      }
      if (event.type === 'snapshot') {
        try {
          term.resize(event.cols, event.rows);
        } catch (err) {
          logService.warn('[RemoteTerminalView] xterm.resize failed:', err);
        }
        refit();
        term.reset();
        if (event.serialized) {
          term.write(event.serialized);
        }
        return;
      }
      if (event.type === 'resize') {
        try {
          term.resize(event.cols, event.rows);
        } catch (err) {
          logService.warn('[RemoteTerminalView] xterm.resize failed:', err);
        }
        refit();
      }
    });
    return () => sub.unsubscribe();
  }, [remoteService, sessionId, xtermRef, globalAppearance.isReady, logService, refit]);

  useEffect(() => {
    if (!remoteService || !globalAppearance.isReady) {
      return undefined;
    }
    const sub = remoteService.data$(sessionId).subscribe((bytes) => {
      const term = xtermRef.current;
      if (!term) {
        return;
      }
      term.write(bytes);
    });
    return () => sub.unsubscribe();
  }, [remoteService, sessionId, xtermRef, globalAppearance.isReady]);

  const { isSearchOpen, isSessionActive, handleSearch, closeSearch } = useTerminalSearch({
    sessionId,
    scopeRef: terminalScopeRef,
    terminalUIService,
    focus,
    findNext,
    findPrevious,
    clearSearchDecorations,
  });

  if (!remoteService) {
    return null;
  }

  return (
    <div ref={terminalScopeRef} className={cn('tm:relative tm:size-full')}>
      <div
        ref={projectionContainerRef}
        className={cn('tm:flex tm:size-full tm:items-center tm:justify-center tm:overflow-hidden tm:bg-black')}
        style={theme?.background ? { backgroundColor: theme.background } : undefined}
        onMouseDown={() => focus()}
      >
        <div
          ref={terminalRef}
          className={cn('tm-terminal-view tm:overflow-hidden', {
            'tm:size-full': !gridStyle,
          })}
          style={gridStyle}
        />
      </div>
      <TerminalSearch
        isOpen={isSearchOpen}
        isActive={isSessionActive}
        resultCount={searchResult.resultCount}
        theme={theme}
        onClose={closeSearch}
        onSearch={handleSearch}
        onClearSearch={clearSearchDecorations}
      />
      {hasMeasurableProgress(progressState.state) && (
        <TerminalProgressOverlay progress={progressState} />
      )}
      <DriverChangeOverlay sessionId={sessionId} />
    </div>
  );
}
