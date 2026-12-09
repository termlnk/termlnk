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

import type { IWindowTransparencyConfig } from '@termlnk/terminal';
import { Disposable, Platform, platform } from '@termlnk/core';
import { IWindowManagerService } from '@termlnk/electron';
import { ITerminalConfigService } from '@termlnk/terminal';
import { concatMap } from 'rxjs';

// Windows uses native window opacity; macOS must drop vibrancy while transparent so CSS
// transparent backgrounds reach the desktop.
export class TransparencyController extends Disposable {
  private _windowId: number | null = null;

  constructor(
    @IWindowManagerService private readonly _windowManagerService: IWindowManagerService,
    @ITerminalConfigService private readonly _terminalConfigService: ITerminalConfigService
  ) {
    super();

    this._init();
  }

  private _init(): void {
    if (platform !== Platform.Mac && platform !== Platform.Windows) {
      return;
    }

    this.disposeWithMe(
      this._terminalConfigService.watch('transparency')
        .pipe(concatMap((config) => this._applyNativeTransparency(config)))
        .subscribe()
    );
  }

  private async _applyNativeTransparency(config: IWindowTransparencyConfig): Promise<void> {
    try {
      const windowId = this._windowId ?? await this._windowManagerService.getCurrentWindowId();
      this._windowId = windowId;

      const isTransparent = config.enabled && config.opacity < 1;

      if (platform === Platform.Windows) {
        await this._windowManagerService.setOpacity(windowId, isTransparent ? config.opacity : 1);
        return;
      }

      await this._windowManagerService.setVibrancy(windowId, isTransparent ? null : 'sidebar');
    } catch {
      // The window may not be ready yet; the next config change retries.
    }
  }
}
