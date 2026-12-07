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

import type { IBase30Colors, ITheme } from '../types';

export const ACCENT_COLOR_KEYS = [
  'red',
  'baby_pink',
  'pink',
  'green',
  'vibrant_green',
  'blue',
  'nord_blue',
  'yellow',
  'sun',
  'purple',
  'dark_purple',
  'teal',
  'orange',
  'cyan',
] as const satisfies ReadonlyArray<keyof IBase30Colors>;

export type AccentColorKey = typeof ACCENT_COLOR_KEYS[number];

/**
 * UI foreground/border colors derived from a base46 theme so that text stays readable.
 * base46's grey ramp (grey/grey_fg/light_grey/line) is editor chrome and sits far below
 * WCAG AA in every bundled theme.
 */
export interface ISemanticColors {
  fg: string;
  fgMuted: string;
  fgSubtle: string;
  /** Control outlines (inputs, checkboxes, outline buttons, card edges); must read on cards too. */
  border: string;
  /** Lines between layout regions and inside a surface (panel edges, header rules, separators). */
  divider: string;
  /** Foreground for content drawn on a solid accent fill, e.g. `on.blue` on `bg-blue`: white unless the fill is too pale. */
  on: Record<AccentColorKey, string>;
}

/**
 * Surfaces text rests on. Hover/active fills (one_bg2/one_bg3) are transient states and are
 * excluded on purpose: solving against them pushes fg-muted up to fg and flattens the hierarchy.
 */
const TEXT_SURFACES = ['darker_black', 'black', 'black2', 'one_bg', 'statusline_bg'] as const;

/** Containers a border separates (page, sidebar, card), so it must read against all of them. */
const BORDER_SURFACES = ['black', 'black2', 'one_bg'] as const;

/**
 * Region separators only sit on the base and sidebar surfaces. Solving them against one_bg too
 * (like border) makes them ~1.5:1 on black, which reads heavy where black2 equals black.
 */
const DIVIDER_SURFACES = ['black', 'black2'] as const;

/** Minimum WCAG contrast of each token against every surface of its group. */
export const SEMANTIC_CONTRAST_TARGETS = {
  fg: 7,
  fgMuted: 6,
  fgSubtle: 4.5,
  border: 1.3,
  divider: 1.25,
  /** White is the design default on accent fills; below this it is unreadable and a dark theme color takes over. */
  onWhiteMin: 2,
} as const;

type Rgb = [number, number, number];
type Lab = [number, number, number];

const WHITE: Rgb = [1, 1, 1];

const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const MIX_SEARCH_STEPS = 24;

function parseHex(color: string): Rgb | null {
  const value = color.trim();
  if (!HEX_RE.test(value)) {
    return null;
  }
  const hex = value.length === 4 ? [...value.slice(1)].map((c) => c + c).join('') : value.slice(1, 7);
  return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
}

function formatHex(rgb: Rgb): string {
  return `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
}

function toLinear(v: number): number {
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function fromLinear(v: number): number {
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
}

function relativeLuminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// OKLab matrices from https://bottosson.github.io/posts/oklab/
function rgbToOklab(rgb: Rgb): Lab {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToRgb([L, a, b]: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => fromLinear(Math.min(1, Math.max(0, v)))) as Rgb;
}

function worstContrast(color: Rgb, surfaces: Rgb[]): number {
  return Math.min(...surfaces.map((surface) => contrast(color, surface)));
}

/**
 * Smallest OKLab step from `from` toward `to` whose contrast against every surface reaches
 * `target`. Mixing in OKLab keeps the theme's own tint instead of drifting to neutral grey.
 */
function solveMix(from: Rgb, to: Rgb, surfaces: Rgb[], target: number): Rgb {
  if (worstContrast(to, surfaces) < target) {
    return to;
  }
  const fromLab = rgbToOklab(from);
  const toLab = rgbToOklab(to);
  // Quantize inside the search so 8-bit hex rounding cannot push the result below target.
  const mixAt = (t: number): Rgb => parseHex(formatHex(oklabToRgb(fromLab.map((v, i) => v + (toLab[i] - v) * t) as Lab)))!;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < MIX_SEARCH_STEPS; i++) {
    const mid = (lo + hi) / 2;
    if (worstContrast(mixAt(mid), surfaces) >= target) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return mixAt(hi);
}

/** Some themes ship a dim `white`; fall back to the brightest base16 foreground in that case. */
function pickForeground(theme: ITheme, surfaces: Rgb[]): Rgb | null {
  let best = parseHex(theme.base_30.white);
  if (!best) {
    return null;
  }
  if (worstContrast(best, surfaces) >= SEMANTIC_CONTRAST_TARGETS.fg) {
    return best;
  }
  for (const key of ['base05', 'base06', 'base07'] as const) {
    const candidate = theme.base_16[key] ? parseHex(theme.base_16[key]) : null;
    if (candidate && worstContrast(candidate, surfaces) > worstContrast(best, surfaces)) {
      best = candidate;
    }
  }
  return best;
}

/** White on accent fills by design; pale fills (pastel themes) fall back to the darker of the theme's fg/bg. */
function pickOnColor(fill: Rgb, fg: Rgb, bg: Rgb): Rgb {
  if (contrast(WHITE, fill) >= SEMANTIC_CONTRAST_TARGETS.onWhiteMin) {
    return WHITE;
  }
  return contrast(fg, fill) >= contrast(bg, fill) ? fg : bg;
}

function parseSurfaces(theme: ITheme, keys: ReadonlyArray<keyof IBase30Colors>): Rgb[] | null {
  const surfaces: Rgb[] = [];
  for (const key of keys) {
    const surface = parseHex(theme.base_30[key]);
    if (!surface) {
      return null;
    }
    surfaces.push(surface);
  }
  return surfaces;
}

function derive(theme: ITheme): ISemanticColors | null {
  const black = parseHex(theme.base_30.black);
  const textSurfaces = parseSurfaces(theme, TEXT_SURFACES);
  const borderSurfaces = parseSurfaces(theme, BORDER_SURFACES);
  const dividerSurfaces = parseSurfaces(theme, DIVIDER_SURFACES);
  const fg = textSurfaces && pickForeground(theme, textSurfaces);
  if (!black || !textSurfaces || !borderSurfaces || !dividerSurfaces || !fg) {
    return null;
  }

  const on = {} as Record<AccentColorKey, string>;
  for (const key of ACCENT_COLOR_KEYS) {
    const fill = parseHex(theme.base_30[key]);
    on[key] = formatHex(fill ? pickOnColor(fill, fg, black) : fg);
  }

  return {
    fg: formatHex(fg),
    fgMuted: formatHex(solveMix(black, fg, textSurfaces, SEMANTIC_CONTRAST_TARGETS.fgMuted)),
    fgSubtle: formatHex(solveMix(black, fg, textSurfaces, SEMANTIC_CONTRAST_TARGETS.fgSubtle)),
    border: formatHex(solveMix(black, fg, borderSurfaces, SEMANTIC_CONTRAST_TARGETS.border)),
    divider: formatHex(solveMix(black, fg, dividerSurfaces, SEMANTIC_CONTRAST_TARGETS.divider)),
    on,
  };
}

// Unparseable (non-hex) extension themes keep their raw base46 values.
function rawFallback(theme: ITheme): ISemanticColors {
  const { base_30 } = theme;
  const on = {} as Record<AccentColorKey, string>;
  for (const key of ACCENT_COLOR_KEYS) {
    on[key] = base_30.white;
  }
  return { fg: base_30.white, fgMuted: base_30.light_grey, fgSubtle: base_30.grey_fg, border: base_30.line, divider: base_30.line, on };
}

export function getContrastRatio(a: string, b: string): number | null {
  const ra = parseHex(a);
  const rb = parseHex(b);
  return ra && rb ? contrast(ra, rb) : null;
}

const cache = new WeakMap<ITheme, ISemanticColors>();

export function deriveSemanticColors(theme: ITheme): ISemanticColors {
  const cached = cache.get(theme);
  if (cached) {
    return cached;
  }
  const result = derive(theme) ?? rawFallback(theme);
  cache.set(theme, result);
  return result;
}
