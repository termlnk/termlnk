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

/** ED (Erase in Display) mode parameter. */
export enum EraseDisplayMode {
  /** Erase from cursor to end of display */
  Below = 0,
  /** Erase from start of display to cursor */
  Above = 1,
  /** Erase entire display */
  Complete = 2,
  /** Erase scrollback buffer */
  Scrollback = 3,
}

/** EL (Erase in Line) mode parameter. */
export enum EraseLineMode {
  /** Erase from cursor to end of line */
  Right = 0,
  /** Erase from start of line to cursor */
  Left = 1,
  /** Erase entire line */
  Complete = 2,
}

/** TBC (Tab Clear) mode parameter. */
export enum TabClearMode {
  /** Clear tab stop at current position */
  Current = 0,
  /** Clear all tab stops */
  All = 3,
}

/** DECSCUSR cursor shape. */
export enum CursorShape {
  Default = 0,
  BlinkBlock = 1,
  SteadyBlock = 2,
  BlinkUnderline = 3,
  SteadyUnderline = 4,
  BlinkBar = 5,
  SteadyBar = 6,
}

export enum DeviceAttributeType {
  /** CSI c */
  Primary = 'primary',
  /** CSI > c */
  Secondary = 'secondary',
  /** CSI = c */
  Tertiary = 'tertiary',
}

/** DECSCA: whether characters are protected from erasure by DECSED/DECSEL. */
export enum CharProtection {
  Off = 0,
  On = 1,
  /** Same as Off. */
  Off2 = 2,
}
