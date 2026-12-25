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

import type { INetworkProxyConfig } from '@termlnk/network';
import type { IProxyTestResult } from '@termlnk/rpc-client';
import { LocaleService } from '@termlnk/core';
import { Button, cn, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SettingsPage, SettingsRow, SettingsSection, Switch, useDependency } from '@termlnk/design';
import { DEFAULT_NETWORK_CONFIG, INetworkConfigService, normalizeNetworkConfigField } from '@termlnk/network';
import { IProxyService } from '@termlnk/rpc-client';
import { useCallback, useEffect, useMemo, useState } from 'react';

const DEFAULT_PROXY_TEST_TIMEOUT = 10_000;

interface IProxyTestState {
  status: 'idle' | 'testing' | 'success' | 'error';
  latency?: number;
  ip?: string;
  message?: string;
}

function createDefaultProxyTestState(): IProxyTestState {
  return {
    status: 'idle',
  };
}

function normalizeOptionalText(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function toConciseErrorMessage(message?: string): string {
  if (!message) {
    return '';
  }

  const trimmed = message.trim();
  if (!trimmed) {
    return '';
  }

  const normalized = trimmed.replace(/^All proxy test targets failed\.?/i, '').trim();
  const lower = normalized.toLowerCase();

  if (lower.includes('fetch failed')) {
    return 'fetch failed';
  }
  if (lower.includes('econnrefused')) {
    return 'connect ECONNREFUSED';
  }
  if (lower.includes('etimedout') || lower.includes('timed out') || lower.includes('timeout')) {
    return 'timed out';
  }
  if (lower.includes('enotfound') || lower.includes('eai_again')) {
    return 'dns lookup failed';
  }

  const firstPart = normalized.split('|')[0]?.trim() ?? normalized;
  if (firstPart.length <= 48) {
    return firstPart;
  }
  return `${firstPart.slice(0, 45)}...`;
}

function mapTestResult(result: IProxyTestResult): IProxyTestState {
  if (result.ok) {
    return {
      status: 'success',
      latency: result.latency,
      ip: result.ip,
    };
  }

  return {
    status: 'error',
    latency: result.latency,
    message: result.message,
  };
}

export function NetworkTab() {
  const localeService = useDependency(LocaleService);
  const networkConfigService = useDependency(INetworkConfigService);
  const proxyClientService = useDependency(IProxyService);

  const [proxy, setProxy] = useState<INetworkProxyConfig>(DEFAULT_NETWORK_CONFIG.proxy);
  const [hostText, setHostText] = useState(DEFAULT_NETWORK_CONFIG.proxy.host);
  const [portText, setPortText] = useState(String(DEFAULT_NETWORK_CONFIG.proxy.port));
  const [testState, setTestState] = useState<IProxyTestState>(createDefaultProxyTestState);

  const canTestProxy = useMemo(() => {
    return (
      proxy.enabled
      && proxy.host.trim().length > 0
      && Number.isInteger(proxy.port)
      && proxy.port >= 1
      && proxy.port <= 65535
    );
  }, [proxy.enabled, proxy.host, proxy.port]);

  const persistProxy = useCallback((next: INetworkProxyConfig) => {
    void networkConfigService.set('proxy', next).catch(() => { });
  }, [networkConfigService]);

  const updateProxy = useCallback((updates: Partial<INetworkProxyConfig>) => {
    setProxy((prev) => {
      const next = normalizeNetworkConfigField('proxy', { ...prev, ...updates });
      persistProxy(next);
      return next;
    });
    setTestState(createDefaultProxyTestState());
  }, [persistProxy]);

  const handleTestProxy = useCallback(async () => {
    if (!canTestProxy) {
      setTestState({
        status: 'error',
        message: localeService.t('settings-ui.network.proxy-test-missing'),
      });
      return;
    }

    setTestState({ status: 'testing' });

    try {
      const result = await proxyClientService.testProxy({
        enabled: true,
        type: proxy.type,
        host: proxy.host.trim(),
        port: proxy.port,
        username: normalizeOptionalText(proxy.username),
        password: normalizeOptionalText(proxy.password),
        timeout: DEFAULT_PROXY_TEST_TIMEOUT,
      });
      setTestState(mapTestResult(result));
    } catch (err) {
      setTestState({
        status: 'error',
        message: err instanceof Error ? err.message : localeService.t('settings-ui.network.proxy-test-error'),
      });
    }
  }, [canTestProxy, localeService, proxy.type, proxy.host, proxy.port, proxy.username, proxy.password, proxyClientService]);

  useEffect(() => {
    let active = true;

    void networkConfigService.get('proxy').then((stored) => {
      if (!active) {
        return;
      }
      setProxy(stored);
      setHostText(stored.host);
      setPortText(stored.port ? String(stored.port) : '');
    });

    return () => {
      active = false;
    };
  }, [networkConfigService]);

  const proxyStatusText = useMemo(() => {
    if (testState.status === 'idle') {
      return '';
    }
    if (testState.status === 'testing') {
      return localeService.t('settings-ui.network.proxy-testing');
    }
    if (testState.status === 'success') {
      const latencyText = typeof testState.latency === 'number' ? ` · ${testState.latency} ms` : '';
      const ipText = testState.ip ? ` ${testState.ip}` : '';
      return `${localeService.t('settings-ui.network.proxy-test-success')}${latencyText}${ipText}`;
    }

    const conciseMessage = toConciseErrorMessage(testState.message);
    const messageText = conciseMessage ? `：${conciseMessage}` : '';
    return `${localeService.t('settings-ui.network.proxy-test-failed')}${messageText}`;
  }, [localeService, testState]);

  return (
    <SettingsPage>
      <SettingsSection>
        <SettingsRow
          htmlFor="settings-network-proxy-enabled"
          label={localeService.t('settings-ui.network.proxy-enable')}
          description={localeService.t('settings-ui.network.proxy-description')}
        >
          <Switch
            id="settings-network-proxy-enabled"
            checked={proxy.enabled}
            onCheckedChange={(checked) => updateProxy({ enabled: checked })}
          />
        </SettingsRow>

        {proxy.enabled && (
          <>
            <SettingsRow htmlFor="proxy-type" label={localeService.t('settings-ui.network.proxy-type')}>
              <Select
                value={proxy.type}
                onValueChange={(v) => updateProxy({ type: v as 'http' | 'socks5' })}
              >
                <SelectTrigger id="proxy-type" className="tm:w-60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="socks5">SOCKS5</SelectItem>
                  <SelectItem value="http">HTTP</SelectItem>
                </SelectContent>
              </Select>
            </SettingsRow>

            <SettingsRow htmlFor="settings-proxy-host" label={localeService.t('settings-ui.network.proxy-host')}>
              <Input
                id="settings-proxy-host"
                className="tm:w-60"
                value={hostText}
                onChange={(e) => {
                  setHostText(e.target.value);
                  updateProxy({ host: e.target.value });
                }}
                placeholder="127.0.0.1"
              />
            </SettingsRow>

            <SettingsRow htmlFor="settings-proxy-port" label={localeService.t('settings-ui.network.proxy-port')}>
              <Input
                id="settings-proxy-port"
                className="tm:w-60"
                type="number"
                value={portText}
                onChange={(e) => {
                  setPortText(e.target.value);
                  const parsed = Number.parseInt(e.target.value, 10);
                  updateProxy({ port: Number.isNaN(parsed) ? 0 : parsed });
                }}
                placeholder="1080"
              />
            </SettingsRow>

            <SettingsRow htmlFor="settings-proxy-username" label={localeService.t('settings-ui.network.proxy-username')}>
              <Input
                id="settings-proxy-username"
                className="tm:w-60"
                value={proxy.username}
                onChange={(e) => updateProxy({ username: e.target.value })}
              />
            </SettingsRow>

            <SettingsRow htmlFor="settings-proxy-password" label={localeService.t('settings-ui.network.proxy-password')}>
              <div className="tm:w-60">
                <Input
                  id="settings-proxy-password"
                  type="password"
                  value={proxy.password}
                  onChange={(e) => updateProxy({ password: e.target.value })}
                />
              </div>
            </SettingsRow>

            <div className="tm:flex tm:min-h-15 tm:items-center tm:justify-end tm:gap-3 tm:py-3">
              {proxyStatusText && testState.status !== 'testing' && (
                <span
                  className={cn('tm:text-small', {
                    'tm:text-green': testState.status === 'success',
                    'tm:text-red': testState.status === 'error',
                  })}
                >
                  {proxyStatusText}
                </span>
              )}
              <Button
                variant="outline"
                disabled={!canTestProxy || testState.status === 'testing'}
                onClick={() => void handleTestProxy()}
              >
                {testState.status === 'testing'
                  ? localeService.t('settings-ui.network.proxy-testing')
                  : localeService.t('settings-ui.network.proxy-test')}
              </Button>
            </div>
          </>
        )}
      </SettingsSection>
    </SettingsPage>
  );
}
