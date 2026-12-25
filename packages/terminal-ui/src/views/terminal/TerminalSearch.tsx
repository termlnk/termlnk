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

import type { ISearchDecorationOptions, ISearchOptions } from '@xterm/addon-search';
import type { ITerminalOptions } from '@xterm/xterm';
import type { ChangeEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { ITerminalSearchRequest } from './use-terminal-search';
import { LocaleService } from '@termlnk/core';
import { Button, cn, InputGroup, InputGroupAddon, InputGroupInput, Toggle, useDependency } from '@termlnk/design';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

export function buildSearchDecorations(theme?: ITerminalOptions['theme']): ISearchDecorationOptions {
  const match = normalizeHex(theme?.yellow)
    || normalizeHex(theme?.brightYellow)
    || '#d7ba7d';
  const active = normalizeHex(theme?.blue)
    || normalizeHex(theme?.brightBlue)
    || '#569cd6';
  const activeBorder = normalizeHex(theme?.cyan)
    || normalizeHex(theme?.brightCyan)
    || '#4ec9b0';

  return {
    matchBackground: match,
    matchBorder: match,
    matchOverviewRuler: match,
    activeMatchBackground: active,
    activeMatchBorder: activeBorder,
    activeMatchColorOverviewRuler: active,
  };
}

function normalizeHex(color?: string): string | null {
  if (!color) {
    return null;
  }
  const value = color.trim();
  return /^#[\da-fA-F]{6}$/.test(value) ? value : null;
}

export interface ITerminalSearchProps {
  isOpen: boolean;
  request?: ITerminalSearchRequest | null;
  isActive?: boolean;
  resultCount: number;
  theme?: ITerminalOptions['theme'];
  onClose: () => void;
  onSearch: (text: string, direction: 'next' | 'previous', options?: ISearchOptions) => boolean;
  onClearSearch: () => void;
}

type SearchState = 'idle' | 'found' | 'not-found';
const AUTO_SEARCH_DELAY_MS = 80;

export function TerminalSearch({ isOpen, request, isActive = true, resultCount, theme, onClose, onSearch, onClearSearch }: ITerminalSearchProps) {
  const localeService = useDependency(LocaleService);
  const [searchText, setSearchText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [regex, setRegex] = useState(false);
  const [searchState, setSearchState] = useState<SearchState>('idle');
  const panelRef = useRef<HTMLDivElement>(null);
  const hasQuery = searchText.trim().length > 0;

  useEffect(() => {
    if (request) {
      setSearchText(request.text);
    }
  }, [request]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const timer = window.setTimeout(() => {
      const input = panelRef.current?.querySelector<HTMLInputElement>('input[data-slot="input-group-control"]');
      input?.focus();
      input?.select();
    }, 40);

    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const buildSearchOptions = useCallback((): ISearchOptions => ({
    caseSensitive,
    wholeWord,
    regex,
    decorations: buildSearchDecorations(theme),
  }), [caseSensitive, wholeWord, regex, theme]);

  const handleSearch = useCallback((direction: 'next' | 'previous', queryOverride?: string) => {
    const query = (queryOverride ?? searchText).trim();
    if (!query.length) {
      setSearchState('idle');
      return false;
    }

    const found = onSearch(query, direction, buildSearchOptions());
    setSearchState(found ? 'found' : 'not-found');
    return found;
  }, [searchText, onSearch, buildSearchOptions]);

  // Live search while typing, aligned with VSCode behavior.
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const query = searchText.trim();
    if (!query.length) {
      setSearchState('idle');
      onClearSearch();
      return;
    }

    const timer = window.setTimeout(() => {
      handleSearch('next', query);
    }, AUTO_SEARCH_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [isOpen, searchText, handleSearch, onClearSearch]);

  const handleInputChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setSearchText(e.target.value);
  }, []);

  const handleClose = useCallback(() => {
    onClearSearch();
    setSearchText('');
    setSearchState('idle');
    onClose();
  }, [onClearSearch, onClose]);

  // Close on Escape even if focus leaves the input while search is open.
  useEffect(() => {
    if (!isOpen || !isActive) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') {
        return;
      }
      e.preventDefault();
      handleClose();
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [isOpen, isActive, handleClose]);

  const handleKeyDown = useCallback((e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleClose();
      return;
    }

    if (e.key !== 'Enter') {
      return;
    }

    e.preventDefault();
    handleSearch(e.shiftKey ? 'previous' : 'next');
  }, [handleSearch, handleClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      ref={panelRef}
      className={cn(
        'tm:absolute tm:top-3 tm:right-3 tm:z-50 tm:w-90 tm:max-w-[calc(100vw-0.75rem)]',
        'tm:animate-in tm:duration-100 tm:fade-in tm:slide-in-from-top-1',
        'tm:flex tm:items-center tm:gap-0.5 tm:rounded-lg tm:bg-popover tm:p-1 tm:shadow-popover'
      )}
    >
      <InputGroup className="tm:mr-0.5 tm:h-row tm:flex-1">
        <InputGroupInput
          type="text"
          value={searchText}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={localeService.t('terminal-ui.search.placeholder')}
          aria-invalid={searchState === 'not-found'}
          className="tm:h-full"
        />
        <InputGroupAddon align="inline-end" className="tm:gap-0 tm:py-0 tm:pr-0.5 tm:pl-0">
          <div className="tm:flex tm:items-center tm:gap-px">
            <SearchOption
              label="Aa"
              checked={caseSensitive}
              onChange={setCaseSensitive}
              title={localeService.t('terminal-ui.search.match-case')}
            />
            <SearchOption
              label="ab"
              checked={wholeWord}
              onChange={setWholeWord}
              title={localeService.t('terminal-ui.search.whole-word')}
            />
            <SearchOption
              label=".*"
              checked={regex}
              onChange={setRegex}
              title={localeService.t('terminal-ui.search.regex')}
            />
          </div>
        </InputGroupAddon>
      </InputGroup>

      <div
        className={cn(
          'tm:flex tm:h-6 tm:min-w-6 tm:items-center tm:justify-center tm:text-small tm:leading-none tm:tabular-nums',
          {
            'tm:text-fg-subtle': !hasQuery,
            'tm:text-red': hasQuery && resultCount === 0,
            'tm:text-fg-muted': hasQuery && resultCount > 0,
          }
        )}
      >
        {hasQuery ? resultCount : ''}
      </div>

      <SearchButton
        direction="previous"
        disabled={!hasQuery}
        onClick={() => handleSearch('previous')}
        title={localeService.t('terminal-ui.search.previous')}
      />
      <SearchButton
        direction="next"
        disabled={!hasQuery}
        onClick={() => handleSearch('next')}
        title={localeService.t('terminal-ui.search.next')}
      />
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={handleClose}
        title={localeService.t('terminal-ui.search.close')}
        className="tm:text-fg-muted"
      >
        <X className="tm:size-3.5" />
      </Button>
    </div>
  );
}

interface ISearchButtonProps {
  direction: 'previous' | 'next';
  disabled: boolean;
  onClick: () => void;
  title: string;
}

function SearchButton({ direction, disabled, onClick, title }: ISearchButtonProps) {
  const Icon = direction === 'previous' ? ChevronUp : ChevronDown;

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="tm:text-fg-muted"
    >
      <Icon className="tm:size-3.5" />
    </Button>
  );
}

interface ISearchOptionProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
}

function SearchOption({ label, checked, onChange, title }: ISearchOptionProps) {
  return (
    <Toggle
      pressed={checked}
      onPressedChange={onChange}
      size="sm"
      aria-label={title}
      title={title}
      className="tm:h-5.5 tm:min-w-5.5 tm:rounded-sm tm:px-0.5 tm:text-caption"
    >
      {label}
    </Toggle>
  );
}
