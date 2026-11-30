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

import type { AnyRouter } from '../trpc/types';
import { createIdentifier, Disposable, ILogService, Inject } from '@termlnk/core';
import { IWebServerService } from '../services/web-server.service';

/** Overridden by apps/web/server at `registerPlugin` time to supply the tRPC router. */
export interface IWebServerRouterProvider {
  getRouter(): AnyRouter;
}

export const IWebServerRouterProvider = createIdentifier<IWebServerRouterProvider>('web-server.router-provider');

// Started from Plugin.onReady, not the constructor: router procedures may fail
// to resolve dependencies that are still being constructed during onStarting.
export class WebServerController extends Disposable {
  constructor(
    @Inject(IWebServerService) private readonly _webServerService: IWebServerService,
    @Inject(IWebServerRouterProvider) private readonly _routerProvider: IWebServerRouterProvider,
    @ILogService private readonly _logService: ILogService
  ) {
    super();
  }

  override dispose(): void {
    super.dispose();
    void this._webServerService.stop().catch((err) => {
      this._logService.warn(`[WebServerController] stop on dispose failed: ${err instanceof Error ? err.message : String(err)}`);
    });
  }

  /** Errors are swallowed: `state$` already reports 'error', and a bind failure must not crash the plugin chain. */
  async startServer(): Promise<void> {
    try {
      const router = this._routerProvider.getRouter();
      this._webServerService.setRouter(router);
      await this._webServerService.start();
    } catch (err) {
      this._logService.error(`[WebServerController] startServer failed: ${err instanceof Error ? err.stack : String(err)}`);
    }
  }
}
