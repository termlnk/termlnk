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
import { toShellCommandLine } from '../common/shell-command';

describe('toShellCommandLine', () => {
  it('quotes only unsafe arguments for POSIX shells', () => {
    expect(toShellCommandLine('/bin/zsh', ['/usr/local/bin/codex', 'login'])).toBe('/usr/local/bin/codex login');
    expect(toShellCommandLine('/bin/bash', ['/Users/a b/claude', 'it\'s'])).toBe('\'/Users/a b/claude\' \'it\'\\\'\'s\'');
  });

  it('uses the call operator for PowerShell', () => {
    expect(toShellCommandLine('C:\\Windows\\pwsh.exe', ['C:\\Program Files\\codex.cmd', 'login']))
      .toBe('& \'C:\\Program Files\\codex.cmd\' \'login\'');
  });

  it('double-quotes arguments with spaces for cmd', () => {
    expect(toShellCommandLine('C:\\Windows\\System32\\cmd.exe', ['C:\\Program Files\\claude.cmd', 'auth', 'login']))
      .toBe('"C:\\Program Files\\claude.cmd" auth login');
  });
});
