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
import { ISnippetService } from '@termlnk/snippet';
import { ITerminalSessionLauncherService, ITerminalSessionWriterService, ITerminalUIService } from '@termlnk/terminal-ui';
import { ISnippetContextService } from '../services/snippet-context/snippet-context.service';

export interface ISnippetCommandParams {
  snippetId: string;
}

export function resolveSnippetId(accessor: IAccessor, params?: ISnippetCommandParams): string | null {
  return params?.snippetId ?? accessor.get(ISnippetContextService).target?.id ?? null;
}

/**
 * Snippets with target hosts run on those hosts: the active tab is reused when it is
 * already on a target host, every other target gets a new tab. Snippets without
 * target hosts run in the active terminal.
 */
export const RunSnippetCommand: ICommand<ISnippetCommandParams> = {
  id: 'snippet-ui.command.run-snippet',
  handler: async (accessor: IAccessor, params?: ISnippetCommandParams): Promise<boolean> => {
    const snippetId = resolveSnippetId(accessor, params);
    const snippetService = accessor.get(ISnippetService);
    const sessionWriterService = accessor.get(ITerminalSessionWriterService);
    const sessionLauncherService = accessor.get(ITerminalSessionLauncherService);
    // Capture the click-time tab before awaiting; opening tabs changes the active session.
    const activeSessionId = accessor.get(ITerminalUIService).getActiveSessionId();
    const writableSessionId = sessionWriterService.getWritableActiveSessionId();
    if (!snippetId) {
      return false;
    }

    const snippet = await snippetService.getById(snippetId);
    if (!snippet?.content) {
      return false;
    }
    const payload = `${snippet.content}\r`;

    const hostIds = [...new Set(snippet.targetHostIds ?? [])];
    if (hostIds.length === 0) {
      if (!writableSessionId) {
        return false;
      }
      await sessionWriterService.write(writableSessionId, payload);
      return true;
    }

    const sessionIds = await Promise.all(hostIds.map((hostId) =>
      activeSessionId && sessionLauncherService.isHostSession(activeSessionId, hostId)
        ? activeSessionId
        : sessionLauncherService.openHostSession(hostId)
    ));

    // Every tab connects on its own; type into each shell as soon as it is ready.
    const results = await Promise.all(sessionIds.map(async (sessionId) => {
      if (!await sessionWriterService.whenWritable(sessionId)) {
        return false;
      }
      await sessionWriterService.write(sessionId, payload);
      return true;
    }));
    return results.every(Boolean);
  },
};
