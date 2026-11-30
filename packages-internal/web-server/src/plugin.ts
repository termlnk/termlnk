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

import type { Dependency, Injector } from '@termlnk/core';
import type { IWebServerConfig } from './controllers/config.schema';
import { DependentOn, IConfigService, Inject, InjectSelf, merge, mergeOverrideWithDependencies, Plugin, registerDependencies, touchDependencies } from '@termlnk/core';
import { RPCServerPlugin } from '@termlnk/rpc-server';
import { AuthController } from './controllers/auth.controller';
import { BootConfigController } from './controllers/boot-config.controller';
import { defaultPluginConfig, WEB_SERVER_PLUGIN_CONFIG_KEY } from './controllers/config.schema';
import { IWebServerRouterProvider, WebServerController } from './controllers/web-server.controller';
import { IMasterKeyHolderService, MasterKeyHolderService } from './services/master-key-holder.service';
import { IStaticFileService, StaticFileService } from './services/static-file.service';
import { IWebServerService, WebServerService } from './services/web-server.service';
import { IWebSessionService, WebSessionService } from './services/web-session.service';

export const WEB_SERVER_PLUGIN_NAME = 'WEB_SERVER_PLUGIN';

// Callers must override IWebServerRouterProvider and supply a `masterPassword*` source.
@DependentOn(RPCServerPlugin)
export class WebServerPlugin extends Plugin {
  static override pluginName = WEB_SERVER_PLUGIN_NAME;

  constructor(
    private readonly _config: IWebServerConfig = defaultPluginConfig,
    @InjectSelf() protected readonly _injector: Injector,
    @Inject(IConfigService) private readonly _configService: IConfigService
  ) {
    super();

    const merged = merge({}, defaultPluginConfig, this._config);
    this._configService.setConfig(WEB_SERVER_PLUGIN_CONFIG_KEY, merged);
  }

  override onStarting(): void {
    const dependencies: Dependency[] = [
      [IStaticFileService, { useClass: StaticFileService }],
      [IWebServerService, { useClass: WebServerService }],
      [IMasterKeyHolderService, { useClass: MasterKeyHolderService }],
      [IWebSessionService, { useClass: WebSessionService }],
      // Placeholder required: mergeOverrideWithDependencies only replaces existing entries.
      [IWebServerRouterProvider, {
        // eslint-disable-next-line react/no-unnecessary-use-prefix
        useFactory: () => {
          throw new Error('[WebServerPlugin] IWebServerRouterProvider was not overridden in plugin config — the edge process must inject the appRouter via `override: [[IWebServerRouterProvider, { useValue: { getRouter: () => appRouter } }]]`.');
        },
      }],
      [WebServerController],
      [AuthController],
      [BootConfigController],
    ];
    registerDependencies(this._injector, mergeOverrideWithDependencies(dependencies, this._config?.override));
  }

  override onReady(): void {
    touchDependencies(this._injector, [
      [WebServerController],
      [AuthController],
      [BootConfigController],
    ]);

    // Mounted before start so login/status are reachable while Argon2id is still running.
    const authController = this._injector.get(AuthController);
    authController.mountAndInit();

    this._injector.get(BootConfigController).mount();

    const controller = this._injector.get(WebServerController);
    void controller.startServer();
  }
}
