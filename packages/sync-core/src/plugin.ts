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
import type { ISyncCorePluginConfig } from './controllers/config.schema';
import { DependentOn, IConfigService, Inject, Injector, merge, mergeOverrideWithDependencies, Plugin, registerDependencies, touchDependencies } from '@termlnk/core';
import { DatabasePlugin } from '@termlnk/database';
import { ISyncService } from '@termlnk/sync';
import { McpServerAdapter, ProviderAdapter, SkillAdapter } from './adapters/agent-adapters';
import { ConfigAdapter } from './adapters/config-adapter';
import { IResourceAdapter } from './adapters/resource-adapter';
import { HostAdapter, IdentityAdapter, KnownHostAdapter, PortForwardingRuleAdapter, SnippetAdapter, SshKeyAdapter } from './adapters/row-adapters';
import { defaultPluginConfig, SYNC_CORE_PLUGIN_CONFIG_KEY } from './controllers/config.schema';
import { SyncService } from './services/sync.service';
import { S3SyncTransport } from './services/transports/s3-sync-transport';
import { ISyncTransport } from './services/transports/sync-transport';
import { WebDAVSyncTransport } from './services/transports/webdav-sync-transport';

export const SYNC_CORE_PLUGIN_NAME = 'SYNC_CORE_PLUGIN';

@DependentOn(DatabasePlugin)
export class SyncCorePlugin extends Plugin {
  static override pluginName = SYNC_CORE_PLUGIN_NAME;

  constructor(
    private readonly _config: ISyncCorePluginConfig = defaultPluginConfig,
    @Inject(Injector) protected override _injector: Injector,
    @IConfigService private readonly _configService: IConfigService
  ) {
    super();

    const config = merge({}, defaultPluginConfig, this._config);
    this._configService.setConfig(SYNC_CORE_PLUGIN_CONFIG_KEY, config);
  }

  override onStarting(): void {
    const dependencies: Dependency[] = [
      [ISyncService, { useClass: SyncService }],
    ];
    registerDependencies(this._injector, mergeOverrideWithDependencies(dependencies, this._config?.override));

    registerDependencies(this._injector, [
      [ISyncTransport, { useClass: WebDAVSyncTransport }],
      [ISyncTransport, { useClass: S3SyncTransport }],
    ]);

    registerDependencies(this._injector, [
      [IResourceAdapter, { useClass: ConfigAdapter }],
      [IResourceAdapter, { useClass: HostAdapter }],
      [IResourceAdapter, { useClass: SshKeyAdapter }],
      [IResourceAdapter, { useClass: IdentityAdapter }],
      [IResourceAdapter, { useClass: KnownHostAdapter }],
      [IResourceAdapter, { useClass: PortForwardingRuleAdapter }],
      [IResourceAdapter, { useClass: SnippetAdapter }],
      [IResourceAdapter, { useClass: ProviderAdapter }],
      [IResourceAdapter, { useClass: McpServerAdapter }],
      [IResourceAdapter, { useClass: SkillAdapter }],
    ]);
  }

  override onReady(): void {
    // Starts the local-change, poll and boot triggers.
    touchDependencies(this._injector, [[ISyncService]]);
  }
}
