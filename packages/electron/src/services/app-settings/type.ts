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

/** Persisted sub-keys of ELECTRON_PLUGIN_CONFIG_KEY. */
export interface IAppSettingsFields {
  appSettings: IAppSettings;
}

export type AppSettingsField = keyof IAppSettingsFields;

const APP_SETTINGS_FALLBACK: IAppSettings = {
  trayEnabled: true,
  closeToTray: true,
  autoLaunchEnabled: false,
  keepAwakeWhileAgentActive: false,
};

function normalizeAppSettings(value: Partial<IAppSettings> | null): IAppSettings {
  const result = { ...APP_SETTINGS_FALLBACK };
  if (!value) {
    return result;
  }
  for (const key of Object.keys(APP_SETTINGS_FALLBACK) as Array<keyof IAppSettings>) {
    if (typeof value[key] === 'boolean') {
      result[key] = value[key];
    }
  }
  return result;
}

type FieldNormalizers = { [K in AppSettingsField]: (value: never) => IAppSettingsFields[K] };

const APP_SETTINGS_NORMALIZERS: FieldNormalizers = {
  appSettings: normalizeAppSettings,
};

export function normalizeAppSettingsField<K extends AppSettingsField>(field: K, value: unknown): IAppSettingsFields[K] {
  const normalize = APP_SETTINGS_NORMALIZERS[field] as (value: unknown) => IAppSettingsFields[K];
  return normalize(value && typeof value === 'object' ? value : null);
}

export const DEFAULT_APP_SETTINGS: Readonly<IAppSettingsFields> = {
  appSettings: normalizeAppSettingsField('appSettings', null),
};
