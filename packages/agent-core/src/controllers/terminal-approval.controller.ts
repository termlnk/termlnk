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

import { IAgentToolPermissionService } from '@termlnk/agent';
import { Disposable } from '@termlnk/core';
import { ITerminalSessionNotifyService } from '@termlnk/rpc';

/**
 * A pending approval covers one shell in one directory. When that shell goes away, approving it later
 * would run the command somewhere the user never looked at, so the request is revoked instead.
 */
export class TerminalApprovalController extends Disposable {
  private readonly _readySessions = new Set<string>();

  constructor(
    @ITerminalSessionNotifyService private readonly _sessionNotifyService: ITerminalSessionNotifyService,
    @IAgentToolPermissionService private readonly _permissionService: IAgentToolPermissionService
  ) {
    super();

    this.disposeWithMe(this._sessionNotifyService.sessionStatusChanged$.subscribe(({ sessionId, status }) => {
      if (status === 'ready') {
        this._readySessions.add(sessionId);
      } else {
        this._handleShellGone(sessionId);
      }
    }));
    this.disposeWithMe(this._sessionNotifyService.sessionClosed$.subscribe(({ sessionId }) => this._handleShellGone(sessionId)));
  }

  override dispose(): void {
    super.dispose();
    this._readySessions.clear();
  }

  private _handleShellGone(sessionId: string): void {
    if (!this._readySessions.delete(sessionId)) {
      return;
    }
    this._permissionService.revoke(
      (request) => request.toolCategory === 'terminal' && (request.input as { sessionId?: unknown } | null)?.sessionId === sessionId,
      'The terminal session disconnected or closed while waiting for approval, so the request no longer applies. Reconnect, check the state, then ask again.'
    );
  }
}
