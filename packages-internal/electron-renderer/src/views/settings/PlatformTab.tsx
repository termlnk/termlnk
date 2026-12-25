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

import type { IAppSettings } from '@termlnk/electron';
import { LocaleService } from '@termlnk/core';
import { SettingsPage, SettingsRow, SettingsSection, Switch, useDependency } from '@termlnk/design';
import { DEFAULT_APP_SETTINGS, IAppSettingsService } from '@termlnk/electron';
import { useConfigField } from '@termlnk/ui';

/** Desktop-only: registered by ElectronRendererPlugin, which the web shell never mounts. */
export function PlatformTab() {
  const localeService = useDependency(LocaleService);
  const appSettingsService = useDependency(IAppSettingsService);

  const [appSettings, setAppSettings] = useConfigField(appSettingsService, 'appSettings', DEFAULT_APP_SETTINGS.appSettings);
  const updateAppSettings = (updates: Partial<IAppSettings>) => setAppSettings({ ...appSettings, ...updates });

  return (
    <SettingsPage>
      <SettingsSection>
        <SettingsRow htmlFor="settings-tray-enabled" label={localeService.t('electron-renderer.platform-tab.tray-enable')} description={localeService.t('electron-renderer.platform-tab.tray-enable-description')}>
          <Switch
            id="settings-tray-enabled"
            checked={appSettings.trayEnabled}
            onCheckedChange={(checked) => updateAppSettings({ trayEnabled: checked })}
          />
        </SettingsRow>

        {appSettings.trayEnabled && (
          <>
            <SettingsRow
              htmlFor="settings-close-to-tray"
              label={localeService.t('electron-renderer.platform-tab.close-to-tray')}
              description={localeService.t('electron-renderer.platform-tab.close-to-tray-description')}
            >
              <Switch
                id="settings-close-to-tray"
                checked={appSettings.closeToTray}
                onCheckedChange={(checked) => updateAppSettings({ closeToTray: checked })}
              />
            </SettingsRow>
          </>
        )}
      </SettingsSection>

      <SettingsSection title={localeService.t('electron-renderer.platform-tab.startup-title')}>
        <SettingsRow
          htmlFor="settings-auto-launch"
          label={localeService.t('electron-renderer.platform-tab.auto-launch')}
          description={localeService.t('electron-renderer.platform-tab.auto-launch-description')}
        >
          <Switch
            id="settings-auto-launch"
            checked={appSettings.autoLaunchEnabled}
            onCheckedChange={(checked) => updateAppSettings({ autoLaunchEnabled: checked })}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection>
        <SettingsRow htmlFor="settings-keep-awake" label={localeService.t('electron-renderer.platform-tab.keep-awake-title')} description={localeService.t('electron-renderer.platform-tab.keep-awake-description')}>
          <Switch
            id="settings-keep-awake"
            checked={appSettings.keepAwakeWhileAgentActive}
            onCheckedChange={(checked) => updateAppSettings({ keepAwakeWhileAgentActive: checked })}
          />
        </SettingsRow>
      </SettingsSection>
    </SettingsPage>
  );
}
