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

export interface IAppSettings {
  trayEnabled: boolean;
  closeToTray: boolean;
  autoLaunchEnabled: boolean;
  keepAwakeWhileAgentActive: boolean;
}

const DEFAULT_APP_SETTINGS: IAppSettings = {
  trayEnabled: true,
  closeToTray: true,
  autoLaunchEnabled: false,
  keepAwakeWhileAgentActive: false,
};

export function normalizeAppSettings(value: Partial<IAppSettings> | null): IAppSettings {
  const result = { ...DEFAULT_APP_SETTINGS };
  if (!value) {
    return result;
  }
  for (const key of Object.keys(DEFAULT_APP_SETTINGS) as Array<keyof IAppSettings>) {
    if (typeof value[key] === 'boolean') {
      result[key] = value[key];
    }
  }
  return result;
}
