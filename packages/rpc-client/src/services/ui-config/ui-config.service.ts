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

import type { IUIConfigFields, IUIConfigService } from '@termlnk/core';
import { ConfigFieldService, ILogService, normalizeUIConfigField, UI_PLUGIN_CONFIG_KEY } from '@termlnk/core';
import { IConfigManagerService } from '../config/config-manager.service';

export class UIConfigService extends ConfigFieldService<IUIConfigFields> implements IUIConfigService {
  constructor(
    @IConfigManagerService configManagerService: IConfigManagerService,
    @ILogService logService: ILogService
  ) {
    super(
      configManagerService,
      UI_PLUGIN_CONFIG_KEY,
      normalizeUIConfigField,
      (error) => logService.warn('[UIConfigService]', 'Failed to read UI config:', error)
    );
  }
}
