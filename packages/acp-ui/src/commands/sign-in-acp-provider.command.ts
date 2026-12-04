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
import { IACPDiscoveryService } from '@termlnk/acp';
import { ICommandService } from '@termlnk/core';
import { IPTYService } from '@termlnk/terminal';
import { ITerminalSessionWriterService, ITerminalUIService, OpenLocalTerminalCommand } from '@termlnk/terminal-ui';
import { toShellCommandLine } from '../common/shell-command';

/** Runs the provider's sign-in command (e.g. `codex login`) in a new local terminal tab. */
export const SignInACPProviderCommand: ICommand<{ providerId: string }> = {
  id: 'acp-ui.command.sign-in-acp-provider',
  handler: async (accessor: IAccessor, params) => {
    // Resolved before awaiting: the accessor is only valid synchronously.
    const discovery = accessor.get(IACPDiscoveryService);
    const commandService = accessor.get(ICommandService);
    const terminalUI = accessor.get(ITerminalUIService);
    const sessionWriter = accessor.get(ITerminalSessionWriterService);
    const ptyService = accessor.get(IPTYService);

    const status = params?.providerId ? discovery.getProvider(params.providerId) : undefined;
    const loginArgs = status?.descriptor.loginArgs;
    if (!status || !loginArgs || status.availability.state !== 'installed') {
      return false;
    }
    // The resolved executable, so a managed install that is not on PATH signs in too.
    const argv = [status.availability.command[0], ...loginArgs];

    await commandService.executeCommand(OpenLocalTerminalCommand.id);
    const sessionId = terminalUI.getActiveSessionId();
    if (!sessionId || !(await sessionWriter.whenWritable(sessionId))) {
      return false;
    }
    const shellPath = await ptyService.getShellPath(sessionId);
    await sessionWriter.write(sessionId, `${toShellCommandLine(shellPath, argv)}\r`);
    return true;
  },
};
