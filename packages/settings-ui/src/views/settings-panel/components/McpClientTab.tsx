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

import type { IMcpRegistryItem, IMcpServer, McpRegistryCategory } from '@termlnk/agent';
import { IMcpRegistryService, IMcpService } from '@termlnk/agent';
import { LocaleService } from '@termlnk/core';
import { Button, InputGroup, InputGroupAddon, InputGroupInput, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SettingsSection, Tabs, TabsContent, TabsList, TabsTrigger, useDependency } from '@termlnk/design';
import { Plus, Search, Store, Unplug } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AddMcpServerDialog } from './mcp-client/AddMcpServerDialog';
import { McpInstalled } from './mcp-client/McpInstalled';
import { McpMarketplace } from './mcp-client/McpMarketplace';

type McpClientSubView = 'marketplace' | 'installed';
type McpMarketplaceCategory = McpRegistryCategory | 'all';
type McpDialogState =
  | { mode: 'create' }
  | { mode: 'edit'; server: IMcpServer }
  | { mode: 'marketplace'; registryItem: IMcpRegistryItem };

export function McpClientTab() {
  const localeService = useDependency(LocaleService);
  const mcpService = useDependency(IMcpService);
  const mcpRegistryService = useDependency(IMcpRegistryService);

  const [subView, setSubView] = useState<McpClientSubView>('marketplace');
  const [servers, setServers] = useState<IMcpServer[]>([]);
  const [registryItems, setRegistryItems] = useState<IMcpRegistryItem[]>([]);
  const [dialogState, setDialogState] = useState<McpDialogState | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<McpMarketplaceCategory>('all');

  const loadServers = useCallback(async () => {
    const all = await mcpService.servers();
    setServers(all);
  }, [mcpService]);

  useEffect(() => {
    loadServers();
  }, [loadServers]);

  useEffect(() => {
    mcpRegistryService.getAll().then(setRegistryItems);
  }, [mcpService]);

  const connectedCount = servers.filter((server) => server.status === 'connected').length;
  const categoryValues = useMemo(
    () => [...new Set(registryItems.map((item) => item.category).filter(Boolean))].sort((left, right) => left.localeCompare(right)),
    [registryItems]
  );
  const categoryItems = useMemo(
    () => ['all', ...categoryValues].map((category) => ({
      value: category,
      label: category === 'all'
        ? localeService.t('settings-ui.mcp-client.marketplace-category-all')
        : category,
    })),
    [categoryValues, localeService]
  );

  const handleAddServerClick = useCallback(() => {
    setDialogState({ mode: 'create' });
  }, []);

  const handleEditServer = useCallback((server: IMcpServer) => {
    setDialogState({ mode: 'edit', server });
  }, []);

  const handleMarketplaceInstall = useCallback((registryItem: IMcpRegistryItem) => {
    setDialogState({ mode: 'marketplace', registryItem });
  }, []);

  const handleDialogSubmitted = useCallback(async () => {
    setSubView('installed');
    await loadServers();
  }, [loadServers]);

  useEffect(() => {
    if (activeCategory !== 'all' && !categoryValues.includes(activeCategory)) {
      setActiveCategory('all');
    }
  }, [activeCategory, categoryValues]);

  return (
    <SettingsSection
      title={localeService.t('settings-ui.mcp-client.section-title')}
      description={localeService.t('settings-ui.mcp-client.section-description')}
    >
      <Tabs
        value={subView}
        onValueChange={(value) => value && setSubView(value as McpClientSubView)}
        className="tm:gap-3 tm:py-3"
      >
        <div className="tm:flex tm:flex-wrap tm:items-center tm:justify-between tm:gap-3">
          <TabsList>
            <TabsTrigger value="marketplace">
              <Store />
              {localeService.t('settings-ui.mcp-client.sub-view-marketplace')}
            </TabsTrigger>
            <TabsTrigger value="installed">
              <Unplug />
              {localeService.t('settings-ui.mcp-client.sub-view-installed')}
            </TabsTrigger>
          </TabsList>

          <div className="tm:flex tm:items-center tm:gap-3 tm:text-small tm:text-fg-muted">
            <span>{localeService.t('settings-ui.mcp-client.installed-count', String(servers.length))}</span>
            <span>{localeService.t('settings-ui.mcp-client.connected-count', String(connectedCount))}</span>
            <Button variant="primary" onClick={handleAddServerClick}>
              <Plus className="tm:size-3.5" />
              {localeService.t('settings-ui.mcp-client.add-server')}
            </Button>
          </div>
        </div>

        {subView === 'marketplace' && (
          <div className="tm:flex tm:items-center tm:gap-2">
            <InputGroup className="tm:flex-1">
              <InputGroupInput
                placeholder={localeService.t('settings-ui.mcp-client.marketplace-search-placeholder')}
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
              <InputGroupAddon>
                <Search className="tm:size-3.5" />
              </InputGroupAddon>
            </InputGroup>

            <Select
              value={activeCategory}
              onValueChange={(value) => setActiveCategory(value as McpMarketplaceCategory)}
            >
              <SelectTrigger className="tm:w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categoryItems.map((category) => (
                  <SelectItem key={category.value} value={category.value}>
                    {category.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <TabsContent value="marketplace">
          <McpMarketplace
            registryItems={registryItems}
            installedServers={servers}
            searchQuery={searchQuery}
            activeCategory={activeCategory}
            onInstallClick={handleMarketplaceInstall}
          />
        </TabsContent>

        <TabsContent value="installed">
          <McpInstalled
            servers={servers}
            onServersChanged={loadServers}
            onAddServerClick={handleAddServerClick}
            onEditServer={handleEditServer}
          />
        </TabsContent>
      </Tabs>

      <AddMcpServerDialog
        open={dialogState !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDialogState(null);
          }
        }}
        onSubmitted={handleDialogSubmitted}
        mode={dialogState?.mode ?? 'create'}
        server={dialogState?.mode === 'edit' ? dialogState.server : null}
        registryItem={dialogState?.mode === 'marketplace' ? dialogState.registryItem : null}
      />
    </SettingsSection>
  );
}
