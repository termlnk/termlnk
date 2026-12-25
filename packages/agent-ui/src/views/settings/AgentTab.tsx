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

import { COMPACT_CONFIG_MAX_KEEP_RECENT, COMPACT_CONFIG_MAX_THRESHOLD_PERCENT, COMPACT_CONFIG_MIN_KEEP_RECENT, COMPACT_CONFIG_MIN_THRESHOLD_PERCENT, DEFAULT_AGENT_SETTINGS, IAgentSettingsService } from '@termlnk/agent';
import { LocaleService } from '@termlnk/core';
import { cn, Input, SettingsPage, SettingsRow, SettingsSection, Slider, Switch, useDependency } from '@termlnk/design';
import { useConfigField } from '@termlnk/ui';
import { useCallback, useState } from 'react';
import { PermissionSection } from './permission/PermissionSection';

export function AgentTab() {
  const localeService = useDependency(LocaleService);
  const agentSettingsService = useDependency(IAgentSettingsService);

  const [config, setConfig] = useConfigField(agentSettingsService, 'compact', DEFAULT_AGENT_SETTINGS.compact);
  const [keepRecentDraft, setKeepRecentDraft] = useState<string | null>(null);
  const keepRecentInput = keepRecentDraft ?? String(config.keepRecentMessages);

  const handleEnabledChange = useCallback(
    (checked: boolean) => {
      setConfig({ ...config, enabled: checked });
    },
    [config, setConfig]
  );

  const handleThresholdChange = useCallback(
    (values: number[]) => {
      setConfig({ ...config, thresholdPercent: values[0] ?? config.thresholdPercent });
    },
    [config, setConfig]
  );

  const handleKeepRecentInputChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    setKeepRecentDraft(event.target.value);
  }, []);

  const handleKeepRecentBlur = useCallback(() => {
    const parsed = Number.parseInt(keepRecentInput, 10);
    if (Number.isFinite(parsed)) {
      setConfig({ ...config, keepRecentMessages: parsed });
    }
    setKeepRecentDraft(null);
  }, [config, keepRecentInput, setConfig]);

  return (
    <SettingsPage>
      <SettingsSection title={localeService.t('agent-ui.compact.title')}>
        <SettingsRow
          htmlFor="agent-compact-enabled"
          label={localeService.t('agent-ui.compact.enable')}
          description={localeService.t('agent-ui.compact.enable-description')}
        >
          <Switch id="agent-compact-enabled" checked={config.enabled} onCheckedChange={handleEnabledChange} />
        </SettingsRow>

        <SettingsRow
          label={localeService.t('agent-ui.compact.threshold')}
          description={localeService.t('agent-ui.compact.threshold-description')}
          className={cn({ 'tm:opacity-50': !config.enabled })}
        >
          <div className="tm:flex tm:w-48 tm:items-center tm:gap-3">
            <Slider
              className="tm:flex-1"
              value={[config.thresholdPercent]}
              min={COMPACT_CONFIG_MIN_THRESHOLD_PERCENT}
              max={COMPACT_CONFIG_MAX_THRESHOLD_PERCENT}
              step={1}
              onValueChange={handleThresholdChange}
              disabled={!config.enabled}
            />
            <span className="tm:w-9 tm:text-right tm:text-small tm:text-fg-muted tm:tabular-nums">
              {`${config.thresholdPercent}%`}
            </span>
          </div>
        </SettingsRow>

        <SettingsRow
          htmlFor="agent-compact-keep-recent"
          label={localeService.t('agent-ui.compact.keep-recent')}
          description={localeService.t(
            'agent-ui.compact.keep-recent-description',
            String(COMPACT_CONFIG_MIN_KEEP_RECENT),
            String(COMPACT_CONFIG_MAX_KEEP_RECENT)
          )}
          className={cn({ 'tm:opacity-50': !config.enabled })}
        >
          <Input
            id="agent-compact-keep-recent"
            type="number"
            min={COMPACT_CONFIG_MIN_KEEP_RECENT}
            max={COMPACT_CONFIG_MAX_KEEP_RECENT}
            step={1}
            value={keepRecentInput}
            onChange={handleKeepRecentInputChange}
            onBlur={handleKeepRecentBlur}
            disabled={!config.enabled}
            className="tm:w-23.5"
          />
        </SettingsRow>
      </SettingsSection>

      <PermissionSection />
    </SettingsPage>
  );
}
