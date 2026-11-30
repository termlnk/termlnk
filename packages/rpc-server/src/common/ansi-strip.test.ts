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

import { describe, expect, it } from 'vitest';
import { stripAnsi } from './ansi-strip';

describe('stripAnsi', () => {
  it.each([
    ['CSI color codes', '\x1B[1;32mhello\x1B[0m', 'hello'],
    ['CSI cursor movement', '\x1B[2Kline\x1B[0K', 'line'],
    ['OSC terminated by BEL', '\x1B]0;window title\x07visible text', 'visible text'],
    ['OSC terminated by ST', '\x1B]7;file:///tmp\x1B\\hello', 'hello'],
    ['DCS', '\x1BPqpayload\x1B\\visible', 'visible'],
    ['carriage-return overwrite', 'loading...\rdone\n', 'done\n'],
    ['lone ESC and BEL', '\x07bell and \x1B stray', 'bell and  stray'],
    ['plain LF lines', 'line1\nline2\n', 'line1\nline2\n'],
    ['empty input', '', ''],
    ['text without escapes', 'plain text only', 'plain text only'],
  ])('handles %s', (_name, input, expected) => {
    expect(stripAnsi(input)).toBe(expected);
  });

  it('preserves CRLF-terminated lines (PTY onlcr mode must not be treated as overwrite)', () => {
    expect(stripAnsi('alma\r\nApplications\r\ncode\r\n')).toBe('alma\nApplications\ncode\n');
  });

  it('handles lone \\r (progress overwrite) even when other lines use CRLF', () => {
    const input = 'line1\r\nloading...\rdone\r\nline3\r\n';
    expect(stripAnsi(input)).toBe('line1\ndone\nline3\n');
  });

  it('strips ANSI colors from CRLF-terminated ls-like output', () => {
    const input = '\x1B[01;34malma\x1B[0m\r\n\x1B[01;34mApplications\x1B[0m\r\ncode\r\n';
    expect(stripAnsi(input)).toBe('alma\nApplications\ncode\n');
  });
});
