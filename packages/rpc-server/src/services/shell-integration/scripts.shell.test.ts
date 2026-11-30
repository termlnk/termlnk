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

import type { ITerminalCommand } from '@termlnk/terminal';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CommandBlockTracker } from './command-block-tracker';
import { getBashIntegrationScript, getZshIntegrationScript } from './scripts';

// Interactive shells reading from a pipe still exercise PROMPT_COMMAND / precmd / preexec / PS0.

function which(shell: string): string | null {
  try {
    return execFileSync('/bin/sh', ['-c', `command -v ${shell}`], { encoding: 'utf8' }).trim() || null;
  } catch {
    return null;
  }
}

const dir = mkdtempSync(join(tmpdir(), 'termlnk-si-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function blocksFrom(output: string): ITerminalCommand[] {
  const tracker = new CommandBlockTracker({ sessionId: 's' });
  const blocks: ITerminalCommand[] = [];
  tracker.blockFinished$.subscribe((b) => blocks.push(b));
  tracker.feed(output);
  return blocks;
}

// `;`, `\` and spaces exercise E escaping; the blank line an empty Enter;
// `false` a non-zero status.
const TYPED = 'echo "a;b\\\\c d"';
const INPUT = `${TYPED}\n\nfalse\nexit\n`;
const EXPECTED = [[TYPED, 0], ['false', 1]];

describe('shell integration hooks in real shells', () => {
  const bash = which('bash');
  const zsh = which('zsh');

  it.skipIf(!bash)('bash: one block per typed command, none for PROMPT_COMMAND entries', () => {
    const rc = join(dir, 'bashrc');
    writeFileSync(rc, [
      'PS1="$ "',
      'PROMPT_COMMAND="history -a 2>/dev/null; :"',
      getBashIntegrationScript(),
    ].join('\n'));

    const { stdout, stderr } = spawnSync(bash!, ['--noprofile', '--rcfile', rc, '-i'], { input: INPUT, encoding: 'utf8' });
    const blocks = blocksFrom(stdout + stderr);

    expect(blocks.map((b) => [b.command, b.exitCode])).toEqual(EXPECTED);
  });

  it.skipIf(!zsh)('zsh: blocks and prompt markers without prompt_subst', () => {
    const zdotdir = join(dir, 'zsh');
    mkdirSync(zdotdir);
    writeFileSync(join(zdotdir, 'integration.zsh'), getZshIntegrationScript());
    writeFileSync(join(zdotdir, '.zshrc'), `PS1='%# '\nsource ${zdotdir}/integration.zsh\n`);

    const { stdout, stderr } = spawnSync(zsh!, ['-i'], { input: INPUT, encoding: 'utf8', env: { ...process.env, ZDOTDIR: zdotdir } });
    const output = stdout + stderr;

    expect(output).not.toContain('$(');
    expect(output).toContain('\u001B]633;B\u0007');
    expect(blocksFrom(output).map((b) => [b.command, b.exitCode])).toEqual(EXPECTED);
  });
});
