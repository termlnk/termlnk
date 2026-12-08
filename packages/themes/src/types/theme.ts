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

export type ThemeType = 'dark' | 'light';

export interface ITheme {
  name: string;
  displayName: string;
  type: ThemeType;
  base_30: IBase30Colors;
  base_16: Partial<IBase16Colors>;
}

export interface IBase30Colors {
  white: string; // foreground
  black: string; // base background; the ramp below is relative to it
  darker_black: string; // black - 6%
  black2: string; // black + 6%
  one_bg: string; // black + 10%
  one_bg2: string; // black + 16%
  one_bg3: string; // black + 22%
  // Editor chrome greys (line numbers, comments, scrollbars); UI text uses deriveSemanticColors()
  grey: string; // black + 40%
  grey_fg: string; // grey + 10%
  grey_fg2: string; // grey + 20%
  light_grey: string; // grey + 28%
  red: string;
  baby_pink: string;
  pink: string;
  green: string;
  vibrant_green: string;
  blue: string;
  nord_blue: string;
  yellow: string;
  sun: string;
  purple: string;
  dark_purple: string;
  teal: string;
  orange: string;
  cyan: string;
  line: string;
  statusline_bg: string;
  lightbg: string;
  pmenu_bg: string; // popup menu background
  folder_bg: string; // folder icon color
}

export interface IBase16Colors {
  base00: string; // default background
  base01: string; // lighter background (status bars, line numbers)
  base02: string; // selection background
  base03: string; // comments, invisibles
  base04: string; // dark foreground (status bars)
  base05: string; // default foreground
  base06: string; // light foreground
  base07: string; // lightest foreground
  base08: string; // variables, tags
  base09: string; // integers, booleans, constants
  base0A: string; // classes
  base0B: string; // strings
  base0C: string; // regex, escapes
  base0D: string; // functions
  base0E: string; // keywords
  base0F: string; // deprecated
}

export interface ICustomTheme extends ITheme {
  isCustom: true;
  extendsFrom?: string;
}

export function isCustomTheme(theme: ITheme): theme is ICustomTheme {
  return 'isCustom' in theme && (theme as ICustomTheme).isCustom === true;
}
