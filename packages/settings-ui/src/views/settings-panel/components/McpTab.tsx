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
import { Card, CardContent, CardDescription, CardHeader, CardTitle, cn, Field, FieldContent, FieldGroup, FieldLabel, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch, useDependency } from '@termlnk/design';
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
    <FieldGroup className="tm:gap-6">
      <Card className="tm:gap-0 tm:py-0">
        <CardHeader
          className={cn('tm:py-3', {
            'tm:border-b tm:border-border tm:pb-3': config.enabled,
          })}
        >
          <div className="tm:flex tm:min-w-0 tm:flex-col tm:gap-1.5">
            <div className="tm:flex tm:items-start tm:justify-between tm:gap-4">
              <CardTitle className="tm:text-body tm:font-semibold tm:text-fg">
                {localeService.t('settings-ui.mcp.server-title')}
              </CardTitle>
              <Switch
                checked={config.enabled}
                onCheckedChange={(checked) => updateConfig({ enabled: checked })}
              />
            </div>

            <CardDescription className="tm:text-small">
              {localeService.t('settings-ui.mcp.server-description')}
            </CardDescription>
          </div>
        </CardHeader>

        {config.enabled && (
          <CardContent>
            <FieldGroup className="tm:gap-4 tm:py-5">
              <Field orientation="horizontal" className="tm:group/mcp-transport">
                <FieldLabel
                  htmlFor="settings-mcp-transport"
                  className={cn('tm:h-8 tm:w-28 tm:flex-none tm:shrink-0 tm:text-small/8')}
                >
                  {localeService.t('settings-ui.mcp.transport')}
                </FieldLabel>
                <FieldContent className="tm:items-end">
                  <Select
                    value={config.transport}
                    onValueChange={(v) => updateConfig({ transport: v as 'stdio' | 'http' })}
                  >
                    <SelectTrigger
                      id="settings-mcp-transport"
                      className={cn(`
                        tm:h-8 tm:w-40 tm:px-2 tm:text-small
                        tm:group-hover/mcp-transport:border-blue
                      `)}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="http">HTTP</SelectItem>
                      <SelectItem value="stdio">Stdio</SelectItem>
                    </SelectContent>
                  </Select>
                </FieldContent>
              </Field>

              {config.transport === 'http' && (
                <div
                  className="
                    tm:grid tm:grid-cols-1 tm:gap-4
                    tm:sm:grid-cols-2
                  "
                >
                  <Field>
                    <FieldLabel htmlFor="settings-mcp-host" className={cn('tm:text-small tm:font-medium')}>
                      {localeService.t('settings-ui.mcp.host')}
                    </FieldLabel>
                    <FieldContent>
                      <Input
                        id="settings-mcp-host"
                        className={cn('tm:h-8 tm:px-2 tm:py-1 tm:text-small')}
                        value={config.host}
                        onChange={(e) => updateConfig({ host: e.target.value })}
                        placeholder="0.0.0.0"
                      />
                    </FieldContent>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="settings-mcp-port" className={cn('tm:text-small tm:font-medium')}>
                      {localeService.t('settings-ui.mcp.port')}
                    </FieldLabel>
                    <FieldContent>
                      <Input
                        id="settings-mcp-port"
                        className={cn('tm:h-8 tm:px-2 tm:py-1 tm:text-small')}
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
                    </FieldContent>
                  </Field>
                </div>
              )}
            </FieldGroup>
          </CardContent>
        )}
      </Card>

      <McpClientTab />
    </FieldGroup>
  );
}
