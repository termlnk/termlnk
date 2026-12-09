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

import type { IConfigFieldService } from '../config/config-field.service';
import type { IBootThemeConfig, IUIConfigFields } from './ui-config';
import { createIdentifier } from '../../common/di';

export type IUIConfigService = IConfigFieldService<IUIConfigFields>;

export const IUIConfigService = createIdentifier<IUIConfigService>('core.ui-config-service');

export async function readBootThemeConfig(uiConfigService: IUIConfigService): Promise<IBootThemeConfig> {
  const [themeMode, darkThemeName, lightThemeName] = await Promise.all([
    uiConfigService.get('themeMode'),
    uiConfigService.get('darkThemeName'),
    uiConfigService.get('lightThemeName'),
  ]);
  return { themeMode, darkThemeName, lightThemeName };
}
