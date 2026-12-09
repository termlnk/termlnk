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

import type { Dependency } from '@termlnk/core';
import type { IExtensionUIConfig } from './controllers/config.schema';
import { DependentOn, IConfigService, ILogService, Inject, Injector, merge, mergeOverrideWithDependencies, Plugin, registerDependencies, touchDependencies } from '@termlnk/core';
import { ExtensionHookService, ExtensionPlugin, IContributionRegistry, IExtensionHookService, IExtensionHostService, IExtensionRuntimeService, IExtensionService } from '@termlnk/extension';
import { RPCClientPlugin } from '@termlnk/rpc-client';
import { UIPlugin } from '@termlnk/ui';
import { ContributionRegistry } from './contributions/contribution-registry';
import { defaultPluginConfig, EXTENSION_UI_PLUGIN_CONFIG_KEY } from './controllers/config.schema';
import { ExtensionBridgeController } from './controllers/extension-bridge.controller';
import { ExtensionUIController } from './controllers/extension-ui.controller';
import { ExtensionHostService } from './services/extension-host.service';
import { ExtensionPromptService } from './services/extension-prompt.service';
import { ExtensionRuntimeService } from './services/extension-runtime.service';
import { ExtensionService } from './services/extension.service';

export const EXTENSION_UI_PLUGIN_NAME = 'EXTENSION_UI_PLUGIN';

@DependentOn(UIPlugin, RPCClientPlugin, ExtensionPlugin)
export class ExtensionUIPlugin extends Plugin {
  static override pluginName = EXTENSION_UI_PLUGIN_NAME;

  private _initialization: Promise<void> = Promise.resolve();

  constructor(
    private readonly _config: IExtensionUIConfig = defaultPluginConfig,
    @Inject(Injector) protected readonly _injector: Injector,
    @IConfigService private readonly _configService: IConfigService
  ) {
    super();

    this._configService.setConfig(EXTENSION_UI_PLUGIN_CONFIG_KEY, merge({}, defaultPluginConfig, this._config));
  }

  override onStarting(): void {
    const dependencies: Dependency[] = [
      [IExtensionService, { useClass: ExtensionService }],
      [IExtensionHostService, { useClass: ExtensionHostService }],
      [IContributionRegistry, { useClass: ContributionRegistry }],
      [ExtensionRuntimeService],
      [IExtensionRuntimeService, { useExisting: ExtensionRuntimeService }],
      [IExtensionHookService, { useClass: ExtensionHookService }],
      [ExtensionPromptService],
      [ExtensionUIController],
      [ExtensionBridgeController],
    ];
    registerDependencies(this._injector, mergeOverrideWithDependencies(dependencies, this._config.override));

    touchDependencies(this._injector, [
      [ExtensionUIController],
    ]);
  }

  override onReady(): void {
    touchDependencies(this._injector, [
      [ExtensionBridgeController],
    ]);
    this._initialization = this._injector.get(IExtensionService).initialize();
  }

  override onSteady(): void {
    void this._startup();
  }

  private async _startup(): Promise<void> {
    try {
      await this._initialization;
      await this._injector.get(IExtensionService).activateByEvent('onStartupFinished');
    } catch (err) {
      this._injector.get(ILogService).error('[ExtensionUIPlugin]', 'Extension startup failed', err);
    }
    this._injector.get(IExtensionHookService).notify('app.ready', {});
  }
}
