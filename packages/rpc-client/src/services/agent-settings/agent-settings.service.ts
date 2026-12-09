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

import type { IAgentSettingsFields, IAgentSettingsService } from '@termlnk/agent';
import { AGENT_PLUGIN_CONFIG_KEY, normalizeAgentSettingsField } from '@termlnk/agent';
import { ConfigFieldService, ILogService } from '@termlnk/core';
import { IConfigManagerService } from '../config/config-manager.service';

export class AgentSettingsService extends ConfigFieldService<IAgentSettingsFields> implements IAgentSettingsService {
  constructor(
    @IConfigManagerService configManagerService: IConfigManagerService,
    @ILogService logService: ILogService
  ) {
    super(
      configManagerService,
      AGENT_PLUGIN_CONFIG_KEY,
      normalizeAgentSettingsField,
      (error) => logService.warn('[AgentSettingsService]', 'Failed to read agent settings:', error)
    );
  }
}
