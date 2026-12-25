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

const DIM = '\x1B[2m';
const RESET = '\x1B[0m';

/**
 * Undoes the modes a program such as vim leaves behind when its connection drops: alternate screen,
 * mouse tracking, bracketed paste, and whatever the DECSTR soft reset covers. The cursor is saved
 * first because leaving the alternate screen restores it, even when that screen is not active.
 */
const RESET_MODES = '\x1B7\x1B[?1049l\x1B[!p\x1B[?9;1000;1002;1003;1005;1006;1015;1016l\x1B[?2004l\x1B[J';

const encoder = new TextEncoder();

/** A dim rule in the scrollback that separates the output of one connection from the next. */
export function buildConnectionMarker(text: string, options: { resetModes: boolean }): Uint8Array {
  const time = new Date().toTimeString().slice(0, 8);
  return encoder.encode(`${options.resetModes ? RESET_MODES : ''}\r\n${DIM}── ${time} ${text} ──${RESET}\r\n`);
}
