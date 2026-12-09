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

import type { TerminalSessionStatus } from '../../services/terminal/terminal-ui.service';
import type { ITerminalViewProps } from '../../services/terminal/terminal-view-registry.service';
import { ILogService, isWindows } from '@termlnk/core';
import { useDependency } from '@termlnk/design';
import { IPTYService, PTYSessionStatus } from '@termlnk/terminal';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ILastCwdService } from '../../services/local-terminal/last-cwd.service';
import { ITerminalPersistenceService } from '../../services/terminal/terminal-persistence.service';
import { ITerminalUIService } from '../../services/terminal/terminal-ui.service';
import { TerminalSessionOverlays } from '../terminal/TerminalSessionOverlays';
import { useTerminalDrop } from '../terminal/use-terminal-drop';
import { useTerminalSession } from '../use-terminal-session';

export function LocalTerminalView(props: ITerminalViewProps) {
  const { sessionId, theme, allowTransparency } = props;
  const logService = useDependency(ILogService);
  const ptyService = useDependency(IPTYService);
  const terminalUIService = useDependency(ITerminalUIService);
  const persistenceService = useDependency(ITerminalPersistenceService);
  const lastCwdService = useDependency(ILastCwdService);
  const connectedRef = useRef(false);
  const cwdRef = useRef<string>('');
  const [shellPath, setShellPath] = useState<string | null>(null);

  const session = useTerminalSession({
    sessionId,
    io: ptyService,
    connectedRef,
    theme,
    allowTransparency,
    onTitleChange: useCallback((title: string) => {
      terminalUIService.updateSessionTitle(sessionId, title);
    }, [terminalUIService, sessionId]),
    // Local PTY uses ConPTY on Windows; tell xterm.js so it applies cursor/clear workarounds.
    windowsPty: isWindows ? { backend: 'conpty' } : undefined,
    getCwd: () => cwdRef.current,
  });
  const { isReady, terminalRef, xtermRef, write, fit, getSize, writeInput } = session;

  const { isDragOver, dropHandlers } = useTerminalDrop({
    enabled: connectedRef.current,
    shellPath,
    onWriteInput: writeInput,
  });

  useEffect(() => {
    if (!isReady) {
      return;
    }

    const term = xtermRef.current;
    if (!term) {
      return;
    }

    const disposable = term.parser.registerOscHandler(633, (data: string) => {
      if (data.startsWith('P;Cwd=')) {
        const cwd = data.slice(6);
        cwdRef.current = cwd;
        lastCwdService.setLastCwd(cwd);
      }
      return false;
    });

    return () => disposable.dispose();
  }, [isReady, xtermRef, lastCwdService]);

  useEffect(() => {
    if (!isReady) {
      return;
    }

    let dataSub: { unsubscribe(): void } | null = null;
    let statusSub: { unsubscribe(): void } | null = null;
    let closeTabTimeout: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const restoreData = persistenceService.getRestoreData(sessionId);
    if (restoreData) {
      write(restoreData.serializedBuffer);
      write('\r\n\x1B[2m--- Session restored ---\x1B[0m\r\n\r\n');
      persistenceService.consumeRestoreData(sessionId);
    }

    const init = async () => {
      try {
        fit();

        if (disposed) {
          return;
        }

        connectedRef.current = true;
        terminalUIService.updateSessionStatus(sessionId, 'ready');

        // Initial fit() fires before onResize listener is registered — sync dimensions explicitly
        const { cols, rows } = getSize();
        ptyService.resize(sessionId, rows, cols);

        ptyService.getShellPath(sessionId).then((sp) => {
          if (!disposed) {
            setShellPath(sp);
          }
        }).catch(() => {});

        dataSub = ptyService.data$(sessionId).subscribe({
          next: (chunk) => write(chunk.data, chunk.acknowledge),
          error: (err) => {
            logService.error('[LocalTerminal]', 'Data error:', err);
            terminalUIService.updateSessionStatus(sessionId, 'error');
          },
        });

        statusSub = ptyService.status$(sessionId).subscribe((status) => {
          terminalUIService.updateSessionStatus(sessionId, status as TerminalSessionStatus);
          if (status === PTYSessionStatus.ERROR) {
            write('\r\n\x1B[31mLocal PTY backend entered error state.\x1B[0m\r\n');
          }
          if (status === PTYSessionStatus.CLOSED || status === PTYSessionStatus.ERROR) {
            connectedRef.current = false;
          }
          if (status === PTYSessionStatus.CLOSED) {
            if (closeTabTimeout) {
              clearTimeout(closeTabTimeout);
            }
            closeTabTimeout = setTimeout(() => {
              if (!disposed) {
                terminalUIService.removeSession(sessionId);
              }
            }, 200);
          }
        });
      } catch (err) {
        if (disposed) {
          return;
        }
        logService.error('[LocalTerminal]', 'Failed to create session:', err);
        terminalUIService.updateSessionStatus(sessionId, 'error');
        const message = err instanceof Error ? err.message : String(err);
        write(`\r\n\x1B[31mFailed to open local terminal: ${message}\x1B[0m\r\n`);
      }
    };

    init();

    return () => {
      disposed = true;
      const wasConnected = connectedRef.current;
      connectedRef.current = false;
      if (closeTabTimeout) {
        clearTimeout(closeTabTimeout);
      }
      dataSub?.unsubscribe();
      statusSub?.unsubscribe();
      if (wasConnected) {
        ptyService.closeSession(sessionId).catch((err) => logService.error('[LocalTerminal]', 'Failed to close session:', err));
      }
    };
  }, [isReady, sessionId, ptyService, write, fit, getSize, terminalUIService, persistenceService, logService]);

  return (
    <div ref={session.scopeRef} className="tm:relative tm:size-full" {...dropHandlers}>
      <div
        ref={terminalRef}
        className="tm-terminal-view tm:size-full tm:overflow-hidden tm:bg-black"
      />
      <TerminalSessionOverlays session={session} isDragOver={isDragOver} theme={theme} />
    </div>
  );
}
