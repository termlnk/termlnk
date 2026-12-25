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

import type { ITheme } from '../types';
import type { IShellColors } from './shell-colors';
import { ACCENT_COLOR_KEYS, deriveShellColors } from './shell-colors';

const SHELL_VARIABLES = {
  terminal: 'terminal',
  chrome: 'chrome',
  surface: 'surface',
  popover: 'popover',
  fill: 'fill',
  hover: 'hover',
  selected: 'selected',
  segment: 'segment',
  track: 'track',
  fg: 'fg',
  fgMuted: 'fg-muted',
  fgSubtle: 'fg-subtle',
  border: 'border',
  divider: 'divider',
  primary: 'primary',
  onPrimary: 'on-primary',
  accent: 'accent',
  shadowPopover: 'elevation-popover',
  shadowDialog: 'elevation-dialog',
} as const satisfies Record<keyof Omit<IShellColors, 'on'>, string>;

/** Emits the shell colors, the theme's accents and base16; base46's grey ramp stays with the terminal. */
export function generateCSSVariables(theme: ITheme, prefix = '--tm'): string {
  const lines: string[] = [];
  const shell = deriveShellColors(theme);

  for (const [key, name] of Object.entries(SHELL_VARIABLES)) {
    lines.push(`${prefix}-${name}: ${shell[key as keyof typeof SHELL_VARIABLES]};`);
  }

  for (const key of ACCENT_COLOR_KEYS) {
    const name = key.replace(/_/g, '-');
    lines.push(`${prefix}-${name}: ${theme.base_30[key]};`);
    lines.push(`${prefix}-on-${name}: ${shell.on[key]};`);
  }

  for (const [key, value] of Object.entries(theme.base_16)) {
    lines.push(`${prefix}-${key}: ${value};`);
  }

  return lines.join('\n');
}

const THEME_STYLE_ID = 'tm-theme-variables';

export function injectThemeToDOM(theme: ITheme, prefix = '--tm'): void {
  if (typeof document === 'undefined') {
    return;
  }

  const css = generateCSSVariables(theme, prefix);

  let styleEl = document.getElementById(THEME_STYLE_ID);

  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = THEME_STYLE_ID;
    document.head.appendChild(styleEl);
  }

  styleEl.textContent = `:root {\n${css}\n}`;
}

export function removeThemeFromDOM(): void {
  if (typeof document === 'undefined') {
    return;
  }

  const styleEl = document.getElementById(THEME_STYLE_ID);
  if (styleEl) {
    styleEl.remove();
  }
}

const TRANSPARENCY_STYLE_ID = 'tm-transparency-override';

const TRANSPARENT_SURFACES = ['terminal', 'chrome', 'surface'] as const satisfies ReadonlyArray<keyof IShellColors>;

/** Only the window's own surfaces get alpha; menus, fills, text and lines stay opaque. `opacity` is 0..1. */
export function injectTransparencyToDOM(theme: ITheme, opacity: number, prefix = '--tm'): void {
  if (typeof document === 'undefined') {
    return;
  }

  if (opacity >= 1) {
    removeTransparencyFromDOM();
    return;
  }

  const percent = Math.round(opacity * 100);
  const lines: string[] = [];

  const shell = deriveShellColors(theme);
  for (const key of TRANSPARENT_SURFACES) {
    lines.push(`${prefix}-${SHELL_VARIABLES[key]}: color-mix(in srgb, ${shell[key]} ${percent}%, transparent);`);
  }

  lines.push(`${prefix}-bg-opacity: ${opacity};`);

  const css = `:root {\n${lines.join('\n')}\n}\nhtml { background: transparent !important; }`;

  let styleEl = document.getElementById(TRANSPARENCY_STYLE_ID);

  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = TRANSPARENCY_STYLE_ID;
    document.head.appendChild(styleEl);
  }

  styleEl.textContent = css;
}

export function removeTransparencyFromDOM(): void {
  if (typeof document === 'undefined') {
    return;
  }

  const styleEl = document.getElementById(TRANSPARENCY_STYLE_ID);
  if (styleEl) {
    styleEl.remove();
  }
}
