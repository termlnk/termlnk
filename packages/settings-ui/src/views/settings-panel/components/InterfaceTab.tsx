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
import { Card, CardContent, CardDescription, CardHeader, cn, Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList, Field, FieldContent, FieldGroup, FieldLabel, Input, Slider, Switch, useDependency } from '@termlnk/design';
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

const inputCls = 'tm:h-10 tm:px-3 tm:text-body';
const compactControlWidthCls = 'tm:w-[94px]';
const fontFamilyControlWidthCls = 'tm:w-[22rem] tm:max-w-full';
const horizontalFieldLabelCls = 'tm:min-w-0 tm:flex-1 tm:flex-col tm:items-start tm:gap-1 tm:text-fg';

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
    <FieldGroup className="tm:gap-5">
      <Card className="tm:gap-0 tm:py-0">
        <CardHeader className="tm:border-b tm:border-border tm:py-3">
          <h3 className="tm:text-body tm:font-semibold tm:text-fg">
            {localeService.t('settings-ui.interface.settings-title')}
          </h3>
        </CardHeader>
        <CardContent>
          <FieldGroup className="tm:my-4 tm:gap-4">
            <Field orientation="horizontal" className="tm:items-start">
              <FieldLabel htmlFor="ui-font-family" className={horizontalFieldLabelCls}>
                <span className="tm:text-body tm:font-normal">
                  {localeService.t('settings-ui.interface.font-family')}
                </span>
                <span className="tm:text-small tm:font-normal tm:text-fg-muted">
                  {localeService.t('settings-ui.interface.font-family-description')}
                </span>
              </FieldLabel>
              <FieldContent className="tm:flex-none tm:items-end">
                <div
                  ref={fontComboboxAnchorRef}
                  className={`
                    tm:relative
                    ${fontFamilyControlWidthCls}
                  `}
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
                      className="tm:h-10 tm:w-full"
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
              </FieldContent>
            </Field>

            <Field orientation="horizontal" className="tm:items-start">
              <FieldLabel htmlFor="ui-font-size" className={horizontalFieldLabelCls}>
                <span className="tm:text-body tm:font-normal">
                  {localeService.t('settings-ui.interface.font-size')}
                </span>
                <span className="tm:text-small tm:font-normal tm:text-fg-muted">
                  {localeService.t('settings-ui.interface.font-size-description')}
                </span>
              </FieldLabel>
              <FieldContent className="tm:flex-none tm:items-end">
                <Input
                  id="ui-font-size"
                  className={`
                    ${inputCls}
                    ${compactControlWidthCls}
                  `}
                  type="number"
                  min={UI_FONT_SIZE_MIN}
                  max={UI_FONT_SIZE_MAX}
                  value={fontSize}
                  onChange={(e) => updateFontSize(Number.parseInt(e.target.value, 10))}
                />
              </FieldContent>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card className="tm:gap-0 tm:py-0">
        <CardHeader
          className={cn('tm:py-3', {
            'tm:border-b tm:border-border tm:pb-3': transparencyConfig.enabled,
          })}
        >
          <div className="tm:flex tm:min-w-0 tm:flex-col tm:gap-1.5">
            <div className="tm:flex tm:items-start tm:justify-between tm:gap-4">
              <FieldLabel htmlFor="settings-transparency-enabled" className="tm:text-body tm:font-semibold tm:text-fg">
                {localeService.t('settings-ui.interface.transparency-enable')}
              </FieldLabel>
              <Switch
                id="settings-transparency-enabled"
                checked={transparencyConfig.enabled}
                onCheckedChange={(checked) => updateTransparencyConfig({ enabled: checked })}
              />
            </div>

            <CardDescription className="tm:text-small">
              {localeService.t('settings-ui.interface.transparency-enable-description')}
            </CardDescription>
          </div>
        </CardHeader>

        {transparencyConfig.enabled && (
          <CardContent>
            <FieldGroup className="tm:my-4 tm:gap-4">
              <Field orientation="horizontal">
                <FieldLabel
                  className={cn('tm:h-8 tm:w-28 tm:flex-none tm:shrink-0 tm:text-small/8')}
                >
                  {localeService.t('settings-ui.interface.transparency-opacity')}
                </FieldLabel>
                <FieldContent className="tm:items-end">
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
                </FieldContent>
              </Field>
            </FieldGroup>
          </CardContent>
        )}
      </Card>
    </FieldGroup>
  );
}
