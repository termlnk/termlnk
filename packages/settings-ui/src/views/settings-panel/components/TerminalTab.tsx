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

import type { IProviderGroup, ITerminalSuggestConfig } from '@termlnk/agent';
import type { CursorStyle, ILocalTerminalConfig, ILocalTerminalShellOption, IShellIntegrationConfig, ITerminalAppearanceConfig, LocalTerminalShell, ShiftEnterBehavior, TerminalIdentity, TerminalRendererEngine } from '@termlnk/terminal';
import type { ReactElement } from 'react';
import { DEFAULT_AGENT_SETTINGS, IAgentSettingsService } from '@termlnk/agent';
import { LocaleService } from '@termlnk/core';
import { Card, CardContent, CardHeader, cn, Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList, Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch, useDependency, useObservable } from '@termlnk/design';
import { IProviderConfigService } from '@termlnk/rpc-client';
import { createMissingShellOption, DEFAULT_FONT_FAMILY, DEFAULT_FONT_SIZE, DEFAULT_LETTER_SPACING, DEFAULT_PERSISTENCE_SCROLLBACK, DEFAULT_TERMINAL_CONFIG, IPTYService, ITerminalConfigService, PERSISTENCE_SCROLLBACK_MAX, PERSISTENCE_SCROLLBACK_MIN, TERMINAL_FONT_SIZE_MAX, TERMINAL_FONT_SIZE_MIN, TERMINAL_IDENTITIES, TERMINAL_LETTER_SPACING_MAX, TERMINAL_LETTER_SPACING_MIN } from '@termlnk/terminal';
import { useConfigField } from '@termlnk/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_TERMINAL_FONT_FAMILIES } from '../../../config/config';

interface IFontMetadata {
  family?: string;
}

type LocalFontQuery = () => Promise<IFontMetadata[]>;

const DEFAULT_INLINE_SUGGEST_MODEL_SENTINEL = '__termlnk_inline_suggest_default__';

interface IInlineSuggestModelItem {
  value: string;
  label: string;
}

interface IInlineSuggestModelComboboxProps {
  value: string | null;
  onChange: (modelId: string | null) => void;
}

function compareInlineSuggestModelItems(a: IInlineSuggestModelItem, b: IInlineSuggestModelItem): boolean {
  return a.value === b.value;
}

function InlineSuggestModelCombobox(props: IInlineSuggestModelComboboxProps): ReactElement {
  const { value, onChange } = props;
  const localeService = useDependency(LocaleService);
  const providerConfigService = useDependency(IProviderConfigService);
  const providers = useObservable(providerConfigService.providers$, [] as IProviderGroup[]);
  const anchorRef = useRef<HTMLDivElement | null>(null);

  const defaultLabel = localeService.t('settings-ui.terminal.inline-suggest-model-default');

  const items = useMemo<IInlineSuggestModelItem[]>(() => {
    const result: IInlineSuggestModelItem[] = [
      { value: DEFAULT_INLINE_SUGGEST_MODEL_SENTINEL, label: defaultLabel },
    ];

    for (const provider of providers) {
      if (!provider.enabled) {
        continue;
      }
      for (const model of provider.models) {
        if (!model.enabled) {
          continue;
        }
        result.push({
          value: model.id,
          label: `${provider.name} · ${model.name}`,
        });
      }
    }

    // Surface stale ids as raw entries so a removed/disabled selection does
    // not silently revert to "use default" on next render.
    if (value && !result.some((item) => item.value === value)) {
      result.push({ value, label: value });
    }

    return result;
  }, [providers, defaultLabel, value]);

  const selectedItem = useMemo<IInlineSuggestModelItem | null>(() => {
    const lookupValue = value ?? DEFAULT_INLINE_SUGGEST_MODEL_SENTINEL;
    return items.find((item) => item.value === lookupValue) ?? null;
  }, [items, value]);

  const handleValueChange = useCallback((next: IInlineSuggestModelItem | null) => {
    if (!next || next.value === DEFAULT_INLINE_SUGGEST_MODEL_SENTINEL) {
      onChange(null);
      return;
    }
    onChange(next.value);
  }, [onChange]);

  return (
    <div ref={anchorRef} className="tm:relative tm:w-full">
      <Combobox
        items={items}
        value={selectedItem}
        onValueChange={handleValueChange}
        isItemEqualToValue={compareInlineSuggestModelItems}
      >
        <ComboboxInput
          className="tm:h-9 tm:w-full"
          placeholder={defaultLabel}
        />
        <ComboboxContent anchor={anchorRef}>
          <ComboboxEmpty>
            {localeService.t('settings-ui.terminal.inline-suggest-model-empty')}
          </ComboboxEmpty>
          <ComboboxList className="tm:max-h-72">
            {(item: IInlineSuggestModelItem) => (
              <ComboboxItem key={item.value} value={item}>
                {item.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  );
}

export function TerminalTab(): ReactElement {
  const localeService = useDependency(LocaleService);
  const terminalConfigService = useDependency(ITerminalConfigService);
  const agentSettingsService = useDependency(IAgentSettingsService);
  const ptyService = useDependency(IPTYService);

  const [fontFamilies, setFontFamilies] = useState<string[]>(DEFAULT_TERMINAL_FONT_FAMILIES);
  const [availableLocalTerminalShellOptions, setAvailableLocalTerminalShellOptions] = useState<ILocalTerminalShellOption[]>([]);
  const [localTerminalSettings, setLocalTerminalSettings] = useConfigField(terminalConfigService, 'localTerminal', DEFAULT_TERMINAL_CONFIG.localTerminal);
  const [terminalSettings, setTerminalSettings] = useConfigField(terminalConfigService, 'appearance', DEFAULT_TERMINAL_CONFIG.appearance);
  const [shellIntegrationConfig, setShellIntegrationConfig] = useConfigField(terminalConfigService, 'shellIntegration', DEFAULT_TERMINAL_CONFIG.shellIntegration);
  const [identityConfig, setIdentityConfig] = useConfigField(terminalConfigService, 'identity', DEFAULT_TERMINAL_CONFIG.identity);
  const [inputConfig, setInputConfig] = useConfigField(terminalConfigService, 'input', DEFAULT_TERMINAL_CONFIG.input);
  const [suggestConfig, setSuggestConfig] = useConfigField(agentSettingsService, 'terminalSuggest', DEFAULT_AGENT_SETTINGS.terminalSuggest);
  const fontComboboxAnchorRef = useRef<HTMLDivElement | null>(null);

  const resolvedFontFamilies = useMemo(() => {
    const merged = [
      ...DEFAULT_TERMINAL_FONT_FAMILIES,
      ...fontFamilies,
      terminalSettings.fontFamily,
    ];
    const sorted = [...new Set(merged.filter((item) => item.length > 0 && item !== DEFAULT_FONT_FAMILY))]
      .sort((a, b) => a.localeCompare(b));
    return [DEFAULT_FONT_FAMILY, ...sorted];
  }, [fontFamilies, terminalSettings.fontFamily]);

  const localTerminalShellOptions = useMemo(() => {
    const options: ILocalTerminalShellOption[] = [
      {
        value: 'system',
        label: localeService.t('settings-ui.terminal.default-shell-system'),
      },
      ...availableLocalTerminalShellOptions,
    ];

    if (!options.some((option) => option.value === localTerminalSettings.defaultShell)) {
      options.push(createMissingShellOption(
        localTerminalSettings.defaultShell,
        localeService.t('settings-ui.terminal.default-shell-system'),
        localeService.t('settings-ui.terminal.default-shell-powershell'),
        localeService.t('settings-ui.terminal.default-shell-command-prompt')
      ));
    }

    return options;
  }, [availableLocalTerminalShellOptions, localTerminalSettings.defaultShell, localeService]);

  const updateLocalTerminalSettings = useCallback(
    (updates: Partial<ILocalTerminalConfig>) => setLocalTerminalSettings({ ...localTerminalSettings, ...updates }),
    [localTerminalSettings, setLocalTerminalSettings]
  );

  const updateTerminalSettings = useCallback(
    (updates: Partial<ITerminalAppearanceConfig>) => setTerminalSettings({ ...terminalSettings, ...updates }),
    [terminalSettings, setTerminalSettings]
  );

  const updateShellIntegrationSsh = useCallback(
    (patch: Partial<IShellIntegrationConfig['ssh']>) => setShellIntegrationConfig({
      ...shellIntegrationConfig,
      ssh: { ...shellIntegrationConfig.ssh, ...patch },
    }),
    [shellIntegrationConfig, setShellIntegrationConfig]
  );

  const updateShiftEnter = useCallback(
    (shiftEnter: ShiftEnterBehavior) => setInputConfig({ ...inputConfig, shiftEnter }),
    [inputConfig, setInputConfig]
  );

  const updateIdentity = useCallback(
    (identity: TerminalIdentity) => setIdentityConfig({ ...identityConfig, identity }),
    [identityConfig, setIdentityConfig]
  );

  const updateSuggestConfig = useCallback(
    (patch: Partial<ITerminalSuggestConfig>) => setSuggestConfig({ ...suggestConfig, ...patch }),
    [suggestConfig, setSuggestConfig]
  );

  useEffect(() => {
    let active = true;

    const loadLocalTerminalShellOptions = async () => {
      try {
        const options = await ptyService.getLocalTerminalShellOptions();
        if (!active) {
          return;
        }
        setAvailableLocalTerminalShellOptions(options);
      } catch {
        if (active) {
          setAvailableLocalTerminalShellOptions([]);
        }
      }
    };

    loadLocalTerminalShellOptions();

    return () => {
      active = false;
    };
  }, [ptyService]);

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
          .map((font) => font.family)
          .filter((family): family is string => typeof family === 'string' && family.length > 0);

        if (families.length === 0) {
          setFontFamilies(DEFAULT_TERMINAL_FONT_FAMILIES);
          return;
        }

        setFontFamilies([...new Set(families)]);
      } catch {
        if (active) {
          setFontFamilies(DEFAULT_TERMINAL_FONT_FAMILIES);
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
            {localeService.t('settings-ui.terminal.local-terminal-title')}
          </h3>
        </CardHeader>
        <CardContent>
          <FieldGroup className="tm:my-4 tm:gap-4">
            <Field orientation="horizontal" className="tm:items-start">
              <FieldLabel
                htmlFor="terminal-default-shell"
                className={cn('tm:min-w-0 tm:flex-1 tm:flex-col tm:items-start tm:gap-1 tm:text-fg')}
              >
                <span className="tm:text-body tm:font-normal">
                  {localeService.t('settings-ui.terminal.default-shell')}
                </span>
                <span className="tm:text-small tm:font-normal tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.default-shell-description')}
                </span>
              </FieldLabel>
              <FieldContent className="tm:flex-none tm:items-end">
                <Select
                  value={localTerminalSettings.defaultShell}
                  onValueChange={(value: LocalTerminalShell) => updateLocalTerminalSettings({ defaultShell: value })}
                >
                  <SelectTrigger id="terminal-default-shell" className={cn('tm:w-48')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {localTerminalShellOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card className="tm:gap-0 tm:py-0">
        <CardHeader className="tm:border-b tm:border-border tm:py-3">
          <h3 className="tm:text-body tm:font-semibold tm:text-fg">
            {localeService.t('settings-ui.terminal.settings-title')}
          </h3>
        </CardHeader>
        <CardContent>
          <FieldGroup className="tm:my-4 tm:gap-4">
            <Field orientation="horizontal" className="tm:items-start">
              <FieldLabel
                htmlFor="terminal-font-family"
                className={cn('tm:min-w-0 tm:flex-1 tm:flex-col tm:items-start tm:gap-1 tm:text-fg')}
              >
                <span className="tm:text-body tm:font-normal">
                  {localeService.t('settings-ui.terminal.font-family')}
                </span>
                <span className="tm:text-small tm:font-normal tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.font-family-description')}
                </span>
              </FieldLabel>
              <FieldContent className="tm:flex-none tm:items-end">
                <div
                  ref={fontComboboxAnchorRef}
                  className={cn('tm:relative tm:w-88 tm:max-w-full')}
                >
                  <Combobox
                    value={terminalSettings.fontFamily}
                    items={resolvedFontFamilies}
                    onValueChange={(value) => {
                      if (!value) {
                        return;
                      }
                      updateTerminalSettings({ fontFamily: value });
                    }}
                  >
                    <ComboboxInput
                      id="terminal-font-family"
                      className="tm:h-10 tm:w-full"
                      placeholder={localeService.t('settings-ui.terminal.font-family-placeholder')}
                    />
                    <ComboboxContent
                      anchor={fontComboboxAnchorRef}
                    >
                      <ComboboxEmpty>
                        {localeService.t('settings-ui.terminal.font-family-empty')}
                      </ComboboxEmpty>
                      <ComboboxList className="tm:max-h-72">
                        {(family: string) => (
                          <ComboboxItem key={family} value={family}>
                            {family === DEFAULT_FONT_FAMILY
                              ? localeService.t('settings-ui.terminal.font-family-default')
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
              <FieldLabel
                htmlFor="terminal-font-size"
                className={cn('tm:min-w-0 tm:flex-1 tm:flex-col tm:items-start tm:gap-1 tm:text-fg')}
              >
                <span className="tm:text-body tm:font-normal">
                  {localeService.t('settings-ui.terminal.font-size')}
                </span>
                <span className="tm:text-small tm:font-normal tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.font-size-description')}
                </span>
              </FieldLabel>
              <FieldContent className="tm:flex-none tm:items-end">
                <Input
                  id="terminal-font-size"
                  className={cn('tm:h-10 tm:w-23.5 tm:px-3 tm:text-body')}
                  type="number"
                  min={TERMINAL_FONT_SIZE_MIN}
                  max={TERMINAL_FONT_SIZE_MAX}
                  value={terminalSettings.fontSize}
                  onChange={(e) => {
                    const next = Number.parseInt(e.target.value, 10);
                    updateTerminalSettings({
                      fontSize: Number.isNaN(next) ? DEFAULT_FONT_SIZE : next,
                    });
                  }}
                />
              </FieldContent>
            </Field>

            <Field orientation="horizontal" className="tm:items-start">
              <FieldLabel
                htmlFor="terminal-letter-spacing"
                className={cn('tm:min-w-0 tm:flex-1 tm:flex-col tm:items-start tm:gap-1 tm:text-fg')}
              >
                <span className="tm:text-body tm:font-normal">
                  {localeService.t('settings-ui.terminal.letter-spacing')}
                </span>
                <span className="tm:text-small tm:font-normal tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.letter-spacing-description')}
                </span>
              </FieldLabel>
              <FieldContent className="tm:flex-none tm:items-end">
                <Input
                  id="terminal-letter-spacing"
                  className={cn('tm:h-10 tm:w-23.5 tm:px-3 tm:text-body')}
                  type="number"
                  min={TERMINAL_LETTER_SPACING_MIN}
                  max={TERMINAL_LETTER_SPACING_MAX}
                  value={terminalSettings.letterSpacing}
                  onChange={(e) => {
                    const next = Number.parseInt(e.target.value, 10);
                    updateTerminalSettings({
                      letterSpacing: Number.isNaN(next) ? DEFAULT_LETTER_SPACING : next,
                    });
                  }}
                />
              </FieldContent>
            </Field>

            <Field orientation="horizontal" className="tm:items-start">
              <FieldLabel
                htmlFor="terminal-cursor-style"
                className={cn('tm:min-w-0 tm:flex-1 tm:flex-col tm:items-start tm:gap-1 tm:text-fg')}
              >
                <span className="tm:text-body tm:font-normal">
                  {localeService.t('settings-ui.terminal.cursor-style')}
                </span>
                <span className="tm:text-small tm:font-normal tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.cursor-style-description')}
                </span>
              </FieldLabel>
              <FieldContent className="tm:flex-none tm:items-end">
                <Select
                  value={terminalSettings.cursorStyle}
                  onValueChange={(value: CursorStyle) => updateTerminalSettings({ cursorStyle: value })}
                >
                  <SelectTrigger id="terminal-cursor-style" className={cn('tm:w-23.5')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bar">
                      {localeService.t('settings-ui.terminal.cursor-style-bar')}
                    </SelectItem>
                    <SelectItem value="block">
                      {localeService.t('settings-ui.terminal.cursor-style-block')}
                    </SelectItem>
                    <SelectItem value="underline">
                      {localeService.t('settings-ui.terminal.cursor-style-underline')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>

            <div className="tm:flex tm:items-start tm:justify-between tm:gap-4">
              <div className="tm:min-w-0">
                <p className="tm:text-body tm:font-normal tm:text-fg">
                  {localeService.t('settings-ui.terminal.cursor-blink')}
                </p>
                <p className="tm:mt-1 tm:text-small tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.cursor-blink-description')}
                </p>
              </div>
              <Switch
                checked={terminalSettings.cursorBlink}
                onCheckedChange={(checked) => updateTerminalSettings({ cursorBlink: checked })}
              />
            </div>

            <Field orientation="horizontal" className="tm:items-start">
              <FieldLabel
                htmlFor="terminal-renderer-engine"
                className={cn('tm:min-w-0 tm:flex-1 tm:flex-col tm:items-start tm:gap-1 tm:text-fg')}
              >
                <span className="tm:text-body tm:font-normal">
                  {localeService.t('settings-ui.terminal.renderer-engine')}
                </span>
                <span className="tm:text-small tm:font-normal tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.renderer-engine-description')}
                </span>
              </FieldLabel>
              <FieldContent className="tm:flex-none tm:items-end">
                <Select
                  value={terminalSettings.rendererEngine}
                  onValueChange={(value: string) => updateTerminalSettings({ rendererEngine: value as TerminalRendererEngine })}
                >
                  <SelectTrigger id="terminal-renderer-engine" className={cn('tm:w-23.5')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dom">
                      {localeService.t('settings-ui.terminal.renderer-engine-dom')}
                    </SelectItem>
                    <SelectItem value="webgl">
                      {localeService.t('settings-ui.terminal.renderer-engine-webgl')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>

            <div className="tm:flex tm:items-start tm:justify-between tm:gap-4">
              <div className="tm:min-w-0">
                <p className="tm:text-body tm:font-normal tm:text-fg">
                  {localeService.t('settings-ui.terminal.ctrl-or-meta-open-link')}
                </p>
                <p className="tm:mt-1 tm:text-small tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.ctrl-or-meta-open-link-description')}
                </p>
              </div>
              <Switch
                checked={terminalSettings.ctrlOrMetaOpenTerminalLink}
                onCheckedChange={(checked) => updateTerminalSettings({ ctrlOrMetaOpenTerminalLink: checked })}
              />
            </div>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card className="tm:gap-0 tm:py-0">
        <CardHeader className="tm:border-b tm:border-border tm:py-3">
          <h3 className="tm:text-body tm:font-semibold tm:text-fg">
            {localeService.t('settings-ui.terminal.shell-integration-title')}
          </h3>
        </CardHeader>
        <CardContent>
          <FieldGroup className="tm:my-4 tm:gap-4">
            <div className="tm:flex tm:items-start tm:justify-between tm:gap-4">
              <div className="tm:min-w-0">
                <p className="tm:text-body tm:font-normal tm:text-fg">
                  {localeService.t('settings-ui.terminal.shell-integration-auto-inject')}
                </p>
                <p className="tm:mt-1 tm:text-small tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.shell-integration-auto-inject-description')}
                </p>
              </div>
              <Switch
                checked={shellIntegrationConfig.ssh.autoInject}
                onCheckedChange={(checked) => updateShellIntegrationSsh({ autoInject: checked })}
              />
            </div>

            <div className="tm:flex tm:items-start tm:justify-between tm:gap-4">
              <div className="tm:min-w-0">
                <p className="tm:text-body tm:font-normal tm:text-fg">
                  {localeService.t('settings-ui.terminal.shell-integration-heuristic')}
                </p>
                <p className="tm:mt-1 tm:text-small tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.shell-integration-heuristic-description')}
                </p>
              </div>
              <Switch
                checked={shellIntegrationConfig.ssh.fallbackHeuristic}
                onCheckedChange={(checked) => updateShellIntegrationSsh({ fallbackHeuristic: checked })}
              />
            </div>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card className="tm:gap-0 tm:py-0">
        <CardHeader className="tm:border-b tm:border-border tm:py-3">
          <h3 className="tm:text-body tm:font-semibold tm:text-fg">
            {localeService.t('settings-ui.terminal.identity-title')}
          </h3>
        </CardHeader>
        <CardContent>
          <FieldGroup className="tm:my-4 tm:gap-4">
            <Field orientation="horizontal" className="tm:items-start">
              <FieldLabel
                htmlFor="terminal-identity"
                className={cn('tm:min-w-0 tm:flex-1 tm:flex-col tm:items-start tm:gap-1 tm:text-fg')}
              >
                <span className="tm:text-body tm:font-normal">
                  {localeService.t('settings-ui.terminal.identity')}
                </span>
                <span className="tm:text-small tm:font-normal tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.identity-description')}
                </span>
              </FieldLabel>
              <FieldContent className="tm:flex-none tm:items-end">
                <Select
                  value={identityConfig.identity}
                  onValueChange={(value: string) => updateIdentity(value as TerminalIdentity)}
                >
                  <SelectTrigger id="terminal-identity" className={cn('tm:w-36')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TERMINAL_IDENTITIES.map((value) => (
                      <SelectItem key={value} value={value}>
                        {localeService.t(`settings-ui.terminal.identity-option-${value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card className="tm:gap-0 tm:py-0">
        <CardHeader className="tm:border-b tm:border-border tm:py-3">
          <h3 className="tm:text-body tm:font-semibold tm:text-fg">
            {localeService.t('settings-ui.terminal.keyboard-title')}
          </h3>
        </CardHeader>
        <CardContent>
          <FieldGroup className="tm:my-4 tm:gap-4">
            <Field orientation="horizontal" className="tm:items-start">
              <FieldLabel
                htmlFor="terminal-shift-enter"
                className={cn('tm:min-w-0 tm:flex-1 tm:flex-col tm:items-start tm:gap-1 tm:text-fg')}
              >
                <span className="tm:text-body tm:font-normal">
                  {localeService.t('settings-ui.terminal.shift-enter')}
                </span>
                <span className="tm:text-small tm:font-normal tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.shift-enter-description')}
                </span>
              </FieldLabel>
              <FieldContent className="tm:flex-none tm:items-end">
                <Select
                  value={inputConfig.shiftEnter}
                  onValueChange={(value: string) => updateShiftEnter(value as ShiftEnterBehavior)}
                >
                  <SelectTrigger id="terminal-shift-enter" className={cn('tm:w-36')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="lf">
                      {localeService.t('settings-ui.terminal.shift-enter-lf')}
                    </SelectItem>
                    <SelectItem value="crlf">
                      {localeService.t('settings-ui.terminal.shift-enter-crlf')}
                    </SelectItem>
                    <SelectItem value="protocol">
                      {localeService.t('settings-ui.terminal.shift-enter-protocol')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card className="tm:gap-0 tm:py-0">
        <CardHeader className="tm:border-b tm:border-border tm:py-3">
          <h3 className="tm:text-body tm:font-semibold tm:text-fg">
            {localeService.t('settings-ui.terminal.inline-suggest-title')}
          </h3>
        </CardHeader>
        <CardContent>
          <FieldGroup className="tm:my-4 tm:gap-4">
            <div className="tm:flex tm:items-start tm:justify-between tm:gap-4">
              <div className="tm:min-w-0">
                <p className="tm:text-body tm:font-normal tm:text-fg">
                  {localeService.t('settings-ui.terminal.inline-suggest-enabled')}
                </p>
                <p className="tm:mt-1 tm:text-small tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.inline-suggest-enabled-description')}
                </p>
              </div>
              <Switch
                checked={suggestConfig.enabled}
                onCheckedChange={(checked) => updateSuggestConfig({ enabled: checked })}
              />
            </div>

            <div className="tm:flex tm:items-start tm:justify-between tm:gap-4">
              <div className="tm:min-w-0">
                <p className="tm:text-body tm:font-normal tm:text-fg">
                  {localeService.t('settings-ui.terminal.inline-suggest-nl')}
                </p>
                <p className="tm:mt-1 tm:text-small tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.inline-suggest-nl-description')}
                </p>
              </div>
              <Switch
                checked={suggestConfig.enabled && suggestConfig.naturalLanguageEnabled}
                disabled={!suggestConfig.enabled}
                onCheckedChange={(checked) => updateSuggestConfig({ naturalLanguageEnabled: checked })}
              />
            </div>

            <div className="tm:flex tm:items-start tm:justify-between tm:gap-4">
              <div className="tm:min-w-0">
                <p className="tm:text-body tm:font-normal tm:text-fg">
                  {localeService.t('settings-ui.terminal.inline-suggest-error')}
                </p>
                <p className="tm:mt-1 tm:text-small tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.inline-suggest-error-description')}
                </p>
              </div>
              <Switch
                checked={suggestConfig.enabled && suggestConfig.errorAutoSuggest}
                disabled={!suggestConfig.enabled}
                onCheckedChange={(checked) => updateSuggestConfig({ errorAutoSuggest: checked })}
              />
            </div>

            {suggestConfig.enabled && (suggestConfig.naturalLanguageEnabled || suggestConfig.errorAutoSuggest) && (
              <Field orientation="horizontal" className="tm:items-start">
                <FieldLabel
                  className={cn('tm:min-w-0 tm:flex-1 tm:flex-col tm:items-start tm:gap-1 tm:text-fg')}
                >
                  <span className="tm:text-body tm:font-normal">
                    {localeService.t('settings-ui.terminal.inline-suggest-model')}
                  </span>
                  <span className="tm:text-small tm:font-normal tm:text-fg-muted">
                    {localeService.t('settings-ui.terminal.inline-suggest-model-description')}
                  </span>
                </FieldLabel>
                <FieldContent className="tm:flex-none tm:items-end">
                  <div className={cn('tm:w-60 tm:max-w-full')}>
                    <InlineSuggestModelCombobox
                      value={suggestConfig.suggestModelId ?? null}
                      onChange={(modelId) => updateSuggestConfig({ suggestModelId: modelId ?? undefined })}
                    />
                  </div>
                </FieldContent>
              </Field>
            )}
          </FieldGroup>
        </CardContent>
      </Card>

      <Card className="tm:gap-0 tm:py-0">
        <CardHeader className="tm:border-b tm:border-border tm:py-3">
          <h3 className="tm:text-body tm:font-semibold tm:text-fg">
            {localeService.t('settings-ui.terminal.history-title')}
          </h3>
        </CardHeader>
        <CardContent>
          <FieldGroup className="tm:my-4 tm:gap-4">
            <div className="tm:flex tm:items-start tm:justify-between tm:gap-4">
              <div className="tm:min-w-0">
                <p className="tm:text-body tm:font-normal tm:text-fg">
                  {localeService.t('settings-ui.terminal.persistence')}
                </p>
                <p className="tm:mt-1 tm:text-small tm:text-fg-muted">
                  {localeService.t('settings-ui.terminal.persistence-description')}
                </p>
              </div>
              <Switch
                checked={terminalSettings.persistentSession}
                onCheckedChange={(checked) => updateTerminalSettings({ persistentSession: checked })}
              />
            </div>

            {terminalSettings.persistentSession && (
              <Field>
                <FieldLabel className="tm:text-body tm:font-normal tm:text-fg">
                  {localeService.t('settings-ui.terminal.persistence-scrollback')}
                </FieldLabel>
                <FieldContent>
                  <div className="tm:flex tm:items-center tm:gap-2">
                    <Input
                      className={cn('tm:h-10 tm:w-36 tm:px-3 tm:text-body')}
                      type="number"
                      min={PERSISTENCE_SCROLLBACK_MIN}
                      max={PERSISTENCE_SCROLLBACK_MAX}
                      value={terminalSettings.persistentSessionScrollback}
                      onChange={(e) => {
                        const next = Number.parseInt(e.target.value, 10);
                        updateTerminalSettings({
                          persistentSessionScrollback: Number.isNaN(next) ? DEFAULT_PERSISTENCE_SCROLLBACK : next,
                        });
                      }}
                    />
                  </div>
                  <FieldDescription className="tm:text-small">
                    {localeService.t('settings-ui.terminal.persistence-scrollback-description')}
                  </FieldDescription>
                </FieldContent>
              </Field>
            )}
          </FieldGroup>
        </CardContent>
      </Card>
    </FieldGroup>
  );
}
