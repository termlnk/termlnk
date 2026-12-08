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
import { ACCENT_COLOR_KEYS, deriveSemanticColors } from './semantic-colors';

/** Values stay plain hex: Tailwind v4 applies opacity modifiers via color-mix(). */
export function generateCSSVariables(theme: ITheme, prefix = '--tm'): string {
  const lines: string[] = [];

  for (const [key, value] of Object.entries(theme.base_30)) {
    const cssKey = key.replace(/_/g, '-');
    lines.push(`${prefix}-${cssKey}: ${value};`);
  }

  for (const [key, value] of Object.entries(theme.base_16)) {
    lines.push(`${prefix}-${key}: ${value};`);
  }

  const semantic = deriveSemanticColors(theme);
  lines.push(`${prefix}-fg: ${semantic.fg};`);
  lines.push(`${prefix}-fg-muted: ${semantic.fgMuted};`);
  lines.push(`${prefix}-fg-subtle: ${semantic.fgSubtle};`);
  lines.push(`${prefix}-border: ${semantic.border};`);
  lines.push(`${prefix}-divider: ${semantic.divider};`);
  for (const key of ACCENT_COLOR_KEYS) {
    lines.push(`${prefix}-on-${key.replace(/_/g, '-')}: ${semantic.on[key]};`);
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

const BG_COLOR_KEYS = ['black', 'darker_black', 'black2', 'one_bg', 'one_bg2', 'one_bg3', 'statusline_bg', 'lightbg', 'pmenu_bg'];

/** Only background keys get alpha; text and border colors stay opaque. `opacity` is 0..1. */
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

  for (const key of BG_COLOR_KEYS) {
    const value = theme.base_30[key as keyof typeof theme.base_30];
    if (!value) {
      continue;
    }
    const cssKey = key.replace(/_/g, '-');
    lines.push(`${prefix}-${cssKey}: color-mix(in srgb, ${value} ${percent}%, transparent);`);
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
