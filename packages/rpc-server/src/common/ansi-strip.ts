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

/**
 * Not a full VT emulator: covers what bash/zsh/fish emit; anything missed
 * ends up as literal text, never mis-decoded.
 */

/* eslint-disable no-control-regex -- matching ANSI/VT control sequences requires literal control chars */

const CSI_SEQUENCE = /\x1B\[[0-?]*[ -/]*[@-~]/g;
const OSC_SEQUENCE_BEL = /\x1B\][\s\S]*?\x07/g;
const OSC_SEQUENCE_ST = /\x1B\][\s\S]*?\x1B\\/g;
const DCS_SEQUENCE = /\x1BP[\s\S]*?\x1B\\/g;
const SOS_PM_APC_SEQUENCE = /\x1B[X^_][\s\S]*?\x1B\\/g;
const SINGLE_CHAR_ESCAPE = /\x1B[=>()#\[\]%@][^a-zA-Z]*?/g;
const STANDALONE_ESC = /\x1B/g;
const BEL_OUTSIDE_OSC = /\x07/g;

/**
 * CRLF is a line ending (the tty's `onlcr` turns every `\n` into `\r\n`);
 * only a lone `\r` overwrites the line, so the text after the last one is kept.
 */
export function stripAnsi(input: string): string {
  let out = input
    .replace(OSC_SEQUENCE_BEL, '')
    .replace(OSC_SEQUENCE_ST, '')
    .replace(DCS_SEQUENCE, '')
    .replace(SOS_PM_APC_SEQUENCE, '')
    .replace(CSI_SEQUENCE, '')
    .replace(SINGLE_CHAR_ESCAPE, '')
    .replace(STANDALONE_ESC, '')
    .replace(BEL_OUTSIDE_OSC, '');

  out = collapseCarriageReturns(out);
  return out;
}

function collapseCarriageReturns(input: string): string {
  if (!input.includes('\r')) {
    return input;
  }

  const normalized = input.replace(/\r\n/g, '\n');
  if (!normalized.includes('\r')) {
    return normalized;
  }

  const lines = normalized.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.includes('\r')) {
      const segments = line.split('\r');
      lines[i] = segments[segments.length - 1];
    }
  }
  return lines.join('\n');
}
