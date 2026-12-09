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

import type { ShiftEnterBehavior } from '@termlnk/terminal';

export interface IKeyboardProtocolFlags {
  readonly kittyFlags: number;
  readonly modifyOtherKeys: number;
}

/**
 * Returns the bytes for Shift+Enter, or null when xterm must encode the key
 * itself because the program enabled the kitty keyboard protocol.
 */
export function encodeShiftEnter(
  behavior: ShiftEnterBehavior,
  protocol: IKeyboardProtocolFlags | null
): string | null {
  switch (behavior) {
    case 'crlf':
      return '\r\n';
    case 'protocol':
      if (protocol && protocol.kittyFlags > 0) {
        return null;
      }
      if (protocol && protocol.modifyOtherKeys >= 2) {
        return '\x1B[27;2;13~';
      }
      return '\n';
    case 'lf':
      return '\n';
  }
}

export function isShiftEnterKey(event: KeyboardEvent): boolean {
  return event.key === 'Enter'
    && event.shiftKey
    && !event.ctrlKey
    && !event.metaKey
    && !event.altKey;
}

export function isAsciiPunctuationKey(key: string): boolean {
  return key.length === 1 && /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/.test(key);
}
