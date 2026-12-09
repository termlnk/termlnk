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

import type { ITheme } from '@termlnk/themes';
import { LocaleService } from '@termlnk/core';
import { cn, useDependency } from '@termlnk/design';
import { ThemeCard } from './theme-card';

export interface IThemePickerProps {
  themes: ITheme[];
  currentTheme?: ITheme | null;
  onThemeChange?: (theme: ITheme) => void;
  className?: string;
}

export function ThemePicker(props: IThemePickerProps) {
  const {
    themes,
    currentTheme,
    onThemeChange,
    className = '',
  } = props;
  const localeService = useDependency(LocaleService);

  return (
    <div className={cn('tm:flex tm:flex-col tm:gap-4', className)}>
      <div className="tm:grid tm:grid-cols-4 tm:gap-3">
        {themes.map((theme) => (
          <ThemeCard
            key={theme.name}
            theme={theme}
            isSelected={currentTheme?.name === theme.name}
            onClick={() => onThemeChange?.(theme)}
          />
        ))}
      </div>

      {themes.length === 0 && (
        <div className="tm:py-8 tm:text-center tm:text-fg-subtle">
          {localeService.t('themes-ui.themePicker.noResults')}
        </div>
      )}
    </div>
  );
}
