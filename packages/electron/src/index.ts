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

export { ELECTRON_PLUGIN_CONFIG_KEY } from './controller/config.schema';
export type { IElectronConfig } from './controller/config.schema';
export { ELECTRON_PLUGIN_NAME, ElectronPlugin } from './plugin';
export { IAppSettingsService } from './services/app-settings/app-settings.service';
export type { AppSettingsField, IAppSettings, IAppSettingsFields } from './services/app-settings/type';
export { DEFAULT_APP_SETTINGS, normalizeAppSettingsField } from './services/app-settings/type';
export { IKeepAwakeService } from './services/keep-awake/keep-awake.service';
export type { ICreateWindowOptions, IWindowState } from './services/window-manager/type';
export { WindowEvent } from './services/window-manager/type';
export { IWindowManagerService } from './services/window-manager/window-manager.service';
