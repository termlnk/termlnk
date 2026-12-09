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

import type { ITerminalSessionSnapshot } from '@termlnk/extension';
import { Disposable, Optional } from '@termlnk/core';
import { IExtensionHookService } from '@termlnk/extension';
import { ITerminalSessionNotifyService } from '@termlnk/rpc';

/** Fires `terminal.session.didOpen` / `didClose` for SSH and local sessions. */
export class TerminalSessionHookController extends Disposable {
  private readonly _sessions = new Map<string, ITerminalSessionSnapshot>();

  constructor(
    @ITerminalSessionNotifyService private readonly _notifyService: ITerminalSessionNotifyService,
    @Optional(IExtensionHookService) private readonly _hookService: IExtensionHookService | null
  ) {
    super();

    const hooks = this._hookService;
    if (!hooks) {
      return;
    }

    this.disposeWithMe(this._notifyService.sessionCreated$.subscribe((event) => {
      const snapshot: ITerminalSessionSnapshot = {
        sessionId: event.sessionId,
        title: event.hostLabel ?? event.sessionId,
        type: event.type,
        hostId: event.hostId,
      };
      this._sessions.set(event.sessionId, snapshot);
      if (hooks.hasListeners('terminal.session.didOpen')) {
        hooks.notify('terminal.session.didOpen', snapshot);
      }
    }));

    this.disposeWithMe(this._notifyService.sessionClosed$.subscribe((event) => {
      const snapshot = this._sessions.get(event.sessionId);
      this._sessions.delete(event.sessionId);
      if (snapshot && hooks.hasListeners('terminal.session.didClose')) {
        hooks.notify('terminal.session.didClose', snapshot);
      }
    }));
  }

  override dispose(): void {
    super.dispose();
    this._sessions.clear();
  }
}
