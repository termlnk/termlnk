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

import type { DragEndEvent } from '@dnd-kit/core';
import type { BrowserNavigationAction } from '../services/browser.service';
import { closestCenter, DndContext, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { restrictToHorizontalAxis, restrictToParentElement } from '@dnd-kit/modifiers';
import { horizontalListSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { IContextService, LocaleService } from '@termlnk/core';
import { Button, cn, useDependency, useObservable } from '@termlnk/design';
import { IExternalLinkService } from '@termlnk/ui';
import { ArrowLeft, ArrowRight, ExternalLink, Plus, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BROWSER_FOCUSED_CONTEXT } from '../common/constants';
import { IBrowserService } from '../services/browser.service';
import { BrowserAddressBar } from './BrowserAddressBar';
import { BrowserSurface } from './BrowserSurface';
import { BrowserTabItem } from './BrowserTabItem';

export function BrowserPanel() {
  const localeService = useDependency(LocaleService);
  const contextService = useDependency(IContextService);
  const browser = useDependency(IBrowserService);
  const externalLinkService = useDependency(IExternalLinkService);
  const tabs = useObservable(browser.tabs$, []);
  const activeId = useObservable(browser.activeTabId$, null);
  const active = tabs.find((t) => t.id === activeId) ?? null;

  const tabIds = useMemo(() => tabs.map((t) => t.id), [tabs]);
  // A <webview> reloads when moved in the DOM, so surfaces stay in creation order
  // (ids carry a monotonic sequence) no matter how the tab strip is sorted.
  const surfaceTabs = useMemo(
    () => [...tabs].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })),
    [tabs]
  );

  // The distance threshold keeps plain clicks selecting tabs instead of starting a drag.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  // Guest pages swallow pointer events, so webviews ignore the pointer while a tab is dragged.
  const [draggingTab, setDraggingTab] = useState(false);
  const handleDragEnd = useCallback(({ active, over }: DragEndEvent) => {
    setDraggingTab(false);
    if (!over || active.id === over.id) {
      return;
    }
    browser.moveTab(String(active.id), browser.tabs.findIndex((t) => t.id === over.id));
  }, [browser]);

  const containerRef = useRef<HTMLDivElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (tabs.length === 0) {
      browser.newTab();
    }
  }, [tabs.length, browser]);

  // A blank tab has nothing to show, so the address bar takes focus (Chrome's new tab page behavior).
  const isBlank = active !== null && !active.url;
  useEffect(() => {
    if (isBlank) {
      addressRef.current?.focus();
    }
  }, [activeId, isBlank]);

  useEffect(() => {
    const sub = browser.focusAddressRequest$.subscribe(() => {
      addressRef.current?.focus();
      addressRef.current?.select();
    });
    return () => sub.unsubscribe();
  }, [browser]);

  const go = useCallback((value: string) => {
    if (activeId) {
      browser.navigate(activeId, value);
    }
  }, [activeId, browser]);

  const navigate = useCallback((action: BrowserNavigationAction) => {
    if (activeId) {
      browser.requestNavigation(activeId, action);
    }
  }, [activeId, browser]);

  const handleFocus = useCallback(() => {
    contextService.setContextValue(BROWSER_FOCUSED_CONTEXT, true);
  }, [contextService]);

  const handleBlur = useCallback((e: React.FocusEvent) => {
    if (containerRef.current && !containerRef.current.contains(e.relatedTarget as Node)) {
      contextService.setContextValue(BROWSER_FOCUSED_CONTEXT, false);
    }
  }, [contextService]);

  useEffect(() => () => {
    contextService.setContextValue(BROWSER_FOCUSED_CONTEXT, false);
  }, [contextService]);

  const openExternal = useCallback(() => {
    if (active?.url) {
      externalLinkService.openExternal(active.url);
    }
  }, [active?.url, externalLinkService]);

  const newTabLabel = localeService.t('browser-ui.new-tab');
  const closeTabLabel = localeService.t('browser-ui.close-tab');

  return (
    <div
      ref={containerRef}
      className="tm:flex tm:h-full tm:min-w-0 tm:flex-col tm:bg-black"
      onFocus={handleFocus}
      onBlur={handleBlur}
      tabIndex={-1}
    >
      <div
        role="tablist"
        className={cn('tm:flex tm:h-8.5 tm:shrink-0 tm:scrollbar-none tm:items-stretch tm:overflow-x-auto tm:px-1')}
      >
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[restrictToHorizontalAxis, restrictToParentElement]}
          onDragStart={() => setDraggingTab(true)}
          onDragCancel={() => setDraggingTab(false)}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={tabIds} strategy={horizontalListSortingStrategy}>
            {tabs.map((tab) => (
              <BrowserTabItem
                key={tab.id}
                tab={tab}
                label={tab.title || newTabLabel}
                closeTitle={closeTabLabel}
                isActive={tab.id === activeId}
                onSelect={() => browser.setActiveTab(tab.id)}
                onClose={() => browser.closeTab(tab.id)}
              />
            ))}
          </SortableContext>
        </DndContext>
        <div className="tm:flex tm:shrink-0 tm:items-center tm:pl-0.5">
          <ToolbarButton title={newTabLabel} onClick={() => browser.newTab()}>
            <Plus size={14} strokeWidth={1.5} />
          </ToolbarButton>
        </div>
      </div>

      <div
        className={cn('tm:flex tm:h-9.5 tm:shrink-0 tm:items-center tm:gap-0.5 tm:border-b tm:border-line tm:px-1.5')}
      >
        <ToolbarButton
          title={localeService.t('browser-ui.back')}
          disabled={!active?.canGoBack}
          onClick={() => navigate('back')}
        >
          <ArrowLeft size={14} strokeWidth={1.5} />
        </ToolbarButton>
        <ToolbarButton
          title={localeService.t('browser-ui.forward')}
          disabled={!active?.canGoForward}
          onClick={() => navigate('forward')}
        >
          <ArrowRight size={14} strokeWidth={1.5} />
        </ToolbarButton>
        <ToolbarButton
          title={localeService.t('browser-ui.reload')}
          disabled={!active?.url}
          onClick={() => navigate('reload')}
        >
          <RotateCw size={14} strokeWidth={1.5} />
        </ToolbarButton>

        {active
          ? (
            <BrowserAddressBar
              tabId={active.id}
              url={active.url}
              favicon={active.favicon}
              loading={active.loading}
              placeholder={localeService.t('browser-ui.address-placeholder')}
              inputRef={addressRef}
              onSubmit={go}
            />
          )
          : <div className="tm:flex-1" />}

        <ToolbarButton
          title={localeService.t('browser-ui.open-external')}
          disabled={!active?.url}
          onClick={openExternal}
        >
          <ExternalLink size={14} strokeWidth={1.5} />
        </ToolbarButton>
      </div>

      <div
        className={cn('tm:relative tm:min-h-0 tm:flex-1', {
          'tm:pointer-events-none': draggingTab,
        })}
      >
        {surfaceTabs.map((tab) => (
          <div
            key={tab.id}
            className={cn('tm:absolute tm:inset-0', {
              'tm:pointer-events-none tm:invisible': tab.id !== activeId,
            })}
          >
            {tab.url && <BrowserSurface tabId={tab.id} url={tab.url} active={tab.id === activeId} />}
          </div>
        ))}
        {tabs.length === 0 && (
          <div className="tm:flex tm:h-full tm:items-center tm:justify-center tm:text-xs tm:text-grey">
            {localeService.t('browser-ui.empty')}
          </div>
        )}
      </div>
    </div>
  );
}

function ToolbarButton({
  children,
  title,
  disabled,
  onClick,
}: {
  children: React.ReactNode;
  title: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className="
        tm:rounded-lg tm:text-light-grey
        tm:disabled:opacity-35
      "
    >
      {children}
    </Button>
  );
}
