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

import type { CursorStyle, ITerminalAppearanceConfig, IWindowTransparencyConfig, TerminalRendererEngine } from '@termlnk/terminal';
import type { ISearchOptions, ISearchResultChangeEvent } from '@xterm/addon-search';
import type { ITerminalOptions, IWindowsPty } from '@xterm/xterm';
import type { RefObject } from 'react';
import type { Subscription } from 'rxjs';
import type { IXtermProgressState } from '../models/terminal-progress.model';
import type { ITerminalInputService } from '../services/terminal-input/terminal-input.service';
import { isMacintosh } from '@termlnk/core';
import { useDependency, useObservable } from '@termlnk/design';
import { DEFAULT_CURSOR_BLINK, DEFAULT_CURSOR_STYLE, DEFAULT_FONT_FAMILY, DEFAULT_FONT_SIZE, DEFAULT_LETTER_SPACING, DEFAULT_TERMINAL_CONFIG, DEFAULT_TERMINAL_RENDERER_ENGINE, DEFAULT_TERMINAL_WORD_SEPARATOR, ITerminalConfigService } from '@termlnk/terminal';
import { fromFontFaceSetEvent, IExternalLinkService } from '@termlnk/ui';
import { FitAddon } from '@xterm/addon-fit';
import { ImageAddon } from '@xterm/addon-image';
import { ProgressAddon } from '@xterm/addon-progress';
import { SearchAddon } from '@xterm/addon-search';
import { SerializeAddon } from '@xterm/addon-serialize';
import { UnicodeGraphemesAddon } from '@xterm/addon-unicode-graphemes';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { WebglAddon } from '@xterm/addon-webgl';
import { Terminal } from '@xterm/xterm';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_PROGRESS_STATE, XTERM_PROGRESS_STATE } from '../models/terminal-progress.model';
import { listenTerminalInput } from '../utils/terminal-input';

const SCROLLBACK_SIZE = 10000;
const RESIZE_DEBOUNCE_MS = 100;
const DEFAULT_COLS = 80;
const DEFAULT_ROWS = 24;
const DEFAULT_SEARCH_RESULT: ISearchResultChangeEvent = { resultIndex: -1, resultCount: 0 };

const IMAGE_OPTIONS = {
  enableSizeReports: true,
  pixelLimit: 16777216,
  sixelSupport: true,
  iipSupport: true,
  storageLimit: 128,
  showPlaceholder: true,
};

export interface ISerializeResult {
  serializedBuffer: string;
  cols: number;
  rows: number;
  cwd?: string;
}

export interface ISubscriptionManager {
  setSub: (key: string, sub: Subscription | null) => void;
  unsubscribeAll: () => void;
}

export function useSubscriptionManager(): ISubscriptionManager {
  const subsRef = useRef<Map<string, Subscription>>(new Map());

  const setSub = useCallback((key: string, sub: Subscription | null) => {
    subsRef.current.get(key)?.unsubscribe();
    if (sub) {
      subsRef.current.set(key, sub);
    } else {
      subsRef.current.delete(key);
    }
  }, []);

  const unsubscribeAll = useCallback(() => {
    subsRef.current.forEach((sub) => sub.unsubscribe());
    subsRef.current.clear();
  }, []);

  useEffect(() => () => unsubscribeAll(), [unsubscribeAll]);

  return useMemo(() => ({ setSub, unsubscribeAll }), [setSub, unsubscribeAll]);
}

export interface IUseXtermOptions {
  enabled?: boolean;
  /** `isUserInput` is false for what xterm sends by itself, such as replies to terminal queries. */
  onData: (data: string, isUserInput: boolean) => void;
  onResize: (rows: number, cols: number) => void;
  onTitleChange?: (title: string) => void;
  shouldFocusOnOpen?: boolean;
  theme?: ITerminalOptions['theme'];
  fontFamily?: string;
  fontSize?: number;
  letterSpacing?: number;
  cursorStyle?: CursorStyle;
  cursorBlink?: boolean;
  rendererEngine?: TerminalRendererEngine;
  allowTransparency?: boolean;
  ctrlOrMetaOpenTerminalLink?: boolean;
  windowsPty?: IWindowsPty;
  terminalInputService: ITerminalInputService;
}

export interface IUseXtermResult {
  terminalRef: RefObject<HTMLDivElement | null>;
  xtermRef: RefObject<Terminal | null>;
  /** URL of the link under the pointer. */
  hoveredLinkRef: RefObject<string | null>;
  write: (data: string | Uint8Array, callback?: () => void) => void;
  fit: () => void;
  clear: () => void;
  focus: () => void;
  getSize: () => { cols: number; rows: number };
  serialize: (scrollback?: number) => ISerializeResult | null;
  findNext: (text: string, options?: ISearchOptions) => boolean;
  findPrevious: (text: string, options?: ISearchOptions) => boolean;
  clearSearchDecorations: () => void;
  searchResult: ISearchResultChangeEvent;
  progressState: IXtermProgressState;
  /**
   * Force the progress indicator back to idle. The addon keeps its own state and
   * only fires onChange on transitions, so clearing React state alone would make
   * it miss the next identical report.
   */
  resetProgress: () => void;
}

interface IXtermProgressTracking {
  progressState: IXtermProgressState;
  setProgressState: (state: IXtermProgressState) => void;
  progressAddonRef: RefObject<ProgressAddon | null>;
  resetProgress: () => void;
}

function useXtermProgress(): IXtermProgressTracking {
  const [progressState, setProgressState] = useState<IXtermProgressState>(DEFAULT_PROGRESS_STATE);
  const progressAddonRef = useRef<ProgressAddon | null>(null);

  const resetProgress = useCallback(() => {
    const addon = progressAddonRef.current;
    if (addon) {
      addon.progress = { state: XTERM_PROGRESS_STATE.NONE, value: 0 };
    }
    setProgressState(DEFAULT_PROGRESS_STATE);
  }, []);

  return { progressState, setProgressState, progressAddonRef, resetProgress };
}
export function useXterm(options: IUseXtermOptions): IUseXtermResult {
  const externalLinkService = useDependency(IExternalLinkService);
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<Terminal | null>(null);
  const hoveredLinkRef = useRef<string | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const serializeAddonRef = useRef<SerializeAddon | null>(null);
  const searchAddonRef = useRef<SearchAddon | null>(null);
  const onDataRef = useRef(options.onData);
  const onResizeRef = useRef(options.onResize);
  const onTitleChangeRef = useRef(options.onTitleChange);
  const rendererEngineRef = useRef(options.rendererEngine);
  const ctrlOrMetaOpenTerminalLinkRef = useRef(options.ctrlOrMetaOpenTerminalLink);
  // Read only when the terminal is (re)created; live option changes are applied by the effects below.
  const creationOptionsRef = useRef(options);
  const [searchResult, setSearchResult] = useState<ISearchResultChangeEvent>(DEFAULT_SEARCH_RESULT);
  const { progressState, setProgressState, progressAddonRef, resetProgress } = useXtermProgress();

  useEffect(() => {
    onDataRef.current = options.onData;
    onResizeRef.current = options.onResize;
    onTitleChangeRef.current = options.onTitleChange;
    ctrlOrMetaOpenTerminalLinkRef.current = options.ctrlOrMetaOpenTerminalLink;
  }, [options.onData, options.onResize, options.onTitleChange, options.ctrlOrMetaOpenTerminalLink]);

  useEffect(() => {
    creationOptionsRef.current = options;
  });

  useEffect(() => {
    if (options.enabled === false) {
      return;
    }
    if (!terminalRef.current) {
      return;
    }

    const creationOptions = creationOptionsRef.current;
    const rendererEngine = rendererEngineRef.current ?? DEFAULT_TERMINAL_RENDERER_ENGINE;
    const term = new Terminal(createTerminalOptions(creationOptions, ctrlOrMetaOpenTerminalLinkRef, hoveredLinkRef, externalLinkService));

    const fitAddon = new FitAddon();
    const searchAddon = new SearchAddon();
    const serializeAddon = new SerializeAddon();
    const progressAddon = new ProgressAddon();
    const searchResultDisposable = searchAddon.onDidChangeResults((result) => {
      setSearchResult(result);
    });

    term.loadAddon(fitAddon);
    term.loadAddon(searchAddon);
    term.loadAddon(new ImageAddon(IMAGE_OPTIONS));
    term.loadAddon(progressAddon);
    term.loadAddon(new WebLinksAddon((event, uri) => {
      handleLinkClick(event, uri, externalLinkService, ctrlOrMetaOpenTerminalLinkRef.current);
    }, trackHoveredLink(hoveredLinkRef)));
    term.loadAddon(serializeAddon);

    term.loadAddon(new UnicodeGraphemesAddon());
    term.unicode.activeVersion = '15-graphemes';

    // Subscribe after loadAddon — ProgressAddon.onChange is assigned during activate()
    const progressDisposable = progressAddon.onChange((progress) => {
      setProgressState({ state: progress.state, value: progress.value });
    });

    term.open(terminalRef.current);

    let webglAddon: WebglAddon | null = null;
    if (rendererEngine === 'webgl') {
      webglAddon = new WebglAddon();
      term.loadAddon(webglAddon);
      // Requires Node.js APIs; dynamic import so the web build degrades gracefully.
      import('@xterm/addon-ligatures').then(({ LigaturesAddon }) => {
        term.loadAddon(new LigaturesAddon());
      }).catch(() => {});
    }

    fitAddon.fit();

    setupEventListeners(term, onDataRef, onResizeRef, onTitleChangeRef);

    const inputBindingDisposable = creationOptions.terminalInputService.createTerminalBinding(term, (data) => onDataRef.current(data, true));

    xtermRef.current = term;
    fitAddonRef.current = fitAddon;
    searchAddonRef.current = searchAddon;
    progressAddonRef.current = progressAddon;
    serializeAddonRef.current = serializeAddon;

    const disposeResizeObserver = setupResizeObserver(terminalRef.current, fitAddon);

    // The initial fit() uses fallback-font cell metrics; invalidate xterm's
    // CharSizeService cache first, otherwise fit() computes identical dimensions.
    const disposeFontsListener = fromFontFaceSetEvent('loadingdone', () => {
      try {
        invalidateXtermFontMetrics(term);
        fitAddon.fit();
      } catch { }
    });

    return () => {
      inputBindingDisposable.dispose();
      searchResultDisposable.dispose();
      progressDisposable.dispose();
      disposeResizeObserver();
      disposeFontsListener.dispose();
      term.dispose();
      xtermRef.current = null;
      hoveredLinkRef.current = null;
      fitAddonRef.current = null;
      serializeAddonRef.current = null;
      searchAddonRef.current = null;
      progressAddonRef.current = null;
      setSearchResult(DEFAULT_SEARCH_RESULT);
      setProgressState(DEFAULT_PROGRESS_STATE);
    };
  }, [options.enabled, externalLinkService, progressAddonRef, setProgressState]);

  useEffect(() => {
    if (options.enabled === false) {
      return;
    }
    if (!options.shouldFocusOnOpen) {
      return;
    }
    if (!xtermRef.current) {
      return;
    }

    const frameId = requestAnimationFrame(() => {
      xtermRef.current?.focus();
    });

    return () => cancelAnimationFrame(frameId);
  }, [options.enabled, options.shouldFocusOnOpen, options.rendererEngine]);

  useEffect(() => {
    if (xtermRef.current && options.theme) {
      xtermRef.current.options.theme = options.theme;
    }
  }, [options.theme]);

  useEffect(() => {
    const term = xtermRef.current;
    if (!term) {
      return;
    }

    let needsFit = false;
    const fontFamily = options.fontFamily || DEFAULT_FONT_FAMILY;
    const fontSize = options.fontSize || DEFAULT_FONT_SIZE;
    const letterSpacing = options.letterSpacing ?? DEFAULT_LETTER_SPACING;

    if (term.options.fontFamily !== fontFamily) {
      term.options.fontFamily = fontFamily;
      needsFit = true;
    }

    if (term.options.fontSize !== fontSize) {
      term.options.fontSize = fontSize;
      needsFit = true;
    }

    if (term.options.letterSpacing !== letterSpacing) {
      term.options.letterSpacing = letterSpacing;
      needsFit = true;
    }

    if (needsFit) {
      fitAddonRef.current?.fit();
    }
  }, [options.fontFamily, options.fontSize, options.letterSpacing]);

  useEffect(() => {
    const term = xtermRef.current;
    if (!term) {
      return;
    }

    const cursorStyle = options.cursorStyle ?? DEFAULT_CURSOR_STYLE;
    const cursorBlink = options.cursorBlink ?? DEFAULT_CURSOR_BLINK;

    if (term.options.cursorStyle !== cursorStyle) {
      term.options.cursorStyle = cursorStyle;
    }
    if (term.options.cursorBlink !== cursorBlink) {
      term.options.cursorBlink = cursorBlink;
    }
  }, [options.cursorStyle, options.cursorBlink]);

  const write = useCallback((data: string | Uint8Array, callback?: () => void) => {
    const terminal = xtermRef.current;
    if (!terminal) {
      callback?.();
      return;
    }
    terminal.write(data, callback);
  }, []);

  const fit = useCallback(() => {
    try {
      fitAddonRef.current?.fit();
    } catch { }
  }, []);

  const clear = useCallback(() => {
    xtermRef.current?.clear();
  }, []);

  const getSize = useCallback(() => {
    const term = xtermRef.current;
    return term
      ? { cols: term.cols, rows: term.rows }
      : { cols: DEFAULT_COLS, rows: DEFAULT_ROWS };
  }, []);

  const focus = useCallback(() => {
    xtermRef.current?.focus();
  }, []);

  const serialize = useCallback((scrollback: number = 100) => {
    const term = xtermRef.current;
    const addon = serializeAddonRef.current;
    if (!term || !addon) {
      return null;
    }
    return {
      serializedBuffer: addon.serialize({ scrollback }),
      cols: term.cols,
      rows: term.rows,
    };
  }, []);

  const findNext = useCallback((text: string, options?: ISearchOptions): boolean => {
    return searchAddonRef.current?.findNext(text, options) ?? false;
  }, []);

  const findPrevious = useCallback((text: string, options?: ISearchOptions): boolean => {
    return searchAddonRef.current?.findPrevious(text, options) ?? false;
  }, []);

  const clearSearchDecorations = useCallback(() => {
    searchAddonRef.current?.clearDecorations();
    setSearchResult(DEFAULT_SEARCH_RESULT);
  }, []);

  return {
    terminalRef,
    xtermRef,
    hoveredLinkRef,
    write,
    fit,
    clear,
    focus,
    getSize,
    serialize,
    findNext,
    findPrevious,
    clearSearchDecorations,
    searchResult,
    progressState,
    resetProgress,
  };
}

function createTerminalOptions(
  options: IUseXtermOptions,
  ctrlOrMetaOpenTerminalLinkRef: RefObject<boolean | undefined>,
  hoveredLinkRef: RefObject<string | null>,
  externalLinkService: IExternalLinkService
): Partial<ITerminalOptions> {
  return {
    fontFamily: options.fontFamily || DEFAULT_FONT_FAMILY,
    fontSize: options.fontSize || DEFAULT_FONT_SIZE,
    letterSpacing: options.letterSpacing ?? DEFAULT_LETTER_SPACING,
    lineHeight: 1.0,
    minimumContrastRatio: 4.5,
    cursorBlink: options.cursorBlink ?? DEFAULT_CURSOR_BLINK,
    cursorStyle: options.cursorStyle ?? DEFAULT_CURSOR_STYLE,
    cursorWidth: 2,
    scrollback: SCROLLBACK_SIZE,
    wordSeparator: DEFAULT_TERMINAL_WORD_SEPARATOR,
    scrollbar: {
      showScrollbar: true,
      showArrows: false,
      width: 8,
      overviewRuler: {
        showTopBorder: false,
        showBottomBorder: false,
      },
    },
    allowProposedApi: true,
    allowTransparency: options.allowTransparency ?? false,
    theme: options.theme,
    windowsPty: options.windowsPty,
    macOptionIsMeta: false,
    rightClickSelectsWord: false,
    // Route OSC 8 hyperlinks through the same activation path as WebLinksAddon.
    // xterm's built-in default would confirm() and then window.open() an
    // unmanaged child window; without allowNonHttpProtocols the provider
    // already drops non-http(s) targets.
    linkHandler: {
      activate: (event, text) => handleLinkClick(event, text, externalLinkService, ctrlOrMetaOpenTerminalLinkRef.current),
      ...trackHoveredLink(hoveredLinkRef),
    },
  };
}

function trackHoveredLink(hoveredLinkRef: RefObject<string | null>) {
  return {
    hover: (_event: MouseEvent, url: string) => {
      hoveredLinkRef.current = url;
    },
    leave: () => {
      hoveredLinkRef.current = null;
    },
  };
}

function handleLinkClick(
  event: MouseEvent,
  uri: string,
  externalLinkService: IExternalLinkService,
  ctrlOrMetaRequired?: boolean
): void {
  if (ctrlOrMetaRequired) {
    const modifierHeld = isMacintosh ? event.metaKey : event.ctrlKey;
    if (!modifierHeld) {
      return;
    }
  }

  externalLinkService.openExternal(uri);
}

function setupEventListeners(
  term: Terminal,
  onDataRef: RefObject<IUseXtermOptions['onData']>,
  onResizeRef: RefObject<(rows: number, cols: number) => void>,
  onTitleChangeRef: RefObject<((title: string) => void) | undefined>
): void {
  listenTerminalInput(term, (data, isUserInput) => onDataRef.current(data, isUserInput));
  term.onResize(({ rows, cols }) => onResizeRef.current(rows, cols));
  term.onTitleChange((title) => onTitleChangeRef.current?.(title));
}

// CharSizeService only re-measures on fontFamily/fontSize option changes, not on web font load.
function invalidateXtermFontMetrics(term: Terminal): void {
  const size = term.options.fontSize;
  if (typeof size === 'number') {
    term.options.fontSize = size + 1;
    term.options.fontSize = size;
  }
}

function setupResizeObserver(container: HTMLDivElement, fitAddon: FitAddon): () => void {
  let resizeTimeout: number | null = null;

  const observer = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (!entry) {
      return;
    }

    const { width, height } = entry.contentRect;
    if (width === 0 || height === 0) {
      return;
    }

    if (resizeTimeout) {
      clearTimeout(resizeTimeout);
    }
    resizeTimeout = window.setTimeout(() => {
      try {
        fitAddon.fit();
      } catch { }
    }, RESIZE_DEBOUNCE_MS);
  });

  observer.observe(container);
  return () => {
    if (resizeTimeout) {
      clearTimeout(resizeTimeout);
    }
    observer.disconnect();
  };
}

export interface IGlobalTerminalAppearance extends ITerminalAppearanceConfig {
  isReady: boolean;
}

export function useGlobalTerminalAppearance(): IGlobalTerminalAppearance {
  const terminalConfigService = useDependency(ITerminalConfigService);
  const appearance$ = useMemo(() => terminalConfigService.watch('appearance'), [terminalConfigService]);
  const appearance = useObservable(appearance$);
  return appearance
    ? { ...appearance, isReady: true }
    : { ...DEFAULT_TERMINAL_CONFIG.appearance, isReady: false };
}

export function useWindowTransparency(): IWindowTransparencyConfig {
  const terminalConfigService = useDependency(ITerminalConfigService);
  const transparency$ = useMemo(() => terminalConfigService.watch('transparency'), [terminalConfigService]);
  return useObservable(transparency$, DEFAULT_TERMINAL_CONFIG.transparency);
}
