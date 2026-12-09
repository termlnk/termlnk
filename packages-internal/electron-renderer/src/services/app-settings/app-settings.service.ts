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

import type { IAppSettingsFields, IAppSettingsService } from '@termlnk/electron';
import { ConfigFieldService, ILogService } from '@termlnk/core';
import { ELECTRON_PLUGIN_CONFIG_KEY, normalizeAppSettingsField } from '@termlnk/electron';
import { IConfigManagerService } from '@termlnk/rpc-client';

export class AppSettingsService extends ConfigFieldService<IAppSettingsFields> implements IAppSettingsService {
  constructor(
    @IConfigManagerService configManagerService: IConfigManagerService,
    @ILogService logService: ILogService
  ) {
    super(
      configManagerService,
      ELECTRON_PLUGIN_CONFIG_KEY,
      normalizeAppSettingsField,
      (error) => logService.warn('[AppSettingsService]', 'Failed to read app settings:', error)
    );
  }
}
