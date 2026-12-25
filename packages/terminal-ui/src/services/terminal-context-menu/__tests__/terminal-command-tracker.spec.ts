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

import { Terminal } from '@xterm/xterm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readLogicalLine } from '../../../utils/terminal-buffer';
import { TerminalCommandTracker } from '../terminal-command-tracker';

const osc = (payload: string): string => `\x1B]633;${payload}\x07`;
const prompt = (cwd = '/app'): string => `${osc(`P;Cwd=${cwd}`)}${osc('A')}$ ${osc('B')}`;

function run(command: string, output: string, exitCode = 0): string {
  return `${command}\r\n${osc('C')}${osc(`E;${command}`)}${output}${osc(`D;${exitCode}`)}`;
}

describe('TerminalCommandTracker', () => {
  let term: Terminal;
  let tracker: TerminalCommandTracker;
  const write = (data: string): Promise<void> => new Promise((resolve) => term.write(data, resolve));

  beforeEach(() => {
    term = new Terminal({ allowProposedApi: true, cols: 20, rows: 10, scrollback: 50 });
    tracker = new TerminalCommandTracker(term);
  });

  afterEach(() => {
    tracker.dispose();
    term.dispose();
  });

  it('maps the prompt, command and output lines to one command', async () => {
    await write(prompt() + run('ls', 'a\r\nb\r\n') + prompt('/other') + run('false', '', 1) + prompt());

    const ls = { command: 'ls', output: 'a\nb', exitCode: 0, cwd: '/app' };
    expect([0, 1, 2].map((line) => tracker.getCommandAt(line))).toEqual([ls, ls, ls]);
    expect(tracker.getCommandAt(3)).toEqual({ command: 'false', output: '', exitCode: 1, cwd: '/other' });
    expect(tracker.getCommandAt(4)).toBeNull();
  });

  it('joins wrapped output and keeps output without a trailing newline', async () => {
    await write(prompt() + run('cat x', `${'x'.repeat(30)}\r\nend`) + prompt());
    expect(tracker.getCommandAt(1)?.output).toBe(`${'x'.repeat(30)}\nend`);
  });

  it('drops the inverse % zsh prints after output without a newline', async () => {
    await write(prompt() + run('printf 50%', '50%\x1B[7m%\x1B[27m\r\n') + prompt());
    expect(tracker.getCommandAt(1)?.output).toBe('50%');
  });

  it('decodes escaped command lines and hides the agent run marker', async () => {
    await write(`${prompt()}\r\n${osc('C')}${osc('E;echo a\\x3b echo b')}a\r\n${osc('D;0')}`);
    expect(tracker.getCommandAt(1)?.command).toBe('echo a; echo b');

    const wrapped = 'ls; printf \'\\\\033]633\\x3bR\\x3btl-0123456789ab\\x3b%d\\\\007\' $?';
    await write(`${prompt()}\r\n${osc('C')}${osc(`E;${wrapped}`)}a\r\n${osc('D;0')}`);
    expect(tracker.getCommandAt(3)?.command).toBe('ls');
  });

  it('only reports being at the prompt while no command runs', async () => {
    expect(tracker.isAtPrompt).toBe(false);
    await write(prompt());
    expect(tracker.isAtPrompt).toBe(true);
    await write(`sleep\r\n${osc('C')}`);
    expect(tracker.isAtPrompt).toBe(false);
  });

  it('forgets commands that scrolled out and keeps tracking after a clear', async () => {
    await write(prompt() + run('seq', '1\r\n'.repeat(80)) + prompt());
    expect(tracker.getCommandAt(term.buffer.active.length - 3)).toBeNull();

    term.clear();
    await write(run('ls', 'a\r\n') + prompt());
    expect(tracker.getCommandAt(1)).toMatchObject({ command: 'ls', output: 'a' });
  });

  it('ignores the alternate screen', async () => {
    await write(`${prompt() + run('ls', 'a\r\n') + prompt()}\x1B[?1049h`);
    expect(tracker.getCommandAt(0)).toBeNull();
  });
});

describe('readLogicalLine', () => {
  it('maps cells of wrapped rows and wide characters to text offsets', async () => {
    const term = new Terminal({ allowProposedApi: true, cols: 6, rows: 4 });
    await new Promise<void>((resolve) => term.write('中文abcd', resolve));

    const line = readLogicalLine(term.buffer.active, 1);
    expect(line.text.trimEnd()).toBe('中文abcd');
    expect([line.startLine, line.endLine]).toEqual([0, 2]);
    expect(line.offsetAt({ line: 0, column: 3 })).toBe(1);
    expect(line.offsetAt({ line: 1, column: 1 })).toBe(5);
    term.dispose();
  });
});
