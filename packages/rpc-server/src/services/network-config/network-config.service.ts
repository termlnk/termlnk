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

import type { INetworkConfigFields, INetworkConfigService } from '@termlnk/network';
import { ConfigFieldService, ILogService, Inject } from '@termlnk/core';
import { ConfigRepository } from '@termlnk/database';
import { NETWORK_PLUGIN_CONFIG_KEY, normalizeNetworkConfigField } from '@termlnk/network';

export class NetworkConfigService extends ConfigFieldService<INetworkConfigFields> implements INetworkConfigService {
  constructor(
    @Inject(ConfigRepository) configRepository: ConfigRepository,
    @ILogService logService: ILogService
  ) {
    super(
      configRepository,
      NETWORK_PLUGIN_CONFIG_KEY,
      normalizeNetworkConfigField,
      (error) => logService.error('[NetworkConfigService]', 'Failed to read network config:', error)
    );
  }
}
