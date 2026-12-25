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

import { IUIConfigService, LocaleService, LocaleType } from '@termlnk/core';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SettingsPage, SettingsRow, SettingsSection, useDependency } from '@termlnk/design';
import { useCallback, useState } from 'react';

export function AppearanceTab() {
  const localeService = useDependency(LocaleService);
  const uiConfigService = useDependency(IUIConfigService);

  const [currentLocale, setCurrentLocale] = useState<string>(localeService.getCurrentLocale());

  const handleLocaleChange = useCallback(
    (value: string) => {
      setCurrentLocale(value);
      localeService.setLocale(value as LocaleType);
      void uiConfigService.set('locale', value as LocaleType);
    },
    [localeService, uiConfigService]
  );

  return (
    <SettingsPage>
      <SettingsSection title={localeService.t('settings-ui.appearance.language-settings-title')}>
        <SettingsRow htmlFor="settings-language" label={localeService.t('settings-ui.appearance.language')}>
          <Select value={currentLocale} onValueChange={handleLocaleChange}>
            <SelectTrigger id="settings-language" className="tm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={LocaleType.ZH_CN}>中文（简体）</SelectItem>
              <SelectItem value={LocaleType.ZH_TW}>中文（繁體）</SelectItem>
              <SelectItem value={LocaleType.EN_US}>English</SelectItem>
              <SelectItem value={LocaleType.JA_JP}>日本語</SelectItem>
              <SelectItem value={LocaleType.KO_KR}>한국어</SelectItem>
            </SelectContent>
          </Select>
        </SettingsRow>
      </SettingsSection>
    </SettingsPage>
  );
}
