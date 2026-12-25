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

import type { IWindowTransparencyConfig } from '@termlnk/terminal';
import { DEFAULT_UI_CONFIG, DEFAULT_UI_FONT_FAMILY, IUIConfigService, LocaleService, normalizeUIConfigField, UI_FONT_SIZE_MAX, UI_FONT_SIZE_MIN } from '@termlnk/core';
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList, Input, SettingsPage, SettingsRow, SettingsSection, Slider, Switch, useDependency } from '@termlnk/design';
import { DEFAULT_TERMINAL_CONFIG, ITerminalConfigService, WINDOW_TRANSPARENCY_OPACITY_MIN } from '@termlnk/terminal';
import { injectUIFontToDOM, useConfigField } from '@termlnk/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const DEFAULT_UI_FONT_FAMILIES = [
  'Inter',
  'Roboto',
  'Helvetica Neue',
  'Arial',
  'Segoe UI',
  'Noto Sans',
  'Open Sans',
  'Lato',
  'Source Sans 3',
  'PingFang SC',
  'Microsoft YaHei',
];

interface IFontMetadata {
  family?: string;
}

type LocalFontQuery = () => Promise<IFontMetadata[]>;

const OPACITY_MIN = WINDOW_TRANSPARENCY_OPACITY_MIN * 100;
const OPACITY_MAX = 100;

export function InterfaceTab() {
  const localeService = useDependency(LocaleService);
  const uiConfigService = useDependency(IUIConfigService);
  const terminalConfigService = useDependency(ITerminalConfigService);

  const [fontFamilies, setFontFamilies] = useState<string[]>(DEFAULT_UI_FONT_FAMILIES);
  const [fontFamily, setFontFamily] = useConfigField(uiConfigService, 'fontFamily', DEFAULT_UI_CONFIG.fontFamily);
  const [fontSize, setFontSize] = useConfigField(uiConfigService, 'fontSize', DEFAULT_UI_CONFIG.fontSize);
  const [transparencyConfig, setTransparencyConfig] = useConfigField(terminalConfigService, 'transparency', DEFAULT_TERMINAL_CONFIG.transparency);
  const fontComboboxAnchorRef = useRef<HTMLDivElement | null>(null);

  const resolvedFontFamilies = useMemo(() => {
    const merged = [...DEFAULT_UI_FONT_FAMILIES, ...fontFamilies, fontFamily];
    const sorted = [...new Set(merged.filter((item) => item.length > 0 && item !== DEFAULT_UI_FONT_FAMILY))]
      .sort((a, b) => a.localeCompare(b));
    return [DEFAULT_UI_FONT_FAMILY, ...sorted];
  }, [fontFamilies, fontFamily]);

  const updateFontFamily = useCallback((next: string) => {
    setFontFamily(next);
    injectUIFontToDOM(next, fontSize);
  }, [fontSize, setFontFamily]);

  const updateFontSize = useCallback((value: number) => {
    const next = normalizeUIConfigField('fontSize', value);
    setFontSize(next);
    injectUIFontToDOM(fontFamily, next);
  }, [fontFamily, setFontSize]);

  const updateTransparencyConfig = useCallback(
    (updates: Partial<IWindowTransparencyConfig>) => setTransparencyConfig({ ...transparencyConfig, ...updates }),
    [transparencyConfig, setTransparencyConfig]
  );

  useEffect(() => {
    let active = true;
    const loadFonts = async () => {
      const queryLocalFonts = (window as Window & { queryLocalFonts?: LocalFontQuery }).queryLocalFonts;
      if (!queryLocalFonts) {
        return;
      }
      try {
        const fonts = await queryLocalFonts();
        if (!active) {
          return;
        }
        const families = fonts
          .map((f) => f.family)
          .filter((f): f is string => typeof f === 'string' && f.length > 0);
        if (families.length > 0) {
          setFontFamilies([...new Set(families)]);
        }
      } catch {
        if (active) {
          setFontFamilies(DEFAULT_UI_FONT_FAMILIES);
        }
      }
    };
    loadFonts();
    return () => {
      active = false;
    };
  }, []);

  return (
    <SettingsPage>
      <SettingsSection title={localeService.t('settings-ui.interface.settings-title')}>
        <SettingsRow
          htmlFor="ui-font-family"
          label={localeService.t('settings-ui.interface.font-family')}
          description={localeService.t('settings-ui.interface.font-family-description')}
        >
          <div
            ref={fontComboboxAnchorRef}
            className="tm:relative tm:w-88 tm:max-w-full"
          >
            <Combobox
              value={fontFamily}
              items={resolvedFontFamilies}
              onValueChange={(value) => {
                if (value == null) {
                  return;
                }
                updateFontFamily(value);
              }}
            >
              <ComboboxInput
                id="ui-font-family"
                className="tm:w-full"
                placeholder={localeService.t('settings-ui.interface.font-family-placeholder')}
              />
              <ComboboxContent
                anchor={fontComboboxAnchorRef}
              >
                <ComboboxEmpty>
                  {localeService.t('settings-ui.interface.font-family-empty')}
                </ComboboxEmpty>
                <ComboboxList className="tm:max-h-72">
                  {(family: string) => (
                    <ComboboxItem key={family} value={family}>
                      {family === DEFAULT_UI_FONT_FAMILY
                        ? localeService.t('settings-ui.interface.font-family-default')
                        : family}
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
        </SettingsRow>

        <SettingsRow
          htmlFor="ui-font-size"
          label={localeService.t('settings-ui.interface.font-size')}
          description={localeService.t('settings-ui.interface.font-size-description')}
        >
          <Input
            id="ui-font-size"
            className="tm:w-23.5"
            type="number"
            min={UI_FONT_SIZE_MIN}
            max={UI_FONT_SIZE_MAX}
            value={fontSize}
            onChange={(e) => updateFontSize(Number.parseInt(e.target.value, 10))}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection>
        <SettingsRow htmlFor="settings-transparency-enabled" label={localeService.t('settings-ui.interface.transparency-enable')} description={localeService.t('settings-ui.interface.transparency-enable-description')}>
          <Switch
            id="settings-transparency-enabled"
            checked={transparencyConfig.enabled}
            onCheckedChange={(checked) => updateTransparencyConfig({ enabled: checked })}
          />
        </SettingsRow>

        {transparencyConfig.enabled && (
          <>
            <SettingsRow label={localeService.t('settings-ui.interface.transparency-opacity')}>
              <div className="tm:flex tm:w-48 tm:items-center tm:gap-3">
                <Slider
                  min={OPACITY_MIN}
                  max={OPACITY_MAX}
                  step={1}
                  value={[Math.round(transparencyConfig.opacity * 100)]}
                  onValueChange={(value) => {
                    const percent = Array.isArray(value) ? value[0] : value;
                    updateTransparencyConfig({ opacity: percent / 100 });
                  }}
                  className="tm:flex-1"
                />
                <span className="tm:w-10 tm:text-right tm:text-small tm:text-fg-subtle tm:tabular-nums">
                  {Math.round(transparencyConfig.opacity * 100)}
                  %
                </span>
              </div>
            </SettingsRow>
          </>
        )}
      </SettingsSection>
    </SettingsPage>
  );
}
