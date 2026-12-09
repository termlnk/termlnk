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

import { LocaleType } from '../locale/locale.service';

/** Owned by the UI plugin; the contract lives in core so main-process hosts can read it too. */
export const UI_PLUGIN_CONFIG_KEY = 'ui.config';

export const DEFAULT_UI_FONT_FAMILY = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
export const DEFAULT_UI_FONT_SIZE = 14;
export const UI_FONT_SIZE_MIN = 10;
export const UI_FONT_SIZE_MAX = 32;

export const DEFAULT_DARK_THEME_NAME = 'termlnk-dark';
export const DEFAULT_LIGHT_THEME_NAME = 'termlnk-light';

export type ThemeMode = 'auto' | 'dark' | 'light';

/** Persisted sub-keys of UI_PLUGIN_CONFIG_KEY. */
export interface IUIConfigFields {
  /** `null` keeps the locale the host passed to Core. */
  locale: LocaleType | null;
  fontFamily: string;
  fontSize: number;
  themeMode: ThemeMode;
  darkThemeName: string;
  lightThemeName: string;
}

export type UIConfigField = keyof IUIConfigFields;

/** Theme preferences served unauthenticated to the boot path, so they must stay free of anything sensitive. */
export type IBootThemeConfig = Pick<IUIConfigFields, 'themeMode' | 'darkThemeName' | 'lightThemeName'>;

const LOCALES = new Set<unknown>(Object.values(LocaleType));
const THEME_MODES = new Set<unknown>(['auto', 'dark', 'light']);

function normalizeThemeName(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function normalizeFontSize(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_UI_FONT_SIZE;
  }
  return Math.min(UI_FONT_SIZE_MAX, Math.max(UI_FONT_SIZE_MIN, Math.round(value)));
}

type FieldNormalizers = { [K in UIConfigField]: (value: unknown) => IUIConfigFields[K] };

const UI_CONFIG_NORMALIZERS: FieldNormalizers = {
  locale: (value) => (LOCALES.has(value) ? value as LocaleType : null),
  fontFamily: (value) => (typeof value === 'string' ? value : DEFAULT_UI_FONT_FAMILY),
  fontSize: normalizeFontSize,
  themeMode: (value) => (THEME_MODES.has(value) ? value as ThemeMode : 'auto'),
  darkThemeName: (value) => normalizeThemeName(value, DEFAULT_DARK_THEME_NAME),
  lightThemeName: (value) => normalizeThemeName(value, DEFAULT_LIGHT_THEME_NAME),
};

export function normalizeUIConfigField<K extends UIConfigField>(field: K, value: unknown): IUIConfigFields[K] {
  return UI_CONFIG_NORMALIZERS[field](value);
}

export const DEFAULT_UI_CONFIG: Readonly<IUIConfigFields> = {
  locale: normalizeUIConfigField('locale', null),
  fontFamily: normalizeUIConfigField('fontFamily', null),
  fontSize: normalizeUIConfigField('fontSize', null),
  themeMode: normalizeUIConfigField('themeMode', null),
  darkThemeName: normalizeUIConfigField('darkThemeName', null),
  lightThemeName: normalizeUIConfigField('lightThemeName', null),
};
