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

import type { IMcpSettingsConfig } from '@termlnk/agent';
import { DEFAULT_AGENT_SETTINGS, IAgentSettingsService } from '@termlnk/agent';
import { LocaleService } from '@termlnk/core';
import { Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SettingsPage, SettingsRow, SettingsSection, Switch, useDependency } from '@termlnk/design';
import { useConfigField } from '@termlnk/ui';
import { useCallback, useState } from 'react';
import { McpClientTab } from './McpClientTab';

export function MCPTab() {
  const localeService = useDependency(LocaleService);
  const agentSettingsService = useDependency(IAgentSettingsService);

  const [config, setConfig] = useConfigField(agentSettingsService, 'mcp', DEFAULT_AGENT_SETTINGS.mcp);
  const [portDraft, setPortDraft] = useState<string | null>(null);

  const updateConfig = useCallback(
    (updates: Partial<IMcpSettingsConfig>) => setConfig({ ...config, ...updates }),
    [config, setConfig]
  );

  return (
    <SettingsPage>
      <SettingsSection>
        <SettingsRow
          htmlFor="settings-mcp-enabled"
          label={localeService.t('settings-ui.mcp.server-title')}
          description={localeService.t('settings-ui.mcp.server-description')}
        >
          <Switch
            id="settings-mcp-enabled"
            checked={config.enabled}
            onCheckedChange={(checked) => updateConfig({ enabled: checked })}
          />
        </SettingsRow>

        {config.enabled && (
          <SettingsRow htmlFor="settings-mcp-transport" label={localeService.t('settings-ui.mcp.transport')}>
            <Select
              value={config.transport}
              onValueChange={(v) => updateConfig({ transport: v as 'stdio' | 'http' })}
            >
              <SelectTrigger id="settings-mcp-transport" className="tm:w-60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="http">HTTP</SelectItem>
                <SelectItem value="stdio">Stdio</SelectItem>
              </SelectContent>
            </Select>
          </SettingsRow>
        )}

        {config.enabled && config.transport === 'http' && (
          <>
            <SettingsRow htmlFor="settings-mcp-host" label={localeService.t('settings-ui.mcp.host')}>
              <Input
                id="settings-mcp-host"
                className="tm:w-60"
                value={config.host}
                onChange={(e) => updateConfig({ host: e.target.value })}
                placeholder={DEFAULT_AGENT_SETTINGS.mcp.host}
              />
            </SettingsRow>

            <SettingsRow htmlFor="settings-mcp-port" label={localeService.t('settings-ui.mcp.port')}>
              <Input
                id="settings-mcp-port"
                className="tm:w-60"
                inputMode="numeric"
                value={portDraft ?? String(config.port)}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^\d]/g, '');
                  setPortDraft(raw);
                  updateConfig({ port: raw ? Number.parseInt(raw, 10) : 0 });
                }}
                onBlur={() => setPortDraft(null)}
                placeholder="23580"
              />
            </SettingsRow>
          </>
        )}
      </SettingsSection>

      <McpClientTab />
    </SettingsPage>
  );
}
