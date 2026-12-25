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

import type { IAccessor, ICommand } from '@termlnk/core';
import { ILogService } from '@termlnk/core';
import { IPTYService } from '@termlnk/terminal';
import { IExternalLinkService } from '@termlnk/ui';
import { ITerminalContextMenuService } from '../services/terminal-context-menu/terminal-context-menu.service';
import { ITerminalSearchService } from '../services/terminal/terminal-search.service';
import { detectShellType, quotePathForShell } from '../utils/shell-path-escape';

const WEB_SEARCH_URL = 'https://www.bing.com/search?q=';

export interface ITextCommandParams {
  text: string;
}

export interface IPathCommandParams {
  path: string;
}

export const CopyTextCommand: ICommand<ITextCommandParams> = {
  id: 'terminal-ui.command.copy-text',
  handler: async (accessor: IAccessor, params?: ITextCommandParams) => {
    const logService = accessor.get(ILogService);
    if (!params?.text) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(params.text);
      return true;
    } catch (err) {
      logService.error('[CopyTextCommand]', 'Clipboard write failed:', err);
      return false;
    }
  },
};

export const PasteToTerminalCommand: ICommand = {
  id: 'terminal-ui.command.paste',
  handler: async (accessor: IAccessor) => {
    const logService = accessor.get(ILogService);
    const terminal = accessor.get(ITerminalContextMenuService).context?.terminal;
    if (!terminal) {
      return false;
    }
    try {
      terminal.paste(await navigator.clipboard.readText());
      return true;
    } catch (err) {
      logService.error('[PasteToTerminalCommand]', 'Clipboard read failed:', err);
      return false;
    }
  },
};

export const ClearTerminalCommand: ICommand = {
  id: 'terminal-ui.command.clear-terminal',
  handler: (accessor: IAccessor) => {
    const terminal = accessor.get(ITerminalContextMenuService).context?.terminal;
    terminal?.clear();
    return terminal !== undefined;
  },
};

export const ReconnectSessionCommand: ICommand = {
  id: 'terminal-ui.command.reconnect-session',
  handler: (accessor: IAccessor) => {
    const terminal = accessor.get(ITerminalContextMenuService).context?.terminal;
    terminal?.reconnect?.();
    return terminal?.reconnect !== undefined;
  },
};

export const RerunCommandCommand: ICommand<ITextCommandParams> = {
  id: 'terminal-ui.command.rerun-command',
  handler: (accessor: IAccessor, params?: ITextCommandParams) => {
    const context = accessor.get(ITerminalContextMenuService).context;
    if (!context?.isAtPrompt || !params?.text) {
      return false;
    }
    context.terminal.run(params.text);
    return true;
  },
};

export const InsertPathCommand: ICommand<IPathCommandParams> = {
  id: 'terminal-ui.command.insert-path',
  handler: async (accessor: IAccessor, params?: IPathCommandParams) => {
    const ptyService = accessor.get(IPTYService);
    const context = accessor.get(ITerminalContextMenuService).context;
    if (!context || !params?.path) {
      return false;
    }
    const shellPath = context.sessionType === 'local'
      ? await ptyService.getShellPath(context.sessionId).catch(() => null)
      : null;
    context.terminal.paste(quotePathForShell(params.path, detectShellType(shellPath)));
    return true;
  },
};

export const FindTextCommand: ICommand<ITextCommandParams> = {
  id: 'terminal-ui.command.find-text',
  handler: (accessor: IAccessor, params?: ITextCommandParams) => {
    if (!params?.text) {
      return false;
    }
    accessor.get(ITerminalSearchService).find(params.text);
    return true;
  },
};

export const SearchWebCommand: ICommand<ITextCommandParams> = {
  id: 'terminal-ui.command.search-web',
  handler: (accessor: IAccessor, params?: ITextCommandParams) => {
    const query = params?.text.trim();
    return query ? accessor.get(IExternalLinkService).openExternal(WEB_SEARCH_URL + encodeURIComponent(query)) : false;
  },
};

export const OpenLinkCommand: ICommand<{ url: string }> = {
  id: 'terminal-ui.command.open-link',
  handler: (accessor: IAccessor, params?: { url: string }) => {
    return params?.url ? accessor.get(IExternalLinkService).openExternal(params.url) : false;
  },
};

export const ShowInFolderCommand: ICommand<IPathCommandParams> = {
  id: 'terminal-ui.command.show-in-folder',
  handler: (accessor: IAccessor, params?: IPathCommandParams) => {
    if (!params?.path) {
      return false;
    }
    accessor.get(IExternalLinkService).showItemInFolder(params.path);
    return true;
  },
};
