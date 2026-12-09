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

import { Platform, platform } from '@termlnk/core';

export const DEFAULT_HOST_ROOT = 'root';

export interface IWindowTransparencyConfig {
  enabled: boolean;
  opacity: number;
}

export const WINDOW_TRANSPARENCY_OPACITY_MIN = 0.3;
export const DEFAULT_WINDOW_TRANSPARENCY_OPACITY = 0.85;

export const DEFAULT_WINDOW_TRANSPARENCY_CONFIG: IWindowTransparencyConfig = {
  enabled: false,
  opacity: DEFAULT_WINDOW_TRANSPARENCY_OPACITY,
};

export function normalizeWindowTransparencyConfig(value: Partial<IWindowTransparencyConfig> | null | undefined): IWindowTransparencyConfig {
  const opacity = value?.opacity;
  return {
    enabled: typeof value?.enabled === 'boolean' ? value.enabled : DEFAULT_WINDOW_TRANSPARENCY_CONFIG.enabled,
    opacity: typeof opacity === 'number' && opacity >= WINDOW_TRANSPARENCY_OPACITY_MIN && opacity <= 1
      ? opacity
      : DEFAULT_WINDOW_TRANSPARENCY_CONFIG.opacity,
  };
}

export interface IEncodingItem {
  value: string;
  label: string;
}

export interface IEncodingGroup {
  label: string;
  items: IEncodingItem[];
}

export const DEFAULT_FONT_FAMILY = '"JetBrains Mono", Menlo, Monaco, "Courier New", monospace';
export const DEFAULT_FONT_SIZE = 12;
export const DEFAULT_LETTER_SPACING = 0;
export const DEFAULT_TERM_TYPE = 'xterm-256color';
export const DEFAULT_CONNECT_TIMEOUT = 30000;
export const DEFAULT_CONNECT_HEARTBEAT = 10000;
export const DEFAULT_ENCODE = 'utf-8';
export const DEFAULT_PERSISTENCE_SCROLLBACK = 500;

export type CursorStyle = 'bar' | 'block' | 'underline';
export type TerminalRendererEngine = 'dom' | 'webgl';
export type LocalTerminalShell = string;

export interface ILocalTerminalShellOption {
  value: LocalTerminalShell;
  label: string;
}

export const DEFAULT_CURSOR_STYLE: CursorStyle = 'bar';
export const DEFAULT_CURSOR_BLINK = true;
export const DEFAULT_TERMINAL_RENDERER_ENGINE: TerminalRendererEngine = 'dom';
export const DEFAULT_TERMINAL_WORD_SEPARATOR = './\\()"\'-:,.;<>~!@#$%^&*|+=[]{}`~ ?';
export const DEFAULT_CTRL_OR_META_OPEN_TERMINAL_LINK = false;
export const DEFAULT_LOCAL_TERMINAL_SHELL: LocalTerminalShell = 'system';
export const DEFAULT_WINDOWS_LOCAL_TERMINAL_SHELL: LocalTerminalShell = 'powershell';

export interface ITerminalAppearanceConfig {
  fontFamily: string;
  fontSize: number;
  letterSpacing: number;
  cursorStyle: CursorStyle;
  cursorBlink: boolean;
  rendererEngine: TerminalRendererEngine;
  persistentSession: boolean;
  persistentSessionScrollback: number;
  ctrlOrMetaOpenTerminalLink: boolean;
}

export const TERMINAL_FONT_SIZE_MIN = 8;
export const TERMINAL_FONT_SIZE_MAX = 24;
export const TERMINAL_LETTER_SPACING_MIN = -5;
export const TERMINAL_LETTER_SPACING_MAX = 10;
export const PERSISTENCE_SCROLLBACK_MIN = 10;
export const PERSISTENCE_SCROLLBACK_MAX = 10000;

export const DEFAULT_TERMINAL_APPEARANCE_CONFIG: ITerminalAppearanceConfig = {
  fontFamily: DEFAULT_FONT_FAMILY,
  fontSize: DEFAULT_FONT_SIZE,
  letterSpacing: DEFAULT_LETTER_SPACING,
  cursorStyle: DEFAULT_CURSOR_STYLE,
  cursorBlink: DEFAULT_CURSOR_BLINK,
  rendererEngine: DEFAULT_TERMINAL_RENDERER_ENGINE,
  persistentSession: true,
  persistentSessionScrollback: DEFAULT_PERSISTENCE_SCROLLBACK,
  ctrlOrMetaOpenTerminalLink: DEFAULT_CTRL_OR_META_OPEN_TERMINAL_LINK,
};

function clampInteger(value: unknown, min: number, max: number, fallback: number): number {
  const number = Number(value);
  if (value === null || value === undefined || !Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(number)));
}

export function normalizeTerminalAppearanceConfig(value: Partial<ITerminalAppearanceConfig> | null | undefined): ITerminalAppearanceConfig {
  const defaults = DEFAULT_TERMINAL_APPEARANCE_CONFIG;
  if (!value) {
    return { ...defaults };
  }

  return {
    fontFamily: typeof value.fontFamily === 'string' && value.fontFamily.length > 0 ? value.fontFamily : defaults.fontFamily,
    fontSize: clampInteger(value.fontSize, TERMINAL_FONT_SIZE_MIN, TERMINAL_FONT_SIZE_MAX, defaults.fontSize),
    letterSpacing: clampInteger(value.letterSpacing, TERMINAL_LETTER_SPACING_MIN, TERMINAL_LETTER_SPACING_MAX, defaults.letterSpacing),
    cursorStyle: value.cursorStyle === 'bar' || value.cursorStyle === 'block' || value.cursorStyle === 'underline'
      ? value.cursorStyle
      : defaults.cursorStyle,
    cursorBlink: typeof value.cursorBlink === 'boolean' ? value.cursorBlink : defaults.cursorBlink,
    rendererEngine: value.rendererEngine === 'dom' || value.rendererEngine === 'webgl' ? value.rendererEngine : defaults.rendererEngine,
    persistentSession: typeof value.persistentSession === 'boolean' ? value.persistentSession : defaults.persistentSession,
    persistentSessionScrollback: clampInteger(
      value.persistentSessionScrollback,
      PERSISTENCE_SCROLLBACK_MIN,
      PERSISTENCE_SCROLLBACK_MAX,
      defaults.persistentSessionScrollback
    ),
    ctrlOrMetaOpenTerminalLink: typeof value.ctrlOrMetaOpenTerminalLink === 'boolean'
      ? value.ctrlOrMetaOpenTerminalLink
      : defaults.ctrlOrMetaOpenTerminalLink,
  };
}

export interface ILocalTerminalConfig {
  defaultShell: LocalTerminalShell;
}

function normalizeLocalTerminalShellValue(value: unknown, fallback: LocalTerminalShell): LocalTerminalShell {
  if (typeof value !== 'string') {
    return fallback;
  }

  const normalizedValue = value.trim();
  return normalizedValue.length > 0
    ? normalizedValue
    : fallback;
}

export function getDefaultLocalTerminalConfig(currentPlatform: Platform = platform): ILocalTerminalConfig {
  if (currentPlatform === Platform.Windows) {
    return {
      defaultShell: DEFAULT_WINDOWS_LOCAL_TERMINAL_SHELL,
    };
  }

  return {
    defaultShell: DEFAULT_LOCAL_TERMINAL_SHELL,
  };
}

export function normalizeLocalTerminalConfig(
  value: Partial<ILocalTerminalConfig> | null,
  currentPlatform: Platform = platform
): ILocalTerminalConfig {
  const defaults = getDefaultLocalTerminalConfig(currentPlatform);
  if (!value) {
    return defaults;
  }

  return {
    defaultShell: normalizeLocalTerminalShellValue(value.defaultShell, defaults.defaultShell),
  };
}

function getShellExecutableName(shellValue: string): string {
  const lastSlash = Math.max(shellValue.lastIndexOf('/'), shellValue.lastIndexOf('\\'));
  return shellValue
    .slice(lastSlash + 1)
    .replace(/\.exe$/i, '')
    .toLowerCase();
}

export function createMissingShellOption(
  shellValue: LocalTerminalShell,
  systemLabel: string,
  powershellLabel: string,
  commandPromptLabel: string
): ILocalTerminalShellOption {
  switch (shellValue) {
    case 'system':
      return { value: shellValue, label: systemLabel };
    case 'powershell':
      return { value: shellValue, label: powershellLabel };
    case 'command-prompt':
      return { value: shellValue, label: commandPromptLabel };
    default: {
      const executableName = getShellExecutableName(shellValue);
      return {
        value: shellValue,
        label: executableName.length > 0 ? executableName : shellValue,
      };
    }
  }
}

export const ENCODING_GROUPS: IEncodingGroup[] = [
  {
    label: 'Unicode',
    items: [
      { value: 'utf-8', label: 'UTF-8' },
    ],
  },
  {
    label: '中文',
    items: [
      { value: 'gbk', label: 'GBK' },
      { value: 'gb2312', label: 'GB2312' },
      { value: 'gb18030', label: 'GB18030' },
      { value: 'big5', label: 'Big5' },
    ],
  },
  {
    label: '日本語',
    items: [
      { value: 'shift_jis', label: 'Shift_JIS' },
      { value: 'euc-jp', label: 'EUC-JP' },
      { value: 'iso-2022-jp', label: 'ISO-2022-JP' },
    ],
  },
  {
    label: '한국어',
    items: [
      { value: 'euc-kr', label: 'EUC-KR' },
    ],
  },
  {
    label: 'Western',
    items: [
      { value: 'iso-8859-1', label: 'ISO-8859-1' },
      { value: 'iso-8859-15', label: 'ISO-8859-15' },
      { value: 'windows-1252', label: 'Windows-1252' },
    ],
  },
  {
    label: 'Central European',
    items: [
      { value: 'iso-8859-2', label: 'ISO-8859-2' },
      { value: 'windows-1250', label: 'Windows-1250' },
    ],
  },
  {
    label: 'Cyrillic',
    items: [
      { value: 'iso-8859-5', label: 'ISO-8859-5' },
      { value: 'windows-1251', label: 'Windows-1251' },
      { value: 'koi8-r', label: 'KOI8-R' },
      { value: 'koi8-u', label: 'KOI8-U' },
    ],
  },
  {
    label: 'Greek',
    items: [
      { value: 'iso-8859-7', label: 'ISO-8859-7' },
      { value: 'windows-1253', label: 'Windows-1253' },
    ],
  },
  {
    label: 'Turkish',
    items: [
      { value: 'iso-8859-9', label: 'ISO-8859-9' },
      { value: 'windows-1254', label: 'Windows-1254' },
    ],
  },
  {
    label: 'Arabic',
    items: [
      { value: 'iso-8859-6', label: 'ISO-8859-6' },
      { value: 'windows-1256', label: 'Windows-1256' },
    ],
  },
  {
    label: 'Hebrew',
    items: [
      { value: 'iso-8859-8', label: 'ISO-8859-8' },
      { value: 'windows-1255', label: 'Windows-1255' },
    ],
  },
  {
    label: 'Thai',
    items: [
      { value: 'windows-874', label: 'Windows-874' },
    ],
  },
  {
    label: 'Vietnamese',
    items: [
      { value: 'windows-1258', label: 'Windows-1258' },
    ],
  },
];
