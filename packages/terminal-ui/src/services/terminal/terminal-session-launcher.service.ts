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

import { createIdentifier, Disposable } from '@termlnk/core';
import { IHostManagerService, ISSHService } from '@termlnk/rpc-client';
import { ITerminalUIService } from './terminal-ui.service';

const SSH_SESSION_TYPE = 'ssh';
const DEAD_STATUSES = new Set(['closed', 'error', 'auth_failed']);

/** Opens terminal sessions as tabs for features outside terminal-ui. */
export interface ITerminalSessionLauncherService {
  /** Opens a new SSH tab for the host, activates it and returns its session id. */
  openHostSession(hostId: string): Promise<string>;
  /** Whether the session is a live (not closed or failed) SSH session on the host. */
  isHostSession(sessionId: string, hostId: string): boolean;
}
export const ITerminalSessionLauncherService = createIdentifier<ITerminalSessionLauncherService>('terminal-ui.terminal-session-launcher-service');

export class TerminalSessionLauncherService extends Disposable implements ITerminalSessionLauncherService {
  constructor(
    @IHostManagerService private readonly _hostManagerService: IHostManagerService,
    @ISSHService private readonly _sshService: ISSHService,
    @ITerminalUIService private readonly _terminalUIService: ITerminalUIService
  ) {
    super();
  }

  async openHostSession(hostId: string): Promise<string> {
    const host = await this._hostManagerService.getInfo(hostId);
    if (!host || host.type !== 'host') {
      throw new Error(`Host ${hostId} not found or is not a valid host`);
    }

    const sessionId = await this._sshService.createSession(hostId);
    this._terminalUIService.addSession({ id: sessionId, type: SSH_SESSION_TYPE, hostId, hostName: host.label });
    this._terminalUIService.setActiveSession(sessionId);
    return sessionId;
  }

  isHostSession(sessionId: string, hostId: string): boolean {
    const session = this._terminalUIService.getSession(sessionId);
    return session?.type === SSH_SESSION_TYPE && session.hostId === hostId && !DEAD_STATUSES.has(session.status);
  }
}
