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
import { describe, expect, it } from 'vitest';
import { ayuDark } from '../themes/dark/ayu-dark';
import { nord } from '../themes/dark/nord';
import { termlnkDark } from '../themes/dark/termlnk-dark';
import { termlnkLight } from '../themes/light/termlnk-light';
import { generateCSSVariables } from './css-generator';
import { ALL_THEMES } from './registry';
import { ACCENT_COLOR_KEYS, deriveShellColors, getContrastRatio, ON_ACCENT_WHITE_MIN } from './shell-colors';

const RESTING_SURFACES = ['chrome', 'surface', 'popover', 'fill', 'segment'] as const satisfies ReadonlyArray<keyof IShellColors>;
const STATE_FILLS = ['hover', 'selected'] as const satisfies ReadonlyArray<keyof IShellColors>;
const THEMES = ALL_THEMES.map((theme) => [theme.name, theme] as const);

function worstContrast(color: string, colors: IShellColors, surfaces: ReadonlyArray<keyof IShellColors>): number {
  return Math.min(...surfaces.map((key) => getContrastRatio(color, colors[key] as string)!));
}

function lightness(hex: string): number {
  return getContrastRatio(hex, '#000000')!;
}

describe('getContrastRatio', () => {
  it('matches WCAG reference values', () => {
    expect(getContrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(getContrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(getContrastRatio('#fff', '#ffffff')).toBeCloseTo(1, 5);
  });

  it('returns null for non-hex input', () => {
    expect(getContrastRatio('rgb(0, 0, 0)', '#ffffff')).toBeNull();
  });
});

describe('deriveShellColors', () => {
  it.each(THEMES)('%s keeps shell text readable', (_, theme) => {
    const colors = deriveShellColors(theme);
    expect(worstContrast(colors.fg, colors, [...RESTING_SURFACES, ...STATE_FILLS])).toBeGreaterThanOrEqual(7);
    expect(worstContrast(colors.fgMuted, colors, ['chrome', 'surface', 'popover', 'fill', ...STATE_FILLS])).toBeGreaterThanOrEqual(5.5);
    expect(worstContrast(colors.fgSubtle, colors, ['chrome', 'surface', 'popover', 'fill'])).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(colors.onPrimary, colors.primary)).toBeGreaterThanOrEqual(7);
    expect(worstContrast(colors.accent, colors, ['chrome', 'surface', 'popover'])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(THEMES)('%s never draws a floating surface darker than the page', (_, theme) => {
    const colors = deriveShellColors(theme);
    expect(lightness(colors.popover)).toBeGreaterThanOrEqual(lightness(colors.surface));
    expect(lightness(colors.popover)).toBeGreaterThanOrEqual(lightness(colors.chrome));
  });

  it.each(THEMES)('%s puts white on accent fills unless the fill is too pale', (_, theme) => {
    const { on } = deriveShellColors(theme);
    for (const key of ACCENT_COLOR_KEYS) {
      const fill = theme.base_30[key];
      const white = getContrastRatio('#ffffff', fill)!;
      if (white >= ON_ACCENT_WHITE_MIN) {
        expect(on[key]).toBe('#ffffff');
      } else {
        expect(getContrastRatio(on[key], fill)).toBeGreaterThan(white);
      }
    }
  });

  it('takes the terminal background as is', () => {
    expect(deriveShellColors(termlnkDark).terminal).toBe(termlnkDark.base_30.black);
  });

  it('borrows the hue of the terminal background and stays neutral when it has none', () => {
    const blue = deriveShellColors(termlnkDark).chrome;
    const neutral = deriveShellColors({ ...termlnkDark, base_30: { ...termlnkDark.base_30, black: '#282828' } }).chrome;
    const channels = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
    expect(channels(blue)[2]).toBeGreaterThan(channels(blue)[0]);
    expect(new Set(channels(neutral)).size).toBeLessThanOrEqual(2);
  });

  it.each([['termlnkDark', termlnkDark], ['nord', nord]] as const)('raises the shell to just below the lighter terminal of %s', (_, theme) => {
    const base = deriveShellColors(ayuDark);
    const colors = deriveShellColors(theme);
    expect(lightness(colors.chrome)).toBeGreaterThan(lightness(base.chrome));
    expect(lightness(colors.chrome)).toBeLessThan(lightness(colors.terminal));
    expect(getContrastRatio(colors.chrome, colors.terminal)).toBeLessThan(1.2);
    expect(lightness(colors.surface)).toBeLessThan(lightness(colors.chrome));
    expect(lightness(colors.fgMuted)).toBeGreaterThan(lightness(base.fgMuted));
  });

  it('keeps the base palette when the terminal is darker than the shell', () => {
    const black = deriveShellColors({ ...termlnkDark, base_30: { ...termlnkDark.base_30, black: '#000000' } });
    expect(black.chrome).toBe('#1a1a1c');
    expect(black.surface).toBe('#141416');
    expect(black.fgMuted).toBe('#acacb5');
    expect(lightness(deriveShellColors(ayuDark).chrome)).toBeGreaterThan(lightness(ayuDark.base_30.black));
  });

  it('keeps light pages pure white', () => {
    expect(deriveShellColors(termlnkLight).surface).toBe('#ffffff');
  });

  it('works for themes whose colors are not hex', () => {
    const theme: ITheme = { ...termlnkDark, base_30: { ...termlnkDark.base_30, black: 'rgb(40, 42, 54)', blue: 'oklch(0.7 0.1 250)' } };
    const colors = deriveShellColors(theme);
    expect(colors.terminal).toBe('rgb(40, 42, 54)');
    expect(colors.chrome).toMatch(/^#[0-9a-f]{6}$/);
    expect(colors.on.blue).toBe('#ffffff');
  });
});

describe('generateCSSVariables', () => {
  it('emits the shell colors and accents without the base46 grey ramp', () => {
    const css = generateCSSVariables(termlnkDark);
    const colors = deriveShellColors(termlnkDark);
    expect(css).toContain(`--tm-chrome: ${colors.chrome};`);
    expect(css).toContain(`--tm-fg-muted: ${colors.fgMuted};`);
    expect(css).toContain(`--tm-elevation-dialog: ${colors.shadowDialog};`);
    expect(css).toContain(`--tm-nord-blue: ${termlnkDark.base_30.nord_blue};`);
    expect(css).toContain(`--tm-on-nord-blue: ${colors.on.nord_blue};`);
    expect(css).not.toMatch(/--tm-(?:black|one-bg|grey|line)\b/);
  });
});
