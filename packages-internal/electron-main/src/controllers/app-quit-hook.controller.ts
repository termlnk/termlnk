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

import type { Event } from 'electron';
import type { WindowManagerService } from '../services/window-manager/window-manager.service';
import { Disposable, ILogService, Optional, toDisposable } from '@termlnk/core';
import { IWindowManagerService } from '@termlnk/electron';
import { IExtensionHookService } from '@termlnk/extension';
import { app, BrowserWindow } from 'electron';

/**
 * Runs `app.willQuit` before the app quits. While a window is still open (menu / Cmd+Q / Dock /
 * tray quit) the quit is held until the hook settles and honours `cancel`. An updater install
 * (already marked as quitting) or the default quit after the last window closed is only announced:
 * refusing those would strand the install or leave a windowless app running.
 */
export class AppQuitHookController extends Disposable {
  private _pending = false;
  private _approved = false;

  constructor(
    @IWindowManagerService private readonly _windowManagerService: WindowManagerService,
    @ILogService private readonly _logService: ILogService,
    @Optional(IExtensionHookService) private readonly _hookService: IExtensionHookService | null
  ) {
    super();

    // Prepended so a cancelled quit is prevented before WindowManagerService marks the app as quitting.
    app.prependListener('before-quit', this._onBeforeQuit);
    this.disposeWithMe(toDisposable(() => app.off('before-quit', this._onBeforeQuit)));
  }

  private readonly _onBeforeQuit = (event: Event): void => {
    const hooks = this._hookService;
    if (this._approved || !hooks?.hasListeners('app.willQuit')) {
      return;
    }

    if (this._windowManagerService.isQuitting || BrowserWindow.getAllWindows().length === 0) {
      hooks.notify('app.willQuit', {});
      return;
    }

    event.preventDefault();
    if (this._pending) {
      return;
    }
    this._pending = true;

    void hooks.intercept('app.willQuit', {}, {}).then((output) => {
      this._pending = false;
      if (output.cancel === true) {
        this._logService.log('[AppQuitHookController]', 'Quit cancelled by an extension');
        return;
      }
      this._approved = true;
      app.quit();
    });
  };
}
