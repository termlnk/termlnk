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

import { describe, expect, it } from 'vitest';
import { LocaleType } from '../locale/locale.service';
import { DEFAULT_DARK_THEME_NAME, DEFAULT_UI_FONT_SIZE, normalizeUIConfigField, UI_FONT_SIZE_MAX, UI_FONT_SIZE_MIN } from './ui-config';

describe('normalizeUIConfigField', () => {
  it('keeps known locales and maps anything else to null', () => {
    expect(normalizeUIConfigField('locale', LocaleType.ZH_CN)).toBe(LocaleType.ZH_CN);
    expect(normalizeUIConfigField('locale', 'xx')).toBeNull();
    expect(normalizeUIConfigField('locale', null)).toBeNull();
  });

  it('clamps and rounds the font size', () => {
    expect(normalizeUIConfigField('fontSize', 15.6)).toBe(16);
    expect(normalizeUIConfigField('fontSize', 1)).toBe(UI_FONT_SIZE_MIN);
    expect(normalizeUIConfigField('fontSize', 99)).toBe(UI_FONT_SIZE_MAX);
    expect(normalizeUIConfigField('fontSize', Number.NaN)).toBe(DEFAULT_UI_FONT_SIZE);
    expect(normalizeUIConfigField('fontSize', '16')).toBe(DEFAULT_UI_FONT_SIZE);
  });

  it('falls back for invalid theme preferences', () => {
    expect(normalizeUIConfigField('themeMode', 'dark')).toBe('dark');
    expect(normalizeUIConfigField('themeMode', 'sepia')).toBe('auto');
    expect(normalizeUIConfigField('darkThemeName', '')).toBe(DEFAULT_DARK_THEME_NAME);
    expect(normalizeUIConfigField('darkThemeName', 'nord')).toBe('nord');
  });
});
