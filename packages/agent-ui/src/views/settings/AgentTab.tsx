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
import { Card, CardContent, CardHeader, Checkbox, cn, Input, Slider, useDependency } from '@termlnk/design';
import { useConfigField } from '@termlnk/ui';
import { Sparkles } from 'lucide-react';
import { useCallback, useState } from 'react';
import { PermissionSection } from './permission/PermissionSection';

export function AgentTab() {
  const localeService = useDependency(LocaleService);
  const agentSettingsService = useDependency(IAgentSettingsService);

  const [config, setConfig] = useConfigField(agentSettingsService, 'compact', DEFAULT_AGENT_SETTINGS.compact);
  const [keepRecentDraft, setKeepRecentDraft] = useState<string | null>(null);
  const keepRecentInput = keepRecentDraft ?? String(config.keepRecentMessages);

  const handleEnabledChange = useCallback(
    (checked: boolean | 'indeterminate') => {
      setConfig({ ...config, enabled: checked === true });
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
    <div className="tm:flex tm:flex-col tm:gap-5">
      <Card className="tm:gap-0 tm:py-0">
        <CardHeader className="tm:border-b tm:border-border tm:py-3">
          <div className="tm:flex tm:items-center tm:gap-2">
            <Sparkles className="tm:size-4 tm:text-blue" />
            <h3 className="tm:text-body tm:font-semibold tm:text-fg">
              {localeService.t('agent-ui.compact.title')}
            </h3>
          </div>
        </CardHeader>
        <CardContent>
          <div className="tm:flex tm:flex-col tm:gap-5 tm:py-4">
            <div className="tm:flex tm:flex-col tm:gap-1.5">
              <label className="tm:flex tm:items-center tm:gap-2">
                <Checkbox
                  checked={config.enabled}
                  onCheckedChange={handleEnabledChange}
                />
                <span className="tm:text-body tm:font-medium tm:text-fg">
                  {localeService.t('agent-ui.compact.enable')}
                </span>
              </label>
              <p className="tm:pl-7 tm:text-small tm:text-fg-muted">
                {localeService.t('agent-ui.compact.enable-description')}
              </p>
            </div>

            <div
              className={cn('tm:flex tm:flex-col tm:gap-2', {
                'tm:pointer-events-none tm:opacity-55': !config.enabled,
              })}
            >
              <div className="tm:flex tm:items-center tm:justify-between">
                <span className="tm:text-body tm:font-medium tm:text-fg">
                  {localeService.t('agent-ui.compact.threshold')}
                </span>
                <span className="tm:text-body tm:font-semibold tm:text-blue">
                  {config.thresholdPercent}
                  %
                </span>
              </div>
              <Slider
                value={[config.thresholdPercent]}
                min={COMPACT_CONFIG_MIN_THRESHOLD_PERCENT}
                max={COMPACT_CONFIG_MAX_THRESHOLD_PERCENT}
                step={1}
                onValueChange={handleThresholdChange}
                disabled={!config.enabled}
              />
              <div className="tm:flex tm:justify-between tm:text-caption tm:text-fg-subtle">
                <span>
                  {localeService.t('agent-ui.compact.threshold-early')}
                  {' '}
                  (
                  {COMPACT_CONFIG_MIN_THRESHOLD_PERCENT}
                  %)
                </span>
                <span>
                  {localeService.t('agent-ui.compact.threshold-late')}
                  {' '}
                  (
                  {COMPACT_CONFIG_MAX_THRESHOLD_PERCENT}
                  %)
                </span>
              </div>
              <p className="tm:text-small tm:text-fg-muted">
                {localeService.t('agent-ui.compact.threshold-description')}
              </p>
            </div>

            <div
              className={cn('tm:flex tm:flex-col tm:gap-1.5', {
                'tm:pointer-events-none tm:opacity-55': !config.enabled,
              })}
            >
              <label className="tm:text-body tm:font-medium tm:text-fg" htmlFor="agent-compact-keep-recent">
                {localeService.t('agent-ui.compact.keep-recent')}
              </label>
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
                className="tm:h-8 tm:w-24 tm:text-small"
              />
              <p className="tm:text-small tm:text-fg-muted">
                {localeService.t(
                  'agent-ui.compact.keep-recent-description',
                  String(COMPACT_CONFIG_MIN_KEEP_RECENT),
                  String(COMPACT_CONFIG_MAX_KEEP_RECENT)
                )}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <PermissionSection />
    </div>
  );
}
