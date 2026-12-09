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

import type { IncomingMessage, ServerResponse } from 'node:http';
import { Disposable, Inject, IUIConfigService, readBootThemeConfig } from '@termlnk/core';
import { WEB_BOOT_UI_CONFIG_PATH } from '@termlnk/rpc';
import { IWebServerService } from '../services/web-server.service';

/**
 * Web counterpart of the Electron preload channel `termlnk:boot-ui-config`.
 * Unauthenticated by design: the payload holds only theme preferences, so the
 * login page can render in the user's chosen mode.
 */
export class BootConfigController extends Disposable {
  constructor(
    @Inject(IWebServerService) private readonly _webServerService: IWebServerService,
    @IUIConfigService private readonly _uiConfigService: IUIConfigService
  ) {
    super();
  }

  mount(): void {
    this._webServerService.mountRouteHandler(WEB_BOOT_UI_CONFIG_PATH, async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
      if (req.method !== 'GET') {
        res.statusCode = 405;
        res.setHeader('Allow', 'GET');
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Method Not Allowed');
        return true;
      }

      const config = await readBootThemeConfig(this._uiConfigService);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(config));
      return true;
    });
  }
}
