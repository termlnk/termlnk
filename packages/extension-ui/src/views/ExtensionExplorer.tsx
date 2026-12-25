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

import type { IExtensionDescription } from '@termlnk/extension';
import { ILogService, LocaleService } from '@termlnk/core';
import { Button, Tabs, TabsContent, TabsList, TabsTrigger, useDependency } from '@termlnk/design';
import { IExtensionService } from '@termlnk/extension';
import { IExtensionManagementService } from '@termlnk/rpc-client';
import { ExplorerEmpty, ExplorerHeader } from '@termlnk/ui';
import { Blocks, Download, FolderOpen, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ExtensionListItem } from './ExtensionListItem';
import { ExtensionMarketplace } from './ExtensionMarketplace';
import { InstallFromNpmDialog } from './InstallFromNpmDialog';

type ExtensionTab = 'installed' | 'marketplace';

export function ExtensionExplorer() {
  const extensionService = useDependency(IExtensionService);
  const extensionManagementService = useDependency(IExtensionManagementService);
  const localeService = useDependency(LocaleService);
  const logService = useDependency(ILogService);

  const [extensions, setExtensions] = useState<IExtensionDescription[]>(() => extensionService.getExtensions());
  const [activeTab, setActiveTab] = useState<ExtensionTab>('installed');
  const [installDialogOpen, setInstallDialogOpen] = useState(false);

  const refreshList = useCallback(() => {
    setExtensions(extensionService.getExtensions());
  }, [extensionService]);

  useEffect(() => {
    const sub = extensionService.onChange$.subscribe(() => refreshList());
    return () => sub.unsubscribe();
  }, [extensionService, refreshList]);

  const handleLoadLocal = useCallback(async () => {
    try {
      const result = await extensionManagementService.showOpenDirectoryDialog(
        localeService.t('extension-ui.action.selectDirectory')
      );

      if (result.canceled || !result.path) {
        return;
      }

      await extensionService.loadLocalExtension(result.path);
    } catch (err) {
      logService.error('[ExtensionExplorer]', 'Failed to load local extension:', err);
    }
  }, [extensionManagementService, extensionService, localeService, logService]);

  const handleEnable = useCallback(async (id: string) => {
    await extensionService.enableExtension(id);
  }, [extensionService]);

  const handleDisable = useCallback(async (id: string) => {
    await extensionService.disableExtension(id);
  }, [extensionService]);

  const handleUninstall = useCallback(async (id: string) => {
    const ext = extensionService.getExtension(id);
    if (ext?.isDev) {
      await extensionService.removeLocalExtension(id);
    } else {
      await extensionService.uninstallExtension(id);
    }
  }, [extensionService]);

  const handleReload = useCallback(async (id: string) => {
    await extensionService.reloadExtension(id);
  }, [extensionService]);

  return (
    <div className="tm:flex tm:h-full tm:flex-col tm:bg-chrome">
      <ExplorerHeader title={localeService.t('extension-ui.menu.extensions')}>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setInstallDialogOpen(true)}
          title={localeService.t('extension-ui.action.installFromNpm')}
        >
          <Download strokeWidth={1.5} />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={handleLoadLocal}
          title={localeService.t('extension-ui.action.loadLocal')}
        >
          <FolderOpen strokeWidth={1.5} />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={refreshList}
          title={localeService.t('extension-ui.action.refresh')}
        >
          <RefreshCw strokeWidth={1.5} />
        </Button>
      </ExplorerHeader>

      <Tabs
        value={activeTab}
        onValueChange={(value) => value && setActiveTab(value as ExtensionTab)}
        className="tm:min-h-0 tm:flex-1 tm:gap-0"
      >
        <div className="tm:shrink-0 tm:border-b tm:border-divider tm:px-gutter tm:py-2">
          <TabsList className="tm:w-full">
            <TabsTrigger value="installed" className="tm:flex-1">
              {localeService.t('extension-ui.tab.installed')}
            </TabsTrigger>
            <TabsTrigger value="marketplace" className="tm:flex-1">
              {localeService.t('extension-ui.tab.marketplace')}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="installed" className="tm:flex tm:min-h-0 tm:flex-col tm:overflow-y-auto">
          {extensions.length === 0
            ? (
              <ExplorerEmpty icon={<Blocks size={26} strokeWidth={1.4} />} text={localeService.t('extension-ui.empty')} />
            )
            : (
              <div className="tm:divide-y tm:divide-divider tm:border-b tm:border-divider">
                {extensions.map((ext) => (
                  <ExtensionListItem
                    key={ext.id}
                    extension={ext}
                    onEnable={handleEnable}
                    onDisable={handleDisable}
                    onUninstall={handleUninstall}
                    onReload={handleReload}
                  />
                ))}
              </div>
            )}
        </TabsContent>

        <TabsContent value="marketplace" className="tm:min-h-0">
          <ExtensionMarketplace />
        </TabsContent>
      </Tabs>

      <InstallFromNpmDialog
        open={installDialogOpen}
        onOpenChange={setInstallDialogOpen}
      />
    </div>
  );
}
