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

import type { IModelOption, ProviderRegion } from '@termlnk/agent';
import { getDefaultProviderBaseUrl } from '@termlnk/agent';
import { LocaleService, LocaleType } from '@termlnk/core';
import { Badge, Button, cn, Input, InputGroup, InputGroupAddon, InputGroupInput, Label, Popover, PopoverContent, PopoverTrigger, Switch, Tabs, TabsList, TabsTrigger, useDependency, useObservable } from '@termlnk/design';
import { IProviderConfigService } from '@termlnk/rpc-client';
import { ChevronDown, Loader2, RefreshCw, Search, Zap } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AddCustomModelDialog } from './AddCustomModelDialog';
import { AddProviderDialog } from './AddProviderDialog';
import { ModelConfigPanel } from './ModelConfigPanel';
import { ModelListItem } from './ModelListItem';
import { buildProviderList, matchesProviderQuery } from './provider-list';
import { ProviderLogo } from './provider-logo';

const REGION_LABEL_KEYS: Record<ProviderRegion, string> = {
  cn: 'agent-ui.provider.region-cn',
  global: 'agent-ui.provider.region-global',
  sgp: 'agent-ui.provider.region-sgp',
  ams: 'agent-ui.provider.region-ams',
};

function matchesModelQuery(model: IModelOption, query: string): boolean {
  return model.name.toLowerCase().includes(query) || model.id.toLowerCase().includes(query);
}

export function AiProviderTab() {
  const localeService = useDependency(LocaleService);
  const providerConfigService = useDependency(IProviderConfigService);
  const providers = useObservable(providerConfigService.providers$, []);

  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [providerQuery, setProviderQuery] = useState('');
  const [modelQuery, setModelQuery] = useState('');
  // Seeded from server with the plaintext apiKey so the Input's password-eye toggle can
  // reveal it; empty submission means "unchanged" (main-process smart-merge).
  const [apiKeyInputs, setApiKeyInputs] = useState<Record<string, string>>({});
  const [baseUrlInputs, setBaseUrlInputs] = useState<Record<string, string>>({});
  const [syncingProviderId, setSyncingProviderId] = useState<string | null>(null);
  const [syncFeedback, setSyncFeedback] = useState<{ providerId: string; type: 'success' | 'error'; message: string } | null>(null);
  const [expandedModelId, setExpandedModelId] = useState<string | null>(null);
  const [testingModelId, setTestingModelId] = useState<string | null>(null);
  const [testModelQuery, setTestModelQuery] = useState('');
  const [testPopoverOpen, setTestPopoverOpen] = useState(false);
  const testRequestSeqRef = useRef(0);

  useEffect(() => {
    let cancelled = false;

    const loadConfigs = async () => {
      const entries = await Promise.all(
        providers.map(async (provider) => {
          const config = await providerConfigService.getProviderConfig(provider.id);
          return [provider.id, config] as const;
        })
      );

      if (cancelled) {
        return;
      }

      const apiKeys: Record<string, string> = {};
      const baseUrls: Record<string, string> = {};

      for (const [providerId, config] of entries) {
        if (!config) {
          continue;
        }
        if (config.apiKey) {
          apiKeys[providerId] = config.apiKey;
        }
        if (config.baseUrl) {
          baseUrls[providerId] = config.baseUrl;
        }
      }

      setApiKeyInputs((prev) => ({ ...apiKeys, ...prev }));
      setBaseUrlInputs((prev) => ({ ...baseUrls, ...prev }));
    };

    void loadConfigs();
    return () => {
      cancelled = true;
    };
  }, [providers, providerConfigService]);

  const allProviders = useMemo(() => buildProviderList(providers, {
    selectedProviderId,
    preferredRegion: localeService.getCurrentLocale() === LocaleType.ZH_CN ? 'cn' : 'global',
    hasApiKey: (providerId) => !!apiKeyInputs[providerId],
  }), [providers, selectedProviderId, apiKeyInputs, localeService]);

  useEffect(() => {
    setSelectedProviderId((prev) => {
      if (prev && providers.some((p) => p.id === prev)) {
        return prev;
      }
      return allProviders[0]?.current.id ?? null;
    });
  }, [providers, allProviders]);

  const providerList = useMemo(() => {
    const query = providerQuery.trim().toLowerCase();
    return query ? allProviders.filter((item) => matchesProviderQuery(item, query)) : allProviders;
  }, [allProviders, providerQuery]);

  const selectedProvider = useMemo(() => {
    return providers.find((p) => p.id === selectedProviderId) ?? null;
  }, [providers, selectedProviderId]);

  const selectedItem = allProviders.find((item) => item.current.id === selectedProviderId);

  const filteredModels = useMemo<IModelOption[]>(() => {
    if (!selectedProvider) {
      return [];
    }
    const query = modelQuery.trim().toLowerCase();
    const models = query
      ? selectedProvider.models.filter((m) => matchesModelQuery(m, query))
      : [...selectedProvider.models];
    return models.sort((a, b) => {
      if (a.enabled !== b.enabled) {
        return a.enabled ? -1 : 1;
      }
      return 0;
    });
  }, [selectedProvider, modelQuery]);

  const enabledModelCount = useMemo(() => {
    return selectedProvider?.models.filter((m) => m.enabled).length ?? 0;
  }, [selectedProvider]);

  const filteredTestModels = useMemo<IModelOption[]>(() => {
    if (!selectedProvider) {
      return [];
    }
    const query = testModelQuery.trim().toLowerCase();
    if (!query) {
      return selectedProvider.models;
    }
    return selectedProvider.models.filter((m) => matchesModelQuery(m, query));
  }, [selectedProvider, testModelQuery]);

  const defaultBaseUrl = selectedProvider ? getDefaultProviderBaseUrl(selectedProvider.id) : undefined;

  const handleSelectProvider = useCallback((providerId: string) => {
    setSelectedProviderId(providerId);
    setSyncFeedback(null);
    setModelQuery('');
    setExpandedModelId(null);
    setTestModelQuery('');
    setTestPopoverOpen(false);
    testRequestSeqRef.current += 1;
    setTestingModelId(null);
  }, []);

  const handleApiKeyChange = useCallback((providerId: string, value: string) => {
    setApiKeyInputs((prev) => ({ ...prev, [providerId]: value }));
  }, []);

  const handleBaseUrlChange = useCallback((providerId: string, value: string) => {
    setBaseUrlInputs((prev) => ({ ...prev, [providerId]: value }));
  }, []);

  const handleEnabledChange = useCallback(async (providerId: string, checked: boolean) => {
    await providerConfigService.updateProviderConfig(providerId, { enabled: checked });
  }, [providerConfigService]);

  const handleSaveProvider = useCallback(async (providerId: string) => {
    const apiKey = apiKeyInputs[providerId] || undefined;
    const baseUrl = baseUrlInputs[providerId] || undefined;
    await providerConfigService.updateProviderConfig(providerId, { apiKey, baseUrl });
  }, [apiKeyInputs, baseUrlInputs, providerConfigService]);

  const handleApplyDefaultBaseUrl = useCallback(async (providerId: string) => {
    const defaultUrl = getDefaultProviderBaseUrl(providerId);
    if (!defaultUrl) {
      return;
    }

    setBaseUrlInputs((prev) => ({ ...prev, [providerId]: defaultUrl }));
    try {
      await providerConfigService.updateProviderConfig(providerId, {
        apiKey: apiKeyInputs[providerId] || undefined,
        baseUrl: defaultUrl,
      });
    } catch {
      // Keep local state
    }
  }, [apiKeyInputs, providerConfigService]);

  const handleRefreshModels = useCallback(async (providerId: string) => {
    setSyncFeedback(null);
    setSyncingProviderId(providerId);

    try {
      const models = await providerConfigService.refreshProviderModels(providerId);
      setSyncFeedback({
        providerId,
        type: 'success',
        message: `${localeService.t('agent-ui.provider.fetch-models-success')} (${models.length})`,
      });
    } catch (error) {
      const fallback = localeService.t('agent-ui.provider.fetch-models-failed');
      const detail = error instanceof Error ? error.message : fallback;
      setSyncFeedback({ providerId, type: 'error', message: `${fallback}: ${detail}` });
    } finally {
      setSyncingProviderId(null);
    }
  }, [localeService, providerConfigService]);

  const handleToggleModelExpand = useCallback((modelId: string) => {
    setExpandedModelId((prev) => prev === modelId ? null : modelId);
  }, []);

  const handleTestModel = useCallback(async (model: IModelOption) => {
    setTestPopoverOpen(false);
    setTestModelQuery('');
    setSyncFeedback(null);
    setTestingModelId(model.id);

    const seq = ++testRequestSeqRef.current;
    // IModelOption.id is `${providerId}/${bareModelId}`; the server expects the bare id.
    const bareModelId = model.id.slice(model.providerId.length + 1);

    try {
      const result = await providerConfigService.testProviderModel(model.providerId, bareModelId);
      if (seq !== testRequestSeqRef.current) {
        return;
      }
      setSyncFeedback({
        providerId: model.providerId,
        type: 'success',
        message: localeService.t('agent-ui.provider.test-model-success', model.name, String(result.latencyMs)),
      });
    } catch (error) {
      if (seq !== testRequestSeqRef.current) {
        return;
      }
      const detail = error instanceof Error ? error.message : String(error);
      setSyncFeedback({
        providerId: model.providerId,
        type: 'error',
        message: `${localeService.t('agent-ui.provider.test-model-failed', model.name)}: ${detail}`,
      });
    } finally {
      if (seq === testRequestSeqRef.current) {
        setTestingModelId(null);
      }
    }
  }, [localeService, providerConfigService]);

  const isProviderSyncing = syncingProviderId !== null && syncingProviderId === selectedProviderId;
  const isTesting = testingModelId !== null;

  return (
    <div
      className="tm:flex tm:h-full tm:min-h-0"
    >
      <section className="tm:flex tm:w-61 tm:shrink-0 tm:flex-col tm:border-r tm:border-divider">
        <div
          className="
            tm:flex tm:h-20 tm:shrink-0 tm:flex-col tm:justify-center tm:gap-2 tm:border-b tm:border-divider tm:px-4
          "
        >
          <div className="tm:flex tm:items-baseline tm:justify-between">
            <h3 className="tm:text-body tm:font-semibold tm:text-fg">
              {localeService.t('agent-ui.provider.title')}
            </h3>
            <span className="tm:text-caption tm:text-fg-subtle tm:tabular-nums">{providerList.length}</span>
          </div>
          <InputGroup className="tm:h-row">
            <InputGroupInput
              value={providerQuery}
              onChange={(e) => setProviderQuery(e.target.value)}
              placeholder={localeService.t('agent-ui.provider.search-provider')}
            />
            <InputGroupAddon>
              <Search className="tm:size-3.5" />
            </InputGroupAddon>
          </InputGroup>
        </div>

        <div className="tm:flex tm:min-h-0 tm:flex-1 tm:flex-col tm:gap-px tm:overflow-y-auto tm:p-2">
          {providerList.length > 0
            ? providerList.map((provider) => (
              <button
                key={provider.id}
                type="button"
                onClick={() => handleSelectProvider(provider.current.id)}
                className={cn(
                  'tm:flex tm:w-full tm:shrink-0 tm:items-center tm:gap-2 tm:rounded-md tm:p-2 tm:text-left',
                  {
                    'tm:bg-selected': selectedItem === provider,
                    'tm:hover:bg-hover': selectedItem !== provider,
                  }
                )}
              >
                <span className="tm:flex tm:size-6 tm:shrink-0 tm:items-center tm:justify-center">
                  <ProviderLogo
                    providerId={provider.id}
                    className={cn('tm:size-5 tm:text-fg-muted', {
                      'tm:text-fg': selectedItem === provider,
                    })}
                  />
                </span>

                <span className="tm:min-w-0 tm:flex-1">
                  <span className="tm:block tm:truncate tm:text-small tm:font-medium tm:text-fg">
                    {provider.name}
                  </span>
                  <span className="tm:block tm:truncate tm:text-caption tm:text-fg-muted">
                    {provider.current.models.filter((model) => model.enabled).length}
                    /
                    {provider.current.models.length}
                    {' '}
                    {localeService.t('agent-ui.provider.models')}
                  </span>
                </span>

                <span className="tm:flex tm:items-center tm:pr-1">
                  <span
                    className={cn('tm:size-1.5 tm:rounded-full', {
                      'tm:bg-green': provider.enabled,
                      'tm:bg-track': !provider.enabled,
                    })}
                  />
                </span>
              </button>
            ))
            : (
              <div
                className="
                  tm:flex tm:h-full tm:min-h-24 tm:items-center tm:justify-center tm:text-small tm:text-fg-muted
                "
              >
                {localeService.t('agent-ui.provider.empty-provider')}
              </div>
            )}
        </div>

        <div className="tm:flex tm:h-11 tm:shrink-0 tm:items-center tm:border-t tm:border-divider tm:px-2">
          <AddProviderDialog />
        </div>
      </section>

      <section className="tm:flex tm:min-w-0 tm:flex-1 tm:flex-col">
        {selectedProvider
          ? (
            <>
              <header
                className="
                  tm:flex tm:h-20 tm:shrink-0 tm:flex-col tm:justify-center tm:border-b tm:border-divider tm:px-6
                "
              >
                <div className="tm:flex tm:items-center tm:justify-between tm:gap-3">
                  <div className="tm:min-w-0">
                    <div className="tm:flex tm:items-center tm:gap-2">
                      <h3 className="tm:truncate tm:text-body tm:font-semibold tm:text-fg">
                        {selectedItem?.name ?? selectedProvider.name}
                      </h3>
                      {!selectedProvider.builtin && (
                        <Badge variant="secondary" className="tm:text-caption">
                          {selectedProvider.extensionId
                            ? localeService.t('agent-ui.provider.extension-badge')
                            : localeService.t('agent-ui.provider.custom-badge')}
                        </Badge>
                      )}
                    </div>
                    <p className="tm:mt-0.5 tm:truncate tm:text-small tm:text-fg-muted">{selectedProvider.id}</p>
                  </div>

                  <div className="tm:flex tm:items-center tm:gap-2">
                    <Popover
                      open={testPopoverOpen}
                      onOpenChange={(open) => {
                        if (!selectedProvider.enabled) {
                          return;
                        }
                        setTestPopoverOpen(open);
                        if (!open) {
                          setTestModelQuery('');
                        }
                      }}
                    >
                      <PopoverTrigger asChild>
                        <Button
                          variant="ghost"
                          size="xs"
                          className="tm:text-fg-muted"
                          disabled={!selectedProvider.enabled}
                          title={selectedProvider.enabled
                            ? localeService.t('agent-ui.provider.test-model')
                            : localeService.t('agent-ui.provider.test-model-disabled')}
                        >
                          {isTesting
                            ? <Loader2 size={13} className="tm:animate-spin" />
                            : <Zap size={13} />}
                          <ChevronDown size={11} />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="end"
                        className="tm:w-65 tm:p-2"
                      >
                        <InputGroup>
                          <InputGroupInput
                            autoFocus
                            value={testModelQuery}
                            onChange={(e) => setTestModelQuery(e.target.value)}
                            placeholder={localeService.t('agent-ui.provider.test-model-search')}
                          />
                          <InputGroupAddon>
                            <Search className="tm:size-3.5" />
                          </InputGroupAddon>
                        </InputGroup>
                        <div className="tm:mt-2 tm:max-h-65 tm:space-y-0.5 tm:overflow-y-auto">
                          {filteredTestModels.length > 0
                            ? filteredTestModels.map((model) => (
                              <button
                                key={model.id}
                                type="button"
                                onClick={() => void handleTestModel(model)}
                                className={cn(
                                  `
                                    tm:flex tm:w-full tm:items-center tm:rounded-sm tm:px-2 tm:py-1.5 tm:text-left
                                    tm:text-small tm:text-fg
                                    tm:hover:bg-hover
                                  `,
                                  { 'tm:bg-selected': testingModelId === model.id }
                                )}
                              >
                                <span className="tm:truncate">{model.name}</span>
                              </button>
                            ))
                            : (
                              <div className="tm:py-3 tm:text-center tm:text-small tm:text-fg-subtle">
                                {localeService.t('agent-ui.model.no-models')}
                              </div>
                            )}
                        </div>
                      </PopoverContent>
                    </Popover>

                    <Switch
                      checked={selectedProvider.enabled}
                      onCheckedChange={(checked) => void handleEnabledChange(selectedProvider.id, checked)}
                    />
                  </div>
                </div>

                {syncFeedback?.providerId === selectedProvider.id && (
                  <p
                    className={cn('tm:mt-1 tm:truncate tm:text-small', {
                      'tm:text-green': syncFeedback.type === 'success',
                      'tm:text-yellow': syncFeedback.type !== 'success',
                    })}
                  >
                    {syncFeedback.message}
                  </p>
                )}
              </header>

              <div className="tm:min-h-0 tm:flex-1 tm:overflow-y-auto tm:px-6">
                <div className="tm:flex tm:flex-col tm:divide-y tm:divide-divider">
                  {selectedItem && selectedItem.regions.length > 1 && (
                    <div className="tm:flex tm:items-center tm:justify-between tm:gap-3 tm:py-4">
                      <Label className="tm:text-small tm:font-medium">
                        {localeService.t('agent-ui.provider.region')}
                      </Label>
                      <Tabs value={selectedProvider.id} onValueChange={handleSelectProvider}>
                        <TabsList aria-label={localeService.t('agent-ui.provider.region')}>
                          {selectedItem.regions.map(({ region, provider }) => (
                            <TabsTrigger key={region} value={provider.id}>
                              {localeService.t(REGION_LABEL_KEYS[region])}
                            </TabsTrigger>
                          ))}
                        </TabsList>
                      </Tabs>
                    </div>
                  )}

                  {!selectedProvider.extensionId && (
                    <>
                      <div className="tm:py-5">
                        <Label className="tm:text-small tm:font-medium">
                          {localeService.t('agent-ui.provider.api-key')}
                        </Label>
                        <Input
                          type="password"
                          className="tm:mt-2"
                          placeholder="sk-..."
                          value={apiKeyInputs[selectedProvider.id] ?? ''}
                          onChange={(e) => handleApiKeyChange(selectedProvider.id, e.target.value)}
                          onBlur={() => void handleSaveProvider(selectedProvider.id)}
                        />
                      </div>

                      <div className="tm:py-5">
                        <div className="tm:flex tm:items-center tm:justify-between tm:gap-2">
                          <Label className="tm:text-small tm:font-medium">
                            {localeService.t('agent-ui.provider.base-url')}
                          </Label>
                          {defaultBaseUrl && (
                            <Button
                              variant="ghost"
                              size="xs"
                              className="tm:text-fg-muted"
                              onClick={() => void handleApplyDefaultBaseUrl(selectedProvider.id)}
                            >
                              {localeService.t('agent-ui.provider.base-url-apply-default')}
                            </Button>
                          )}
                        </div>
                        <Input
                          className="tm:mt-2"
                          placeholder={defaultBaseUrl ?? 'https://api.openai.com/v1'}
                          value={baseUrlInputs[selectedProvider.id] ?? ''}
                          onChange={(e) => handleBaseUrlChange(selectedProvider.id, e.target.value)}
                          onBlur={() => void handleSaveProvider(selectedProvider.id)}
                        />
                        {defaultBaseUrl && (
                          <p className="tm:mt-2 tm:text-caption tm:break-all tm:text-fg-muted">
                            {localeService.t('agent-ui.provider.base-url-default')}
                            {': '}
                            {defaultBaseUrl}
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  <div className="tm:py-5">
                    <div className="tm:flex tm:flex-wrap tm:items-center tm:justify-between tm:gap-2">
                      <div className="tm:flex tm:items-center tm:gap-2">
                        <Label className="tm:text-small tm:font-medium">
                          {localeService.t('agent-ui.provider.models')}
                        </Label>
                        <span className="tm:text-caption tm:text-fg-subtle">
                          {enabledModelCount}
                          {' / '}
                          {selectedProvider.models.length}
                        </span>
                      </div>
                      {!selectedProvider.extensionId && (
                        <div className="tm:flex tm:items-center tm:gap-1.5">
                          {!selectedProvider.builtin && (
                            <AddCustomModelDialog providerId={selectedProvider.id} />
                          )}
                          <Button
                            variant="ghost"
                            size="xs"
                            className="tm:text-fg-muted"
                            onClick={() => void handleRefreshModels(selectedProvider.id)}
                            disabled={!!isProviderSyncing}
                          >
                            <RefreshCw size={11} className={cn({ 'tm:animate-spin': isProviderSyncing })} />
                            {localeService.t('agent-ui.provider.fetch-models')}
                          </Button>
                        </div>
                      )}
                    </div>

                    <InputGroup className="tm:mt-3">
                      <InputGroupInput
                        value={modelQuery}
                        onChange={(e) => setModelQuery(e.target.value)}
                        placeholder={localeService.t('agent-ui.provider.search-model')}
                      />
                      <InputGroupAddon>
                        <Search className="tm:size-3.5" />
                      </InputGroupAddon>
                    </InputGroup>

                    <div className="tm:mt-2 tm:divide-y tm:divide-divider">
                      {filteredModels.length > 0
                        ? filteredModels.map((model) => (
                          <div key={model.id}>
                            <ModelListItem
                              model={model}
                              isExpanded={expandedModelId === model.id}
                              onToggleExpand={handleToggleModelExpand}
                            />
                            {expandedModelId === model.id && (
                              <ModelConfigPanel
                                providerId={model.providerId}
                                modelId={model.id.split('/').slice(1).join('/')}
                                currentContextWindow={model.contextWindow}
                                currentMaxTokens={model.maxTokens}
                              />
                            )}
                          </div>
                        ))
                        : (
                          <div
                            className={`
                              tm:flex tm:min-h-16 tm:items-center tm:justify-center tm:text-small tm:text-fg-subtle
                            `}
                          >
                            {localeService.t('agent-ui.model.no-models')}
                          </div>
                        )}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )
          : (
            <div className="tm:flex tm:flex-1 tm:items-center tm:justify-center tm:text-small tm:text-fg-subtle">
              {localeService.t('agent-ui.provider.select-hint')}
            </div>
          )}
      </section>
    </div>
  );
}
