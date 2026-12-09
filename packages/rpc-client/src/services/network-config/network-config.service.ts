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
import { ConfigFieldService, ILogService } from '@termlnk/core';
import { NETWORK_PLUGIN_CONFIG_KEY, normalizeNetworkConfigField } from '@termlnk/network';
import { IConfigManagerService } from '../config/config-manager.service';

export class NetworkConfigService extends ConfigFieldService<INetworkConfigFields> implements INetworkConfigService {
  constructor(
    @IConfigManagerService configManagerService: IConfigManagerService,
    @ILogService logService: ILogService
  ) {
    super(
      configManagerService,
      NETWORK_PLUGIN_CONFIG_KEY,
      normalizeNetworkConfigField,
      (error) => logService.warn('[NetworkConfigService]', 'Failed to read network config:', error)
    );
  }
}
