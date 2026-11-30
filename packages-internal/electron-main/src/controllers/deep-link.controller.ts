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

import process from 'node:process';
import { Disposable, ILogService } from '@termlnk/core';
import { IDeepLinkRouterService } from '@termlnk/rpc-server';
import { app } from 'electron';
import { fromEvent } from 'rxjs';

const PROTOCOL = 'termlnk';
const URL_PREFIX = `${PROTOCOL}://`;

/**
 * Feeds OS deep links (`termlnk://...`) into IDeepLinkRouterService. macOS delivers them via
 * `open-url`; Windows / Linux pass them in argv at first launch or via `second-instance`.
 * `setAsDefaultProtocolClient` fails silently in dev, but intake still works through those routes.
 */
export class DeepLinkController extends Disposable {
  constructor(
    @IDeepLinkRouterService private readonly _router: IDeepLinkRouterService,
    @ILogService private readonly _logService: ILogService
  ) {
    super();
    this._init();
  }

  private _init(): void {
    if (app.isReady()) {
      this._registerProtocol();
    } else {
      app.whenReady().then(() => this._registerProtocol()).catch(() => {
        // ignore — surface via the OS only
      });
    }

    // macOS path.
    this.disposeWithMe(
      fromEvent<string>(
        app,
        'open-url',
        (_event, url: string) => url
      ).subscribe((url) => this._consume(url))
    );

    // Windows / Linux: subsequent launches.
    this.disposeWithMe(
      fromEvent<readonly string[]>(
        app,
        'second-instance',
        (_event, argv: readonly string[]) => argv
      ).subscribe((argv) => {
        for (const arg of argv) {
          if (arg.startsWith(URL_PREFIX)) {
            this._consume(arg);
          }
        }
      })
    );

    // Windows / Linux: first launch with the URL in argv.
    for (const arg of process.argv) {
      if (arg.startsWith(URL_PREFIX)) {
        this._consume(arg);
      }
    }
  }

  private _registerProtocol(): void {
    try {
      const success = app.setAsDefaultProtocolClient(PROTOCOL);
      if (!success) {
        this._logService.log(`[DeepLinkController] setAsDefaultProtocolClient(${PROTOCOL}) returned false (likely dev or unprivileged binary)`);
      }
    } catch (err) {
      this._logService.error(`[DeepLinkController] setAsDefaultProtocolClient(${PROTOCOL}) threw:`, err);
    }
  }

  private _consume(url: string): void {
    this._logService.log(`[DeepLinkController] received deep link: ${url}`);
    this._router.emit(url);
  }
}
