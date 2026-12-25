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

import type { ISkill, ISkillRepository } from '@termlnk/agent';
import { ISkillService } from '@termlnk/agent';
import { LocaleService } from '@termlnk/core';
import { Button, cn, InputGroup, InputGroupAddon, InputGroupInput, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SettingsPage, SettingsSection, Tabs, TabsContent, TabsList, TabsTrigger, useDependency } from '@termlnk/design';
import { GitBranch, Plus, RefreshCw, Search, Store, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AddSkillRepositoryDialog } from './skill/AddSkillRepositoryDialog';
import { EditSkillRepositoryDialog } from './skill/EditSkillRepositoryDialog';
import { SkillInstalled } from './skill/SkillInstalled';
import { SkillMarketplace } from './skill/SkillMarketplace';
import { SkillRepositories } from './skill/SkillRepositories';

type SkillSubView = 'marketplace' | 'installed' | 'repositories';

export function SkillTab() {
  const localeService = useDependency(LocaleService);
  const skillService = useDependency(ISkillService);

  const [subView, setSubView] = useState<SkillSubView>('marketplace');
  const [skills, setSkills] = useState<ISkill[]>([]);
  const [repositories, setRepositories] = useState<ISkillRepository[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeRepositoryId, setActiveRepositoryId] = useState('all');
  const [marketplaceRepositoryId, setMarketplaceRepositoryId] = useState('all');
  const [marketplaceCount, setMarketplaceCount] = useState(0);
  const [repositorySkillCounts, setRepositorySkillCounts] = useState<Record<string, number>>({});
  const [addRepositoryOpen, setAddRepositoryOpen] = useState(false);
  const [editingRepository, setEditingRepository] = useState<ISkillRepository | null>(null);

  const loadSkills = useCallback(async () => {
    try {
      const all = await skillService.getAll();
      setSkills(all);
    } catch {
      setSkills([]);
    }
  }, [skillService]);

  const loadRepositories = useCallback(async () => {
    try {
      const all = await skillService.getRepositories();
      setRepositories(all);
    } catch {
      setRepositories([]);
    }
  }, [skillService]);

  useEffect(() => {
    loadSkills();
    loadRepositories();
  }, [loadRepositories, loadSkills]);

  useEffect(() => {
    let cancelled = false;

    skillService.getRepositoryMarketplaceItems().then((items) => {
      if (cancelled) {
        return;
      }

      const counts = items.reduce<Record<string, number>>((result, item) => {
        result[item.repositoryId] = (result[item.repositoryId] ?? 0) + 1;
        return result;
      }, {});

      setRepositorySkillCounts(counts);
    }).catch(() => {
      if (!cancelled) {
        setRepositorySkillCounts({});
      }
    });

    return () => {
      cancelled = true;
    };
  }, [repositories, skillService]);

  useEffect(() => {
    if (activeRepositoryId === 'all' || activeRepositoryId === 'local') {
      return;
    }

    if (!repositories.some((repository) => repository.id === activeRepositoryId)) {
      setActiveRepositoryId('all');
    }
  }, [activeRepositoryId, repositories]);

  useEffect(() => {
    if (marketplaceRepositoryId === 'all') {
      return;
    }

    if (!repositories.some((repository) => repository.id === marketplaceRepositoryId)) {
      setMarketplaceRepositoryId('all');
    }
  }, [marketplaceRepositoryId, repositories]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await skillService.refresh();
      await Promise.all([loadSkills(), loadRepositories()]);
    } finally {
      setIsRefreshing(false);
    }
  }, [loadRepositories, loadSkills, skillService]);

  const handleRepositoriesChanged = useCallback(async () => {
    await Promise.all([loadSkills(), loadRepositories()]);
  }, [loadRepositories, loadSkills]);

  const handleRepositoryAdded = useCallback(async (repository: ISkillRepository) => {
    setSubView('marketplace');
    setMarketplaceRepositoryId(repository.id);
    await handleRepositoriesChanged();
  }, [handleRepositoriesChanged]);

  const handleRepositoryUpdated = useCallback(async (repository: ISkillRepository, previousRepositoryId: string) => {
    if (activeRepositoryId === previousRepositoryId) {
      setActiveRepositoryId(repository.id);
    }

    if (marketplaceRepositoryId === previousRepositoryId) {
      setMarketplaceRepositoryId(repository.id);
    }

    await handleRepositoriesChanged();
  }, [activeRepositoryId, handleRepositoriesChanged, marketplaceRepositoryId]);

  const marketplaceRepositoryFilterOptions = useMemo(
    () => [
      { value: 'all', label: localeService.t('settings-ui.skill.repository-filter-all') },
      ...repositories.map((repository) => ({
        value: repository.id,
        label: repository.displayName,
      })),
    ],
    [localeService, repositories]
  );

  return (
    <SettingsPage>
      <SettingsSection
        title={localeService.t('settings-ui.skill.section-title')}
        description={localeService.t('settings-ui.skill.section-description')}
      >
        <Tabs
          value={subView}
          onValueChange={(value) => value && setSubView(value as SkillSubView)}
          className="tm:gap-3 tm:py-3"
        >
          <div className="tm:flex tm:flex-wrap tm:items-center tm:justify-between tm:gap-3">
            <TabsList>
              <TabsTrigger value="marketplace">
                <Store />
                {localeService.t('settings-ui.skill.sub-view-marketplace')}
                <span className="tm:text-fg-subtle tm:tabular-nums">{marketplaceCount}</span>
              </TabsTrigger>
              <TabsTrigger value="installed">
                <Wand2 />
                {localeService.t('settings-ui.skill.sub-view-installed')}
                <span className="tm:text-fg-subtle tm:tabular-nums">{skills.length}</span>
              </TabsTrigger>
              <TabsTrigger value="repositories">
                <GitBranch />
                {localeService.t('settings-ui.skill.sub-view-repositories')}
                <span className="tm:text-fg-subtle tm:tabular-nums">{repositories.length}</span>
              </TabsTrigger>
            </TabsList>

            <div className="tm:flex tm:items-center tm:gap-2">
              <Button
                variant="outline"
                className={cn({ 'tm:cursor-wait': isRefreshing })}
                onClick={handleRefresh}
                disabled={isRefreshing}
              >
                <RefreshCw className={cn('tm:size-3.5', { 'tm:animate-spin': isRefreshing })} />
                {localeService.t('settings-ui.skill.refresh')}
              </Button>

              <Button variant="primary" onClick={() => setAddRepositoryOpen(true)}>
                <Plus className="tm:size-3.5" />
                {localeService.t('settings-ui.skill.add-repository')}
              </Button>
            </div>
          </div>

          {subView === 'marketplace' && (
            <div className="tm:flex tm:items-center tm:gap-2">
              <InputGroup className="tm:flex-1">
                <InputGroupInput
                  placeholder={localeService.t('settings-ui.skill.marketplace-search-placeholder')}
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
                <InputGroupAddon>
                  <Search className="tm:size-3.5" />
                </InputGroupAddon>
              </InputGroup>

              <Select value={marketplaceRepositoryId} onValueChange={setMarketplaceRepositoryId}>
                <SelectTrigger className="tm:w-55">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {marketplaceRepositoryFilterOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <TabsContent value="installed">
            <SkillInstalled
              skills={skills}
              repositories={repositories}
              searchQuery={searchQuery}
              activeRepositoryId={activeRepositoryId}
              onSkillsChanged={loadSkills}
            />
          </TabsContent>

          <TabsContent value="marketplace">
            <SkillMarketplace
              installedSkills={skills}
              repositories={repositories}
              searchQuery={searchQuery}
              repositoryFilterId={marketplaceRepositoryId}
              onCountChange={setMarketplaceCount}
              onInstalled={loadSkills}
            />
          </TabsContent>

          <TabsContent value="repositories">
            <SkillRepositories
              repositories={repositories}
              repositorySkillCounts={repositorySkillCounts}
              activeRepositoryId={activeRepositoryId}
              onRepositorySelect={setActiveRepositoryId}
              onRepositoryEdit={setEditingRepository}
              onRepositoriesChanged={handleRepositoriesChanged}
            />
          </TabsContent>
        </Tabs>

        <AddSkillRepositoryDialog
          open={addRepositoryOpen}
          onOpenChange={setAddRepositoryOpen}
          onAdded={handleRepositoryAdded}
        />

        <EditSkillRepositoryDialog
          open={!!editingRepository}
          repository={editingRepository}
          onOpenChange={(open) => !open && setEditingRepository(null)}
          onUpdated={handleRepositoryUpdated}
        />
      </SettingsSection>
    </SettingsPage>
  );
}
