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

import type { IRPCClientService } from '@termlnk/rpc-client';
import type { AppRouter } from '@termlnk/rpc-server';
import type { TRPCClient, TRPCWebSocketClient } from '@trpc/client';
import type { IWebRendererConfig } from '../../controllers/config.schema';
import { Disposable, IConfigService } from '@termlnk/core';
import { TRPC_HTTP_PATH, TRPC_WS_PATH } from '@termlnk/rpc';
import { createTRPCClient, createWSClient, httpBatchLink, splitLink, wsLink } from '@trpc/client';
import { resolveWebSocketUrl } from '../../common/websocket-url';
import { WEB_RENDERER_PLUGIN_CONFIG_KEY } from '../../controllers/config.schema';

// The HttpOnly session cookie is attached by the browser, so no credentials are
// handled here. createWSClient requires an absolute URL, unlike httpBatchLink.
export class WebRPCClientService extends Disposable implements IRPCClientService {
  private readonly _client: TRPCClient<AppRouter>;
  private _wsClient: TRPCWebSocketClient | null = null;

  constructor(
    @IConfigService private readonly _configService: IConfigService
  ) {
    super();
    this._client = this._createClient();
  }

  override dispose(): void {
    super.dispose();
    this._wsClient?.close();
    this._wsClient = null;
  }

  getClient(): TRPCClient<AppRouter> {
    return this._client;
  }

  private _createClient(): TRPCClient<AppRouter> {
    const cfg = this._configService.getConfig<IWebRendererConfig>(WEB_RENDERER_PLUGIN_CONFIG_KEY);
    this._wsClient = createWSClient({ url: resolveWebSocketUrl(cfg?.origin, TRPC_WS_PATH) });

    return createTRPCClient<AppRouter>({
      links: [
        splitLink({
          condition: (op) => op.type === 'subscription',
          true: wsLink({ client: this._wsClient }),
          false: httpBatchLink({ url: `${cfg?.origin ?? ''}${TRPC_HTTP_PATH}` }),
        }),
      ],
    });
  }
}
