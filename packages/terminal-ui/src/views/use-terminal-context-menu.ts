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

import type { ITerminalInputConfig } from '@termlnk/terminal';
import type { Terminal } from '@xterm/xterm';
import type { RefObject } from 'react';
import type { ITerminalMenuHandle, TerminalMenuTarget } from '../models/terminal-menu-context.model';
import { ILogService, isMacintosh } from '@termlnk/core';
import { useDependency } from '@termlnk/design';
import { DEFAULT_TERMINAL_CONFIG, ITerminalConfigService } from '@termlnk/terminal';
import { useEffect, useRef } from 'react';
import { TerminalCommandTracker } from '../services/terminal-context-menu/terminal-command-tracker';
import { ITerminalContextMenuService } from '../services/terminal-context-menu/terminal-context-menu.service';
import { ITerminalPathResolverService } from '../services/terminal-context-menu/terminal-path-resolver.service';
import { ITerminalUIService } from '../services/terminal/terminal-ui.service';
import { findPathAt } from '../utils/path-detection';
import { cellFromMouseEvent, isCellSelected, readLogicalLine } from '../utils/terminal-buffer';

export interface IUseTerminalContextMenuOptions {
  sessionId: string;
  enabled: boolean;
  terminalRef: RefObject<HTMLDivElement | null>;
  xtermRef: RefObject<Terminal | null>;
  hoveredLinkRef: RefObject<string | null>;
  reconnect?: () => void;
}

/** Right-click menu, right-click copy/paste and copy-on-select for one terminal. */
export function useTerminalContextMenu(options: IUseTerminalContextMenuOptions): RefObject<TerminalCommandTracker | null> {
  const { sessionId, enabled, terminalRef, xtermRef, hoveredLinkRef } = options;
  const contextMenuService = useDependency(ITerminalContextMenuService);
  const pathResolver = useDependency(ITerminalPathResolverService);
  const terminalUIService = useDependency(ITerminalUIService);
  const terminalConfigService = useDependency(ITerminalConfigService);
  const logService = useDependency(ILogService);
  const reconnectRef = useRef(options.reconnect);
  reconnectRef.current = options.reconnect;
  const commandTrackerRef = useRef<TerminalCommandTracker | null>(null);

  useEffect(() => {
    const container = terminalRef.current;
    const terminal = xtermRef.current;
    if (!enabled || !container || !terminal) {
      return;
    }

    let disposed = false;
    let config: ITerminalInputConfig = DEFAULT_TERMINAL_CONFIG.input;
    const configSub = terminalConfigService.watch('input').subscribe((next) => {
      config = next;
    });
    const tracker = new TerminalCommandTracker(terminal);
    commandTrackerRef.current = tracker;

    const handle: ITerminalMenuHandle = {
      paste: (text) => terminal.paste(text),
      run: (command) => {
        terminal.paste(command);
        terminal.input('\r');
      },
      clear: () => terminal.clear(),
      reconnect: reconnectRef.current && (() => reconnectRef.current?.()),
    };

    const copySelection = (): void => {
      navigator.clipboard.writeText(terminal.getSelection())
        .catch((err) => logService.error('[Terminal]', 'Clipboard write failed:', err));
    };

    const pasteClipboard = (): void => {
      navigator.clipboard.readText()
        .then((text) => terminal.paste(text))
        .catch((err) => logService.error('[Terminal]', 'Clipboard read failed:', err));
    };

    const resolveTarget = async (event: MouseEvent, sessionType: string): Promise<TerminalMenuTarget | null> => {
      const selection: TerminalMenuTarget | null = terminal.hasSelection() ? { kind: 'selection', text: terminal.getSelection() } : null;
      const cell = cellFromMouseEvent(terminal, event);
      if (!cell || isCellSelected(terminal, cell)) {
        return selection;
      }
      if (hoveredLinkRef.current) {
        return { kind: 'link', url: hoveredLinkRef.current };
      }

      const block = tracker.getCommandAt(cell.line);
      const line = readLogicalLine(terminal.buffer.active, cell.line);
      const label = findPathAt(line.text, line.offsetAt(cell));
      const path = label && await pathResolver.resolve(sessionType, label, block?.cwd ?? tracker.cwd);
      if (path) {
        return { kind: 'path', path, label };
      }
      return block ? { kind: 'command', block } : selection;
    };

    const openMenu = async (event: MouseEvent): Promise<void> => {
      const session = terminalUIService.getSession(sessionId);
      if (!session) {
        return;
      }
      const selection = terminal.getSelection();
      const target = await resolveTarget(event, session.type);
      if (disposed) {
        return;
      }
      contextMenuService.open(event, {
        sessionId,
        sessionType: session.type,
        hostId: session.hostId,
        selection,
        target,
        isAtPrompt: tracker.isAtPrompt,
        terminal: handle,
      });
    };

    // A program that tracks the mouse handles right-click itself; Shift takes it back.
    const belongsToProgram = (event: MouseEvent): boolean => terminal.modes.mouseTrackingMode !== 'none' && !event.shiftKey;

    const onMouseDown = (event: MouseEvent): void => {
      const isSecondary = event.button === 2 || (isMacintosh && event.button === 0 && event.ctrlKey);
      if (isSecondary) {
        if (!belongsToProgram(event)) {
          event.preventDefault();
          event.stopPropagation();
          terminal.focus();
        }
        return;
      }

      if (event.button === 0 && config.copyOnSelect) {
        // xterm finishes the selection in its own mouseup listener, registered after this one.
        document.addEventListener('mouseup', () => setTimeout(() => {
          if (!disposed && terminal.hasSelection()) {
            copySelection();
          }
        }), { once: true });
      }
    };

    const onContextMenu = (event: MouseEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      if (belongsToProgram(event)) {
        return;
      }
      if (config.rightClick === 'menu' || event.shiftKey) {
        void openMenu(event);
        return;
      }
      if (terminal.hasSelection()) {
        copySelection();
        terminal.clearSelection();
      } else {
        pasteClipboard();
      }
    };

    // Native capture listeners: panes reparent this element, which React events do not follow,
    // and xterm must not see clicks that open the menu.
    container.addEventListener('mousedown', onMouseDown, true);
    container.addEventListener('contextmenu', onContextMenu, true);
    return () => {
      disposed = true;
      container.removeEventListener('mousedown', onMouseDown, true);
      container.removeEventListener('contextmenu', onContextMenu, true);
      configSub.unsubscribe();
      tracker.dispose();
      commandTrackerRef.current = null;
      contextMenuService.release(sessionId);
    };
  }, [sessionId, enabled, terminalRef, xtermRef, hoveredLinkRef, contextMenuService, pathResolver, terminalUIService, terminalConfigService, logService]);

  return commandTrackerRef;
}
