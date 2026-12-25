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

import type { IBase30Colors, ITheme, ThemeType } from '../types';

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
 * Colors of the application shell (title bar, sidebars, dialogs, menus, controls).
 * Each theme type has one base palette, tinted with the hue of the terminal background. When a dark
 * terminal is lighter than that palette, the shell rises with it and stays `TERMINAL_GAP` below.
 * The terminal itself keeps the full base46 palette.
 */
export interface IShellColors {
  /** Background of the terminal and everything drawn directly on it. */
  terminal: string;
  /** Title bar, sidebars, toolbars, status bars. */
  chrome: string;
  /** Pages, dialogs and inputs. */
  surface: string;
  /** Menus, popovers, tooltips. */
  popover: string;
  /** Resting neutral fill: segmented control track, badges, code headers. */
  fill: string;
  hover: string;
  selected: string;
  /** Active segment of a segmented control. */
  segment: string;
  /** Unchecked switch, scrollbar thumb. */
  track: string;
  fg: string;
  fgMuted: string;
  fgSubtle: string;
  /** Control outlines. */
  border: string;
  /** Lines between regions and rows. */
  divider: string;
  primary: string;
  onPrimary: string;
  accent: string;
  shadowPopover: string;
  shadowDialog: string;
  /** Foreground for content on a solid accent fill: white unless the fill is too pale. */
  on: Record<AccentColorKey, string>;
}

type ShellPalette = Omit<IShellColors, 'terminal' | 'on'>;

const PALETTES: Record<ThemeType, ShellPalette> = {
  light: {
    chrome: '#fafafa',
    surface: '#ffffff',
    popover: '#ffffff',
    fill: '#f1f1f2',
    hover: '#f1f1f2',
    selected: '#e9e9eb',
    segment: '#ffffff',
    track: '#d6d6db',
    fg: '#18181b',
    fgMuted: '#5b5b63',
    fgSubtle: '#6a6a73',
    border: 'rgb(24 24 27 / 0.15)',
    divider: 'rgb(24 24 27 / 0.12)',
    primary: '#18181b',
    onPrimary: '#ffffff',
    accent: '#0b69c7',
    shadowPopover: '0 0 0 1px rgb(24 24 27 / 0.12), 0 10px 28px -8px rgb(0 0 0 / 0.18), 0 1px 3px rgb(0 0 0 / 0.06)',
    shadowDialog: '0 0 0 1px rgb(24 24 27 / 0.12), 0 20px 48px -12px rgb(0 0 0 / 0.28)',
  },
  dark: {
    chrome: '#1a1a1c',
    surface: '#141416',
    popover: '#242427',
    fill: '#28282c',
    hover: '#27272b',
    selected: '#323237',
    segment: '#414148',
    track: '#414148',
    fg: '#ededf0',
    fgMuted: '#acacb5',
    fgSubtle: '#94949e',
    border: 'rgb(255 255 255 / 0.15)',
    divider: 'rgb(255 255 255 / 0.115)',
    primary: '#f1f1f3',
    onPrimary: '#111113',
    accent: '#7dbbfa',
    shadowPopover: '0 0 0 1px rgb(255 255 255 / 0.12), 0 14px 36px -8px rgb(0 0 0 / 0.7)',
    shadowDialog: '0 0 0 1px rgb(255 255 255 / 0.12), 0 24px 56px -12px rgb(0 0 0 / 0.8)',
  },
};

const TINTED_KEYS = ['chrome', 'surface', 'popover', 'fill', 'hover', 'selected', 'segment', 'track'] as const satisfies ReadonlyArray<keyof ShellPalette>;

const SECONDARY_TEXT_KEYS = ['fgMuted', 'fgSubtle'] as const satisfies ReadonlyArray<keyof ShellPalette>;

/** OKLab lightness the chrome keeps below a terminal that is lighter than the base palette. */
const TERMINAL_GAP = 0.035;

/** Share of the lift each color takes: raised controls less, so `fg` stays readable on them; secondary text more. */
const LIFT_SHARE = {
  chrome: 1,
  surface: 1,
  popover: 1,
  fill: 1,
  hover: 1,
  selected: 1,
  segment: 0.5,
  track: 0.5,
  fgMuted: 1.15,
  fgSubtle: 1.15,
} as const satisfies Record<typeof TINTED_KEYS[number] | typeof SECONDARY_TEXT_KEYS[number], number>;

/** Share of the terminal background's chroma the shell takes over, and its OKLab ceiling. */
const BASE_TINT = { strength: 0.4, maxChroma: 0.012 };
const LIFTED_TINT = { strength: 0.8, maxChroma: 0.026 };

/** Lift at which the tint has fully moved from `BASE_TINT` to `LIFTED_TINT`. */
const FULL_TINT_LIFT = 0.03;

/** White is the default on accent fills; below this contrast it is unreadable. */
export const ON_ACCENT_WHITE_MIN = 2;

type Rgb = [number, number, number];
type Lab = [number, number, number];

const WHITE: Rgb = [1, 1, 1];

const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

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

function resolveLift(type: ThemeType, background: Rgb | null): number {
  if (type === 'light' || !background) {
    return 0;
  }
  const [terminal] = rgbToOklab(background);
  const [chrome] = rgbToOklab(parseHex(PALETTES[type].chrome)!);
  return Math.max(0, terminal - TERMINAL_GAP - chrome);
}

function resolveTint(background: Rgb | null, lift: number): [number, number] {
  if (!background) {
    return [0, 0];
  }
  const [, a, b] = rgbToOklab(background);
  const chroma = Math.hypot(a, b);
  if (chroma === 0) {
    return [0, 0];
  }
  const progress = Math.min(1, lift / FULL_TINT_LIFT);
  const strength = BASE_TINT.strength + (LIFTED_TINT.strength - BASE_TINT.strength) * progress;
  const maxChroma = BASE_TINT.maxChroma + (LIFTED_TINT.maxChroma - BASE_TINT.maxChroma) * progress;
  const scale = Math.min(chroma * strength, maxChroma) / chroma;
  return [a * scale, b * scale];
}

/** Pure white stays white: a tint there would only dim it. */
function shiftColor(color: string, lift: number, [a, b]: [number, number]): string {
  const rgb = parseHex(color)!;
  if (rgb.every((v) => v === 1)) {
    return color;
  }
  const lab = rgbToOklab(rgb);
  return formatHex(oklabToRgb([lab[0] + lift, lab[1] + a, lab[2] + b]));
}

function pickOnColor(fill: Rgb, candidates: Rgb[]): Rgb {
  if (contrast(WHITE, fill) >= ON_ACCENT_WHITE_MIN) {
    return WHITE;
  }
  return candidates.reduce((best, color) => (contrast(color, fill) > contrast(best, fill) ? color : best), WHITE);
}

function derive(theme: ITheme): IShellColors {
  const background = parseHex(theme.base_30.black);
  const palette = { ...PALETTES[theme.type] };
  const lift = resolveLift(theme.type, background);
  const tint = resolveTint(background, lift);
  for (const key of TINTED_KEYS) {
    palette[key] = shiftColor(palette[key], lift * LIFT_SHARE[key], tint);
  }
  for (const key of SECONDARY_TEXT_KEYS) {
    palette[key] = shiftColor(palette[key], lift * LIFT_SHARE[key], [0, 0]);
  }

  const candidates = [background, parseHex(theme.base_30.white)].filter((color): color is Rgb => color !== null);
  const on = {} as Record<AccentColorKey, string>;
  for (const key of ACCENT_COLOR_KEYS) {
    const fill = parseHex(theme.base_30[key]);
    on[key] = formatHex(fill ? pickOnColor(fill, candidates) : WHITE);
  }

  return { ...palette, terminal: theme.base_30.black, on };
}

export function getContrastRatio(a: string, b: string): number | null {
  const ra = parseHex(a);
  const rb = parseHex(b);
  return ra && rb ? contrast(ra, rb) : null;
}

const cache = new WeakMap<ITheme, IShellColors>();

export function deriveShellColors(theme: ITheme): IShellColors {
  let colors = cache.get(theme);
  if (!colors) {
    colors = derive(theme);
    cache.set(theme, colors);
  }
  return colors;
}
