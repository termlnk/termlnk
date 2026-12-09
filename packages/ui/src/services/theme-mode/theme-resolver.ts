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

import type { IBootThemeConfig, ITheme, ThemeMode } from '@termlnk/core';
import type { OSColorScheme } from '../color-scheme/color-scheme.service';
import { DEFAULT_UI_CONFIG } from '@termlnk/core';
import { termlnkDark, termlnkLight, THEME_MAP } from '@termlnk/themes';
import { readOSColorScheme } from '../color-scheme/color-scheme.service';

/** Callers must translate the name back to an ITheme via IThemeRegistryService. */
export function resolveEffectiveThemeName(
  mode: ThemeMode,
  scheme: OSColorScheme,
  darkThemeName: string,
  lightThemeName: string
): string {
  if (mode === 'dark') {
    return darkThemeName;
  }
  if (mode === 'light') {
    return lightThemeName;
  }
  return scheme === 'dark' ? darkThemeName : lightThemeName;
}

/**
 * Picks the theme to seed Core with before any plugin starts, avoiding a default-theme flash.
 * Only built-in themes are resolvable here; ThemeModeService later swaps to an extension theme if a slot points there.
 */
export function resolveBootTheme(config: IBootThemeConfig | null): ITheme {
  const scheme = readOSColorScheme();
  const effectiveName = resolveEffectiveThemeName(
    config?.themeMode ?? DEFAULT_UI_CONFIG.themeMode,
    scheme,
    config?.darkThemeName ?? DEFAULT_UI_CONFIG.darkThemeName,
    config?.lightThemeName ?? DEFAULT_UI_CONFIG.lightThemeName
  );

  return THEME_MAP.get(effectiveName) ?? (scheme === 'dark' ? termlnkDark : termlnkLight);
}
