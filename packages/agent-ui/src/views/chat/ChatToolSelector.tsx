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

import type { AgentToolCategory, IMcpRemoteTool, IMcpServer, McpConnectionStatus } from '@termlnk/agent';
import type { ReactNode } from 'react';
import { IMcpService } from '@termlnk/agent';
import { ILogService, LocaleService } from '@termlnk/core';
import { Button, Checkbox, cn, Collapsible, CollapsibleContent, CollapsibleTrigger, HoverCard, HoverCardContent, HoverCardTrigger, HoverPanel, HoverPanelBody, HoverPanelContent, HoverPanelFooter, HoverPanelHeader, HoverPanelTrigger, Switch, useDependency } from '@termlnk/design';
import { Check, ChevronDown, ChevronRight, FolderOpen, Globe, Loader2, Plug2, RefreshCw, Server, Sparkles, TerminalSquare, Wrench } from 'lucide-react';
import { startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import { useSessionSelection } from './use-session-selection';

interface IChatSelectableTool {
  id: string;
  name: string;
  label?: string;
  description: string;
  serverId: string;
  serverName: string;
  category: AgentToolCategory;
}

const CATEGORY_ORDER: Record<AgentToolCategory, number> = {
  network: 0,
  terminal: 1,
  host: 2,
  file: 3,
  mcp: 4,
  skill: 5,
  other: 6,
};

const CATEGORY_META: Record<AgentToolCategory, { icon: typeof Globe; labelKey: string }> = {
  network: { icon: Globe, labelKey: 'agent-ui.chat.tools-category-network' },
  terminal: { icon: TerminalSquare, labelKey: 'agent-ui.chat.tools-category-terminal' },
  host: { icon: Server, labelKey: 'agent-ui.chat.tools-category-host' },
  file: { icon: FolderOpen, labelKey: 'agent-ui.chat.tools-category-file' },
  mcp: { icon: Plug2, labelKey: 'agent-ui.chat.tools-category-mcp' },
  skill: { icon: Sparkles, labelKey: 'agent-ui.chat.tools-category-skill' },
  other: { icon: Wrench, labelKey: 'agent-ui.chat.tools-category-other' },
};

const SERVER_STATUS_ORDER: Record<McpConnectionStatus, number> = {
  connected: 0,
  connecting: 1,
  error: 2,
  disconnected: 3,
};

const BUILTIN_SERVER_ID = '__builtin__';

function translateBuiltinTool(localeService: LocaleService, tool: IChatSelectableTool, field: 'label' | 'description'): string | undefined {
  if (tool.serverId !== BUILTIN_SERVER_ID) {
    return undefined;
  }
  const i18nKey = `agent-ui.chat.builtin-tool.${tool.name}.${field}`;
  const resolved = localeService.t(i18nKey);
  return resolved === i18nKey ? undefined : resolved;
}

function resolveToolLabel(localeService: LocaleService, tool: IChatSelectableTool): string {
  return translateBuiltinTool(localeService, tool, 'label') ?? tool.label ?? tool.name;
}

function resolveToolDescription(localeService: LocaleService, tool: IChatSelectableTool): string {
  return translateBuiltinTool(localeService, tool, 'description') ?? (tool.description || tool.serverName);
}

function categorizeTool(tool: IMcpRemoteTool): AgentToolCategory {
  return tool.category ?? (tool.serverId === BUILTIN_SERVER_ID ? 'other' : 'mcp');
}

function sortTools(tools: IChatSelectableTool[]): IChatSelectableTool[] {
  return [...tools].sort((a, b) => {
    const categoryDelta = CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category];
    if (categoryDelta !== 0) {
      return categoryDelta;
    }

    const serverDelta = a.serverName.localeCompare(b.serverName);
    if (serverDelta !== 0) {
      return serverDelta;
    }

    return a.name.localeCompare(b.name);
  });
}

function sortServers(servers: IMcpServer[]): IMcpServer[] {
  return [...servers].sort((a, b) => {
    const enabledDelta = Number(b.enabled) - Number(a.enabled);
    if (enabledDelta !== 0) {
      return enabledDelta;
    }

    const statusDelta = SERVER_STATUS_ORDER[a.status] - SERVER_STATUS_ORDER[b.status];
    if (statusDelta !== 0) {
      return statusDelta;
    }

    return a.name.localeCompare(b.name);
  });
}

export function ChatToolSelector() {
  const logService = useDependency(ILogService);
  const mcpService = useDependency(IMcpService);
  const localeService = useDependency(LocaleService);

  const [tools, setTools] = useState<IChatSelectableTool[]>([]);
  const [servers, setServers] = useState<IMcpServer[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pendingServerIds, setPendingServerIds] = useState<Record<string, boolean>>({});
  const [isServerSectionOpen, setIsServerSectionOpen] = useState(false);

  const loadTools = useCallback(async () => {
    setIsRefreshing(true);

    try {
      const nextServers = sortServers(await mcpService.servers());

      const toolGroups = await Promise.all(
        nextServers
          .filter((server) => server.enabled)
          .map(async (server) => mcpService.getTools(server.id))
      );

      const builtinTools = await mcpService.getBuiltinTools();
      const nextTools = sortTools(
        [...builtinTools, ...toolGroups.flat()].map((tool) => ({
          id: tool.id,
          name: tool.name,
          label: tool.label,
          description: tool.description,
          serverId: tool.serverId,
          serverName: tool.serverName,
          category: categorizeTool(tool),
        }))
      );

      startTransition(() => {
        setServers(nextServers);
        setTools(nextTools);
      });
    } finally {
      setIsRefreshing(false);
    }
  }, [mcpService]);

  useEffect(() => {
    void loadTools();
    const sub = mcpService.onChanged$().subscribe(() => {
      void loadTools();
    });
    return () => sub.unsubscribe();
  }, [loadTools, mcpService]);

  const availableToolIds = useMemo(() => tools.map((tool) => tool.id), [tools]);
  const {
    currentSessionId,
    isSaving,
    selectedIdSet: selectedToolIdSet,
    selectedCount,
    toggle: handleToolToggle,
    selectAll: handleSelectAll,
    clearAll: handleSelectNone,
  } = useSessionSelection('tools', availableToolIds);
  const enabledServerCount = useMemo(() => servers.filter((server) => server.enabled).length, [servers]);
  const groupedTools = useMemo(() => {
    return tools.reduce<Array<{ category: AgentToolCategory; tools: IChatSelectableTool[] }>>((result, tool) => {
      const existing = result.find((item) => item.category === tool.category);
      if (existing) {
        existing.tools.push(tool);
        return result;
      }

      result.push({ category: tool.category, tools: [tool] });
      return result;
    }, []);
  }, [tools]);
  const triggerCountLabel = selectedCount > 99 ? '99+' : String(selectedCount);
  const enabledServerCountLabel = enabledServerCount > 99 ? '99+' : String(enabledServerCount);

  const setServerEnabled = useCallback((serverId: string, enabled: boolean) => {
    startTransition(() => {
      setServers((prev) => sortServers(prev.map((server) => (
        server.id === serverId ? { ...server, enabled } : server
      ))));
    });
  }, []);

  const handleServerToggle = useCallback(async (serverId: string, enabled: boolean) => {
    const previousEnabled = servers.find((server) => server.id === serverId)?.enabled;

    setPendingServerIds((prev) => ({ ...prev, [serverId]: true }));
    setServerEnabled(serverId, enabled);

    try {
      await mcpService.enabled(serverId, enabled);
    } catch (error) {
      logService.error('[ChatToolSelector] Failed to update MCP server state:', error);
      if (previousEnabled !== undefined) {
        setServerEnabled(serverId, previousEnabled);
      }
    } finally {
      setPendingServerIds((prev) => {
        const next = { ...prev };
        delete next[serverId];
        return next;
      });
    }
  }, [logService, mcpService, servers, setServerEnabled]);

  return (
    <HoverPanel>
      <HoverPanelTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          className="tm:relative tm:flex tm:size-7 tm:text-fg-muted tm:transition-colors"
          title={localeService.t('agent-ui.chat.tools')}
          aria-label={localeService.t('agent-ui.chat.tools')}
        >
          <Wrench />
          {selectedCount > 0 && (
            <span
              className="
                tm:absolute tm:-top-1 tm:-right-1.5 tm:flex tm:h-3 tm:min-w-3 tm:items-center tm:justify-center
                tm:rounded-full tm:bg-blue tm:px-0.5 tm:text-badge tm:text-on-blue
              "
            >
              {triggerCountLabel}
            </span>
          )}
        </Button>
      </HoverPanelTrigger>

      <HoverPanelContent
        side="top"
        align="start"
        className="tm:min-h-90 tm:w-70 tm:min-w-65 tm:border-border tm:p-0 tm:shadow-md"
      >
        <HoverPanelHeader
          className="
            tm:grid tm:min-h-10 tm:grid-cols-[minmax(0,1fr)_auto] tm:items-center tm:gap-x-1 tm:gap-y-1.5 tm:px-3
            tm:py-1.5 tm:select-none
          "
        >
          <div className="tm:flex tm:min-w-0 tm:items-center tm:gap-1">
            <div
              className="tm:flex tm:size-4 tm:shrink-0 tm:items-center tm:justify-center tm:text-fg-muted"
            >
              <Wrench className="tm:size-3" />
            </div>
            <div className="tm:min-w-0">
              <div className="tm:text-small tm:font-semibold tm:text-fg">
                {localeService.t('agent-ui.chat.tools')}
              </div>
            </div>
          </div>

          <div className="tm:flex tm:items-center tm:gap-1.5">
            <Button
              variant="ghost"
              size="xs"
              className="
                tm:h-auto tm:px-0 tm:text-caption tm:font-normal tm:text-fg-muted
                tm:hover:bg-transparent tm:hover:text-fg
              "
              onClick={handleSelectAll}
              disabled={tools.length === 0 || selectedCount === tools.length}
            >
              {localeService.t('agent-ui.chat.tools-select-all')}
            </Button>

            <span className="tm:text-caption tm:text-border">|</span>

            <Button
              variant="ghost"
              size="xs"
              className="
                tm:h-auto tm:px-0 tm:text-caption tm:font-normal tm:text-fg-muted
                tm:hover:bg-transparent tm:hover:text-fg
              "
              onClick={handleSelectNone}
              disabled={selectedCount === 0}
            >
              {localeService.t('agent-ui.chat.tools-clear-all')}
            </Button>
          </div>

          <div className="tm:col-span-2 tm:text-caption/3.5 tm:text-fg-muted">
            {localeService.t('agent-ui.chat.tools-hint')}
          </div>
        </HoverPanelHeader>

        <HoverPanelBody className="tm:max-h-70 tm:p-0">
          {tools.length === 0
            ? (
              <div
                className="
                  tm:flex tm:flex-col tm:items-center tm:justify-center tm:gap-1.5 tm:px-3 tm:py-12 tm:text-center
                "
              >
                <div className="tm:text-caption tm:font-semibold tm:text-fg">
                  {localeService.t('agent-ui.chat.tools-empty')}
                </div>
                <div className="tm:max-w-full tm:text-caption/4.5 tm:text-fg-muted">
                  {localeService.t('agent-ui.chat.tools-empty-hint')}
                </div>
              </div>
            )
            : (
              <div className="tm:flex tm:flex-col">
                {groupedTools.map(({ category, tools: categoryTools }) => {
                  const meta = CATEGORY_META[category];
                  const Icon = meta.icon;

                  return (
                    <section
                      key={category}
                      className="
                        tm:border-b tm:border-black/6
                        tm:last:border-b-0
                      "
                    >
                      <div
                        className="
                          tm:flex tm:items-center tm:justify-between tm:px-3.5 tm:py-1.5 tm:text-caption
                          tm:font-semibold tm:text-fg-muted tm:select-none
                        "
                      >
                        <div className="tm:flex tm:items-center tm:gap-2">
                          <Icon className="tm:size-3.5" />
                          <span>{localeService.t(meta.labelKey)}</span>
                        </div>
                      </div>

                      <div className="tm:pb-1">
                        {categoryTools.map((tool) => {
                          const checkboxId = `chat-tool-selector-${tool.id}`;
                          const isChecked = selectedToolIdSet.has(tool.id);

                          return (
                            <label
                              key={tool.id}
                              htmlFor={checkboxId}
                              className="
                                tm:flex tm:items-start tm:gap-2 tm:px-3.5 tm:py-1.5 tm:transition-colors
                                tm:hover:bg-one-bg2
                              "
                            >
                              <Checkbox
                                id={checkboxId}
                                checked={isChecked}
                                onCheckedChange={(checked) => handleToolToggle(tool.id, checked === true)}
                                className={cn(`
                                  tm:mt-0.5 tm:size-3.5 tm:rounded-sm tm:border-border
                                  tm:[&_svg]:size-2.5
                                `, {
                                  'tm:data-[state=checked]:border-blue tm:data-[state=checked]:bg-blue': isChecked,
                                })}
                              />

                              <div className="tm:min-w-0 tm:flex-1">
                                <div className="tm:truncate tm:text-small tm:font-semibold tm:text-fg">
                                  {resolveToolLabel(localeService, tool)}
                                </div>
                                <div className="tm:mt-1 tm:line-clamp-2 tm:text-caption/3 tm:text-fg-muted">
                                  {resolveToolDescription(localeService, tool)}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
        </HoverPanelBody>

        <HoverPanelFooter className="tm:p-0">
          <Collapsible
            className={cn('tm:w-full tm:transform')}
            open={isServerSectionOpen}
            onOpenChange={setIsServerSectionOpen}
          >
            <CollapsibleTrigger asChild className={cn('tm:px-3 tm:py-1 tm:select-none')}>
              <div
                className={cn(`
                  tm:flex tm:w-full tm:flex-1 tm:text-fg tm:outline-hidden tm:transition-colors
                  tm:hover:bg-one-bg2
                `)}
              >
                <div
                  className="tm:flex tm:flex-1 tm:items-center tm:gap-2 tm:rounded-lg tm:text-left"
                  aria-label={localeService.t('agent-ui.chat.tools-connected-servers')}
                >
                  {isServerSectionOpen
                    ? <ChevronDown className="tm:size-3 tm:text-fg-muted" />
                    : <ChevronRight className="tm:size-3 tm:text-fg-muted" />}
                  <span className="tm:text-small tm:font-semibold tm:text-fg">
                    {localeService.t('agent-ui.chat.tools-connected-servers')}
                  </span>
                  <span
                    className="
                      tm:inline-flex tm:h-3 tm:items-center tm:justify-center tm:rounded-full tm:bg-blue tm:p-1
                      tm:text-caption tm:text-on-blue
                    "
                  >
                    {enabledServerCountLabel}
                  </span>
                </div>

                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="
                    tm:flex tm:rounded-md tm:text-fg
                    tm:hover:bg-one-bg3
                  "
                  onClick={(event) => {
                    event.stopPropagation();
                    void loadTools();
                  }}
                  disabled={isRefreshing}
                  title={localeService.t('agent-ui.chat.tools-refresh-servers')}
                  aria-label={localeService.t('agent-ui.chat.tools-refresh-servers')}
                >
                  <RefreshCw className={cn('tm:size-3', { 'tm:animate-spin': isRefreshing })} />
                </Button>
              </div>
            </CollapsibleTrigger>

            <CollapsibleContent className="tm:px-5 tm:pb-2">
              <div className="tm:mt-1 tm:text-caption tm:text-fg-muted">
                {localeService.t('agent-ui.chat.tools-connected-servers-hint')}
              </div>

              <div className="tm:mt-3 tm:flex tm:max-h-45 tm:flex-col tm:gap-2 tm:overflow-y-auto">
                {servers.length === 0
                  ? (
                    <div
                      className="tm:rounded-md tm:bg-black tm:px-3.5 tm:py-3 tm:text-caption tm:text-fg-muted"
                    >
                      {localeService.t('agent-ui.chat.tools-connected-servers-empty')}
                    </div>
                  )
                  : servers.map((server) => {
                    const isPending = pendingServerIds[server.id];

                    let statusIcon: ReactNode;
                    if (isPending) {
                      statusIcon = <Loader2 className="tm:size-3 tm:animate-spin" />;
                    } else if (server.status === 'connected') {
                      statusIcon = <Check className="tm:size-2.5" strokeWidth={2.4} />;
                    } else {
                      statusIcon = <span className="tm:size-2 tm:rounded-full tm:bg-current" />;
                    }

                    const statusIndicator = (
                      <div
                        className={cn(
                          'tm:flex tm:size-3 tm:shrink-0 tm:items-center tm:justify-center tm:rounded-full',
                          {
                            'tm:bg-[#e4f4ea] tm:text-[#3d9b63]': server.status === 'connected',
                            'tm:bg-[#fff0d8] tm:text-[#c88b07]': server.status === 'connecting',
                            'tm:bg-[#f8e3e0] tm:text-[#cb5e4b]': server.status === 'error',
                            'tm:bg-[#e8e8e3] tm:text-[#9a9b95]': server.status === 'disconnected',
                          }
                        )}
                      >
                        {statusIcon}
                      </div>
                    );

                    return (
                      <div
                        key={server.id}
                        className={cn(
                          `
                            tm:flex tm:items-center tm:gap-2 tm:rounded-md tm:border tm:px-3.5 tm:py-0.5
                            tm:transition-colors
                          `,
                          {
                            'tm:border-blue/20 tm:bg-blue/5': server.enabled,
                            'tm:border-border': !server.enabled,
                          }
                        )}
                      >
                        <Switch
                          checked={server.enabled}
                          onCheckedChange={(checked) => void handleServerToggle(server.id, checked)}
                          disabled={isPending}
                          className="
                            tm:hover:border-transparent
                            tm:focus-visible:ring-blue/25
                            tm:data-[state=checked]:bg-blue
                          "
                        />

                        <div className="tm:flex tm:min-w-0 tm:flex-1 tm:items-center tm:gap-2">
                          <div className="tm:min-w-0 tm:flex-1">
                            <div className="tm:truncate tm:text-caption tm:font-semibold tm:text-fg">
                              {server.name}
                            </div>
                            <div className="tm:mt-0.5 tm:text-caption tm:text-fg-muted">
                              {localeService.t('agent-ui.chat.tools-connected-server-tools-count', String(server.toolCount))}
                            </div>
                          </div>

                          {server.status === 'error' && server.lastError
                            ? (
                              <HoverCard openDelay={120} closeDelay={120}>
                                <HoverCardTrigger asChild>
                                  <span className="tm:inline-flex tm:shrink-0">
                                    {statusIndicator}
                                  </span>
                                </HoverCardTrigger>
                                <HoverCardContent
                                  side="top"
                                  align="end"
                                  style={{ width: 'max-content', maxWidth: '18rem' }}
                                  className="
                                    tm:rounded-md tm:bg-black tm:p-2 tm:text-caption/4 tm:wrap-break-word tm:text-fg
                                    tm:shadow-lg tm:ring-1 tm:ring-black/20
                                  "
                                >
                                  {server.lastError}
                                </HoverCardContent>
                              </HoverCard>
                            )
                            : statusIndicator}
                        </div>
                      </div>
                    );
                  })}
              </div>

              <div className="tm:mt-2 tm:flex tm:items-center tm:gap-1 tm:text-caption tm:text-fg-muted">
                {isSaving && <Loader2 className="tm:size-3 tm:animate-spin" />}
                <span>
                  {isSaving
                    ? localeService.t('agent-ui.chat.tools-saving')
                    : localeService.t(
                      currentSessionId
                        ? 'agent-ui.chat.tools-session-hint'
                        : 'agent-ui.chat.tools-session-hint-new'
                    )}
                </span>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </HoverPanelFooter>
      </HoverPanelContent>
    </HoverPanel>
  );
}
