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

import type { ISyncService } from '@termlnk/sync';
import { ILogService, Inject, Optional, RxDisposable } from '@termlnk/core';
import { IWindowManagerService, WindowEvent } from '@termlnk/electron';
import { ISyncService as ISyncServiceId } from '@termlnk/sync';
import { debounceTime, filter, map, takeUntil } from 'rxjs';

// Coalesces focus bursts (e.g. switching between several app windows).
const FOCUS_DEBOUNCE_MS = 200;

// Syncs once when any window gains focus. `syncNow` reports failures via ISyncService.state$.
export class WindowFocusSyncController extends RxDisposable {
  constructor(
    @Inject(IWindowManagerService) windowManagerService: IWindowManagerService,
    @Optional(ISyncServiceId) private readonly _syncService: ISyncService | null = null,
    @Inject(ILogService) private readonly _logService: ILogService
  ) {
    super();

    if (!this._syncService) {
      this._logService.log('[WindowFocusSyncController] ISyncService not bound; window-focus → sync trigger inactive');
      return;
    }

    windowManagerService.windowEvent$
      .pipe(
        map((events) => Array.from(events.values())),
        filter((eventList) => eventList.includes(WindowEvent.Focus)),
        debounceTime(FOCUS_DEBOUNCE_MS),
        takeUntil(this.dispose$)
      )
      .subscribe(() => {
        void this._triggerSync();
      });
  }

  private async _triggerSync(): Promise<void> {
    try {
      await this._syncService!.syncNow();
    } catch (err) {
      this._logService.warn('[WindowFocusSyncController] syncNow on focus failed:', err);
    }
  }
}
