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

import type { ThemeMode } from '@termlnk/core';
import type { ITheme } from '@termlnk/themes';
import { LocaleService } from '@termlnk/core';
import { SettingsPage, SettingsRow, SettingsSection, ToggleGroup, ToggleGroupItem, useDependency, useObservable } from '@termlnk/design';
import { ThemePicker } from '@termlnk/themes-ui';
import { IThemeModeService, IThemeRegistryService } from '@termlnk/ui';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useCallback, useMemo } from 'react';

export function ColorSchemeTab() {
  const themeModeService = useDependency(IThemeModeService);
  const themeRegistry = useDependency(IThemeRegistryService);
  const localeService = useDependency(LocaleService);

  const mode = useObservable<ThemeMode>(themeModeService.mode$, themeModeService.mode);
  const darkThemeName = useObservable<string>(themeModeService.darkThemeName$, themeModeService.darkThemeName);
  const lightThemeName = useObservable<string>(themeModeService.lightThemeName$, themeModeService.lightThemeName);

  const themes = useObservable(themeRegistry.themes$, themeRegistry.getAllThemes());

  const darkThemes = useMemo(() => themes.filter((t) => t.type === 'dark'), [themes]);
  const lightThemes = useMemo(() => themes.filter((t) => t.type === 'light'), [themes]);

  const darkTheme = useMemo<ITheme | null>(
    () => darkThemes.find((t) => t.name === darkThemeName) ?? null,
    [darkThemes, darkThemeName]
  );
  const lightTheme = useMemo<ITheme | null>(
    () => lightThemes.find((t) => t.name === lightThemeName) ?? null,
    [lightThemes, lightThemeName]
  );

  const handleModeChange = useCallback(
    (next: string): void => {
      if (next !== 'auto' && next !== 'dark' && next !== 'light') {
        return;
      }
      void themeModeService.setMode(next).catch(() => { /* surfaced via notification */ });
    },
    [themeModeService]
  );

  const handleDarkChange = useCallback(
    (theme: ITheme): void => {
      void themeModeService.setDarkTheme(theme.name).catch(() => { /* surfaced via notification */ });
    },
    [themeModeService]
  );

  const handleLightChange = useCallback(
    (theme: ITheme): void => {
      void themeModeService.setLightTheme(theme.name).catch(() => { /* surfaced via notification */ });
    },
    [themeModeService]
  );

  return (
    <SettingsPage>
      <SettingsSection>
        <SettingsRow
          label={localeService.t('settings-ui.color-scheme.mode-title')}
          description={localeService.t('settings-ui.color-scheme.mode-description')}
        >
          <ToggleGroup type="single" value={mode ?? 'auto'} onValueChange={handleModeChange}>
            <ToggleGroupItem value="auto">
              <Monitor />
              {localeService.t('settings-ui.color-scheme.mode-auto')}
            </ToggleGroupItem>
            <ToggleGroupItem value="light">
              <Sun />
              {localeService.t('settings-ui.color-scheme.mode-light')}
            </ToggleGroupItem>
            <ToggleGroupItem value="dark">
              <Moon />
              {localeService.t('settings-ui.color-scheme.mode-dark')}
            </ToggleGroupItem>
          </ToggleGroup>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        title={localeService.t('settings-ui.color-scheme.dark-theme-title')}
        description={localeService.t('settings-ui.color-scheme.dark-theme-description')}
      >
        <div className="tm:py-4">
          <ThemePicker
            themes={darkThemes}
            currentTheme={darkTheme}
            onThemeChange={handleDarkChange}
          />
        </div>
      </SettingsSection>

      <SettingsSection
        title={localeService.t('settings-ui.color-scheme.light-theme-title')}
        description={localeService.t('settings-ui.color-scheme.light-theme-description')}
      >
        <div className="tm:py-4">
          <ThemePicker
            themes={lightThemes}
            currentTheme={lightTheme}
            onThemeChange={handleLightChange}
          />
        </div>
      </SettingsSection>
    </SettingsPage>
  );
}
