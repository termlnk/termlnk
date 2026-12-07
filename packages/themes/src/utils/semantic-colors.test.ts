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
import { describe, expect, it } from 'vitest';
import { nord } from '../themes/dark/nord';
import { termlnkDark } from '../themes/dark/termlnk-dark';
import { generateCSSVariables } from './css-generator';
import { ALL_THEMES } from './registry';
import { ACCENT_COLOR_KEYS, deriveSemanticColors, getContrastRatio, SEMANTIC_CONTRAST_TARGETS } from './semantic-colors';

// blossom-light's own foreground is below the fg-muted target, so it cannot get a hierarchy.
const THEMES_WITH_DIM_FOREGROUND = new Set(['blossom-light']);

// Spec from docs/termlnk-base46-theme-specification.md, restated here on purpose.
const TEXT_SURFACES = ['darker_black', 'black', 'black2', 'one_bg', 'statusline_bg'] as const;
const BORDER_SURFACES = ['black', 'black2', 'one_bg'] as const;
const DIVIDER_SURFACES = ['black', 'black2'] as const;

function worstContrast(color: string, theme: ITheme, surfaces: ReadonlyArray<keyof ITheme['base_30']>): number {
  return Math.min(...surfaces.map((key) => getContrastRatio(color, theme.base_30[key])!));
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

describe('deriveSemanticColors', () => {
  it.each(ALL_THEMES.map((theme) => [theme.name, theme] as const))('%s meets the contrast targets', (name, theme) => {
    const colors = deriveSemanticColors(theme);
    const muted = worstContrast(colors.fgMuted, theme, TEXT_SURFACES);
    const subtle = worstContrast(colors.fgSubtle, theme, TEXT_SURFACES);
    const hexes = [colors.fg, colors.fgMuted, colors.fgSubtle, colors.border, colors.divider, ...Object.values(colors.on)];

    expect(hexes.every((c) => /^#[0-9a-f]{6}$/i.test(c))).toBe(true);
    expect(worstContrast(colors.border, theme, BORDER_SURFACES)).toBeGreaterThanOrEqual(SEMANTIC_CONTRAST_TARGETS.border);
    expect(worstContrast(colors.divider, theme, DIVIDER_SURFACES)).toBeGreaterThanOrEqual(SEMANTIC_CONTRAST_TARGETS.divider);
    // Dividers must stay quieter than control outlines on the base surface.
    expect(getContrastRatio(colors.divider, theme.base_30.black)!).toBeLessThanOrEqual(getContrastRatio(colors.border, theme.base_30.black)!);
    expect(worstContrast(colors.fg, theme, TEXT_SURFACES)).toBeGreaterThanOrEqual(muted);
    expect(muted).toBeGreaterThanOrEqual(subtle);

    if (!THEMES_WITH_DIM_FOREGROUND.has(name)) {
      expect(muted).toBeGreaterThanOrEqual(SEMANTIC_CONTRAST_TARGETS.fgMuted);
      expect(subtle).toBeGreaterThanOrEqual(SEMANTIC_CONTRAST_TARGETS.fgSubtle);
    }
  });

  it.each(ALL_THEMES.map((theme) => [theme.name, theme] as const))('%s puts white on accent fills unless the fill is too pale', (_, theme) => {
    const { on } = deriveSemanticColors(theme);
    for (const key of ACCENT_COLOR_KEYS) {
      const fill = theme.base_30[key];
      const white = getContrastRatio('#ffffff', fill)!;
      if (white >= SEMANTIC_CONTRAST_TARGETS.onWhiteMin) {
        expect(on[key]).toBe('#ffffff');
      } else {
        expect(getContrastRatio(on[key], fill)).toBeGreaterThan(white);
      }
    }
  });

  it('uses white on the termlnk blue and a dark theme color on a pastel fill', () => {
    expect(deriveSemanticColors(termlnkDark).on.blue).toBe('#ffffff');
    const aquarium = ALL_THEMES.find((theme) => theme.name === 'Aquarium')!;
    expect(deriveSemanticColors(aquarium).on.blue).toBe(aquarium.base_30.black.toLowerCase());
  });

  it('keeps white as fg when it is already high contrast', () => {
    expect(deriveSemanticColors(termlnkDark).fg).toBe(termlnkDark.base_30.white.toLowerCase());
  });

  it('upgrades a dim white to the brightest base16 foreground', () => {
    expect(deriveSemanticColors(nord).fg).toBe(nord.base_16.base06!.toLowerCase());
  });

  it('falls back to raw base46 values when colors are not hex', () => {
    const theme: ITheme = { ...termlnkDark, base_30: { ...termlnkDark.base_30, black: 'rgb(40, 42, 54)' } };
    const colors = deriveSemanticColors(theme);
    expect(colors).toMatchObject({
      fg: theme.base_30.white,
      fgMuted: theme.base_30.light_grey,
      fgSubtle: theme.base_30.grey_fg,
      border: theme.base_30.line,
      divider: theme.base_30.line,
    });
    expect(Object.values(colors.on).every((c) => c === theme.base_30.white)).toBe(true);
  });
});

describe('generateCSSVariables', () => {
  it('emits the semantic tokens', () => {
    const css = generateCSSVariables(termlnkDark);
    const colors = deriveSemanticColors(termlnkDark);
    expect(css).toContain(`--tm-fg: ${colors.fg};`);
    expect(css).toContain(`--tm-fg-muted: ${colors.fgMuted};`);
    expect(css).toContain(`--tm-fg-subtle: ${colors.fgSubtle};`);
    expect(css).toContain(`--tm-border: ${colors.border};`);
    expect(css).toContain(`--tm-divider: ${colors.divider};`);
    expect(css).toContain(`--tm-on-nord-blue: ${colors.on.nord_blue};`);
  });
});
