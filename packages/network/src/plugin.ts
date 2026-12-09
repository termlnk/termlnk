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

import type { INetworkConfig } from './controllers/config.schema';
import { IConfigService, Inject, Injector, merge, mergeOverrideWithDependencies, Plugin, registerDependencies } from '@termlnk/core';
import { defaultPluginConfig, NETWORK_PLUGIN_CONFIG_KEY } from './controllers/config.schema';
import { DefaultFetchProvider, IFetchProvider } from './services/http/fetch-provider/fetch-provider.service';
import { HTTPService } from './services/http/http.service';
import { FetchHTTPImplementation } from './services/http/implementations/fetch';
import { IHTTPImplementation } from './services/http/implementations/implementation';

export class NetworkPlugin extends Plugin {
  static override pluginName = 'NETWORK_PLUGIN';

  constructor(
    private readonly _config: Partial<INetworkConfig> = defaultPluginConfig,
    @Inject(Injector) protected readonly _injector: Injector,
    @IConfigService private readonly _configService: IConfigService
  ) {
    super();

    this._configService.setConfig(NETWORK_PLUGIN_CONFIG_KEY, merge({}, defaultPluginConfig, this._config));
  }

  override onStarting(): void {
    registerDependencies(this._injector, mergeOverrideWithDependencies([
      [HTTPService],
      [IHTTPImplementation, { useClass: FetchHTTPImplementation }],
      [IFetchProvider, { useClass: DefaultFetchProvider }],
    ], this._config.override));
  }
}
