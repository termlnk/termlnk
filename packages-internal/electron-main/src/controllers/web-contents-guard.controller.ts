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

import type { Event, HandlerDetails, WebContents, WebContentsWillNavigateEventParams, WindowOpenHandlerResponse } from 'electron';
import { Disposable, ILogService, toDisposable } from '@termlnk/core';
import { app, shell } from 'electron';

/**
 * Keeps renderer content inside the app window: `window.open()` and main-frame navigations
 * would create windows IWindowManagerService never tracks, so both are denied and safe URLs
 * go to the system browser. Webview guests are exempt; BrowserWebviewController owns their policy.
 */
export class WebContentsGuardController extends Disposable {
  constructor(
    @ILogService private readonly _logService: ILogService
  ) {
    super();
    this._init();
  }

  private _init(): void {
    app.on('web-contents-created', this._onWebContentsCreated);
    this.disposeWithMe(toDisposable(() => {
      app.off('web-contents-created', this._onWebContentsCreated);
    }));
  }

  private readonly _onWebContentsCreated = (_event: Event, contents: WebContents): void => {
    if (contents.getType() === 'webview') {
      return;
    }

    contents.setWindowOpenHandler((details) => this._denyWindowOpen(details));
    contents.on('will-navigate', (details) => this._onWillNavigate(details));
  };

  private _denyWindowOpen(details: HandlerDetails): WindowOpenHandlerResponse {
    this._openExternal(details.url);
    return { action: 'deny' };
  }

  private _onWillNavigate(details: Event<WebContentsWillNavigateEventParams>): void {
    details.preventDefault();
    this._openExternal(details.url);
  }

  /**
   * Only http(s) URLs may leave the shell. PTY output and notification
   * payloads are untrusted and can carry `javascript:` / `file:` targets.
   */
  private _openExternal(url: string): void {
    if (!isSafeExternalUrl(url)) {
      this._logService.warn(`[WebContentsGuardController] blocked unsafe URL: ${url}`);
      return;
    }
    void shell.openExternal(url).catch((err) => {
      this._logService.error(`[WebContentsGuardController] failed to open URL: ${url}`, err);
    });
  }
}

function isSafeExternalUrl(url: string): boolean {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}
