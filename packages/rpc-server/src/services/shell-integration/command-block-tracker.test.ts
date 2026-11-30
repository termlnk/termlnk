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
import { Buffer } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import { CommandBlockTracker } from './command-block-tracker';

const ESC = '\u001B';
const BEL = '\u0007';

function osc633(data: string): string {
  return `${ESC}]633;${data}${BEL}`;
}

function b64(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64');
}

function captureBlocks(tracker: CommandBlockTracker): ITerminalCommand[] {
  const blocks: ITerminalCommand[] = [];
  tracker.blockFinished$.subscribe((block) => blocks.push(block));
  return blocks;
}

describe('CommandBlockTracker', () => {
  it('emits a block when a full OSC 633 A-B-E-C-output-D sequence is fed', () => {
    const tracker = new CommandBlockTracker({ sessionId: 'sess-1' });
    const blocks = captureBlocks(tracker);

    tracker.feed([
      osc633('A'),
      'user@host:~$ ',
      osc633('B'),
      osc633('E;ls'),
      'ls\r\n',
      osc633('C'),
      'file1.txt\nfile2.txt\n',
      osc633('D;0'),
    ].join(''));

    expect(blocks).toHaveLength(1);
    expect(blocks[0].command).toBe('ls');
    expect(blocks[0].output).toBe('file1.txt\nfile2.txt\n');
    expect(blocks[0].exitCode).toBe(0);
    expect(blocks[0].sessionId).toBe('sess-1');
    expect(blocks[0].shellIntegrated).toBe(true);
    expect(blocks[0].seq).toBe(1);
  });

  it('captures non-zero exit codes', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const blocks = captureBlocks(tracker);

    tracker.feed(`${osc633('A')}${osc633('B')}${osc633('E;false')}${osc633('C')}${osc633('D;1')}`);

    expect(blocks).toHaveLength(1);
    expect(blocks[0].exitCode).toBe(1);
    expect(blocks[0].output).toBe('');
  });

  it('strips ANSI color codes from captured output', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const blocks = captureBlocks(tracker);

    const coloredBody = `${ESC}[1;32m●${ESC}[0m tat_agent.service - running\n`;
    tracker.feed([
      osc633('A'),
      osc633('B'),
      osc633('E;systemctl status'),
      osc633('C'),
      coloredBody,
      osc633('D;0'),
    ].join(''));

    expect(blocks[0].output).toBe('● tat_agent.service - running\n');
    expect(blocks[0].output).not.toContain(ESC);
  });

  it('excludes prompt/echo bytes that arrive before OSC 633;C', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const blocks = captureBlocks(tracker);

    tracker.feed([
      osc633('A'),
      'PS1_PREFIX user@host ',
      osc633('B'),
      'ls typed by user',
      osc633('E;ls'),
      'ls\r\n',
      osc633('C'),
      'only this is the output\n',
      osc633('D;0'),
    ].join(''));

    expect(blocks[0].output).toBe('only this is the output\n');
  });

  it('handles OSC sequences split across chunk boundaries', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const blocks = captureBlocks(tracker);

    const full = [
      osc633('A'),
      osc633('B'),
      osc633('E;echo hi'),
      osc633('C'),
      'hi\n',
      osc633('D;0'),
    ].join('');

    for (let i = 0; i < full.length; i += 3) {
      tracker.feed(full.slice(i, i + 3));
    }

    expect(blocks).toHaveLength(1);
    expect(blocks[0].command).toBe('echo hi');
    expect(blocks[0].output).toBe('hi\n');
    expect(blocks[0].exitCode).toBe(0);
  });

  it('updates cwd from OSC 633;P;Cwd events', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const blocks = captureBlocks(tracker);

    tracker.feed([
      osc633('A'),
      osc633('B'),
      osc633('E;cd /tmp'),
      osc633('C'),
      osc633('D;0'),
      osc633('P;Cwd=/tmp'),
      osc633('A'),
      osc633('B'),
      osc633('E;pwd'),
      osc633('C'),
      '/tmp\n',
      osc633('D;0'),
    ].join(''));

    expect(blocks).toHaveLength(2);
    expect(blocks[1].cwd).toBe('/tmp');
    expect(tracker.currentCwd).toBe('/tmp');
  });

  it('updates remote env from OSC 633;P RemoteOS/RemoteShell/RemoteDistro events', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const envEvents: Array<{ sessionId: string; env: { remoteOS: string; remoteShell: string; remoteDistro: string } }> = [];
    tracker.envChanged$.subscribe((event) => envEvents.push(event));

    tracker.feed([
      osc633('P;RemoteOS=Linux'),
      osc633('P;RemoteShell=zsh'),
      osc633('P;RemoteDistro=ubuntu'),
    ].join(''));

    expect(tracker.currentRemoteOS).toBe('Linux');
    expect(tracker.currentRemoteShell).toBe('zsh');
    expect(tracker.currentRemoteDistro).toBe('ubuntu');
    expect(tracker.getRawEnv()).toEqual({ remoteOS: 'Linux', remoteShell: 'zsh', remoteDistro: 'ubuntu' });
    expect(envEvents).toHaveLength(3);
    expect(envEvents[2].sessionId).toBe('s');
  });

  it('does not re-emit envChanged$ when the same value is reported again', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const envEvents: Array<unknown> = [];
    tracker.envChanged$.subscribe((event) => envEvents.push(event));

    tracker.feed(osc633('P;RemoteOS=Darwin'));
    tracker.feed(osc633('P;RemoteOS=Darwin'));
    tracker.feed(osc633('P;RemoteOS=Darwin'));

    expect(envEvents).toHaveLength(1);
  });

  it('accepts an empty env value (script reports `RemoteDistro=` when /etc/os-release is missing)', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const envEvents: Array<{ sessionId: string; env: { remoteOS: string; remoteShell: string; remoteDistro: string } }> = [];
    tracker.envChanged$.subscribe((event) => envEvents.push(event));

    tracker.feed(osc633('P;RemoteOS=Darwin'));
    tracker.feed(osc633('P;RemoteDistro='));

    expect(tracker.currentRemoteOS).toBe('Darwin');
    expect(tracker.currentRemoteDistro).toBe('');
    // Blank → blank is not a change.
    expect(envEvents).toHaveLength(1);
  });

  it('assigns monotonically increasing seq numbers', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const blocks = captureBlocks(tracker);

    for (let i = 0; i < 3; i += 1) {
      tracker.feed([
        osc633('A'),
        osc633('B'),
        osc633(`E;cmd${i}`),
        osc633('C'),
        `output${i}\n`,
        osc633('D;0'),
      ].join(''));
    }

    expect(blocks.map((b) => b.seq)).toEqual([1, 2, 3]);
    expect(blocks.map((b) => b.command)).toEqual(['cmd0', 'cmd1', 'cmd2']);
  });

  it('truncates output at the configured byte limit and flags the block', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's', maxOutputBytes: 10 });
    const blocks = captureBlocks(tracker);

    tracker.feed([
      osc633('A'),
      osc633('B'),
      osc633('E;cat huge'),
      osc633('C'),
      'abcdefghijklmnopqrst',
      osc633('D;0'),
    ].join(''));

    expect(blocks[0].outputTruncated).toBe(true);
    expect(blocks[0].outputTotalBytes).toBe(10);
    expect(blocks[0].output.length).toBe(10);
  });

  it('retains raw output when keepRawOutput is set', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's', keepRawOutput: true });
    const blocks = captureBlocks(tracker);

    const raw = `${ESC}[1;32mgreen${ESC}[0m text\n`;
    tracker.feed([
      osc633('A'),
      osc633('B'),
      osc633('E;echo green'),
      osc633('C'),
      raw,
      osc633('D;0'),
    ].join(''));

    expect(blocks[0].output).toBe('green text\n');
    expect(blocks[0].outputRaw).toBe(raw);
  });

  it('ignores non-OSC bytes while idle (before the first A event)', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const blocks = captureBlocks(tracker);

    tracker.feed('stale banner before any prompt\n');
    tracker.feed([
      osc633('A'),
      osc633('B'),
      osc633('E;ls'),
      osc633('C'),
      'real output\n',
      osc633('D;0'),
    ].join(''));

    expect(blocks).toHaveLength(1);
    expect(blocks[0].output).toBe('real output\n');
  });

  it('does not emit a block when D arrives without a preceding C', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const blocks = captureBlocks(tracker);

    tracker.feed(osc633('D;0'));

    expect(blocks).toHaveLength(0);
  });

  it('produces a correct output for the real zsh+PTY stream (CRLF lines, C-before-E, ANSI colors)', () => {
    // A/B may be absent when a theme (e.g. p10k) overrides the PS1 wrap.
    const tracker = new CommandBlockTracker({ sessionId: 'real' });
    const blocks = captureBlocks(tracker);

    tracker.feed([
      'ls\r\n', // tty echo of the injected command
      osc633('C'),
      osc633('E;ls'),
      '\x1B[01;34malma\x1B[0m  Applications  code\r\n',
      'data  Desktop  Documents\r\n',
      'Downloads  fxqf  go\r\n',
      osc633('D;0'),
      osc633('P;Cwd=/Users/telan'),
    ].join(''));

    expect(blocks).toHaveLength(1);
    expect(blocks[0].command).toBe('ls');
    expect(blocks[0].exitCode).toBe(0);
    expect(blocks[0].output).toContain('alma');
    expect(blocks[0].output).toContain('Applications');
    expect(blocks[0].output).toContain('Downloads');
    expect(blocks[0].output).not.toContain('\x1B');
    expect(blocks[0].output).not.toContain('\r');
    expect(blocks[0].output.split('\n').filter((l) => l.length > 0)).toHaveLength(3);
  });

  it('emits query$ events for OSC 633;Q;<base64> with monotonic seq', () => {
    const tracker = new CommandBlockTracker({ sessionId: 'sess-q' });
    const queries: { sessionId: string; query: string; seq: number }[] = [];
    tracker.query$.subscribe((event) => {
      queries.push({ sessionId: event.sessionId, query: event.query, seq: event.seq });
    });

    tracker.feed(osc633(`Q;${b64('list files larger than 100MB')}`));
    tracker.feed(osc633(`Q;${b64('查找最近 7 天修改过的文件')}`));

    expect(queries).toEqual([
      { sessionId: 'sess-q', query: 'list files larger than 100MB', seq: 1 },
      { sessionId: 'sess-q', query: '查找最近 7 天修改过的文件', seq: 2 },
    ]);
  });

  it('does not emit query$ for empty or whitespace-only queries', () => {
    const tracker = new CommandBlockTracker({ sessionId: 'sess-empty' });
    const queries: string[] = [];
    tracker.query$.subscribe((event) => queries.push(event.query));

    tracker.feed(osc633(`Q;${b64('   ')}`));
    tracker.feed(osc633(`Q;${b64('\t\n')}`));

    expect(queries).toHaveLength(0);
  });

  it('Q events do not interfere with command-block flow state', () => {
    const tracker = new CommandBlockTracker({ sessionId: 'sess-mixed' });
    const blocks = captureBlocks(tracker);

    tracker.feed([
      osc633('A'),
      'user@host:~$ ',
      osc633('B'),
      osc633(`Q;${b64('show me running services')}`), // mid-prompt query
      osc633('E;ls'),
      'ls\r\n',
      osc633('C'),
      'file1.txt\n',
      osc633('D;0'),
    ].join(''));

    expect(blocks).toHaveLength(1);
    expect(blocks[0].command).toBe('ls');
    expect(blocks[0].exitCode).toBe(0);
  });

  it('decodes every hex escape and escaped backslashes in OSC 633;E', () => {
    const tracker = new CommandBlockTracker({ sessionId: 's' });
    const blocks = captureBlocks(tracker);

    tracker.feed(`${osc633('A')}${osc633('E;echo\\x20"a\\x3bb\\\\c\\x09d"')}${osc633('C')}${osc633('D;0')}`);

    expect(blocks[0].command).toBe('echo "a;b\\c\td"');
  });

  describe('isAtPrompt', () => {
    it('is false before any hook has reported', () => {
      const tracker = new CommandBlockTracker({ sessionId: 's' });
      tracker.feed('user@host:~$ ');
      expect(tracker.isAtPrompt()).toBe(false);
    });

    it('is true at a hooked prompt and false while a command is open', () => {
      const tracker = new CommandBlockTracker({ sessionId: 's' });
      tracker.feed(`${osc633('A')}$ ${osc633('B')}`);
      expect(tracker.isAtPrompt()).toBe(true);

      tracker.feed(`${osc633('E;sudo\\x20-i')}${osc633('C')}`);
      expect(tracker.isAtPrompt()).toBe(false);

      // Nested shell without hooks prints its own prompt: still not at *our* prompt.
      tracker.feed('root@host:~# ');
      expect(tracker.isAtPrompt()).toBe(false);

      tracker.feed(`${osc633('D;0')}${osc633('A')}$ `);
      expect(tracker.isAtPrompt()).toBe(true);
    });
  });

  describe('wrapped runs (OSC 633;R)', () => {
    const RUN = 'tl-0123456789ab';

    it('completes on its marker without any other hook, stripping the echoed line', () => {
      const tracker = new CommandBlockTracker({ sessionId: 's' });
      const blocks = captureBlocks(tracker);

      tracker.beginRun(RUN, 'echo hi');
      tracker.feed(` echo hi; printf '\\033]633;R;${RUN};%d\\007' $?\r\nhi\r\n${osc633(`R;${RUN};0`)}user@host:~$ `);

      expect(blocks).toHaveLength(1);
      expect(blocks[0].id).toBe(RUN);
      expect(blocks[0].command).toBe('echo hi');
      expect(blocks[0].output).toBe('hi\n');
      expect(blocks[0].exitCode).toBe(0);
      expect(blocks[0].shellIntegrated).toBe(false);
    });

    it('exposes a running snapshot without the echo', () => {
      const tracker = new CommandBlockTracker({ sessionId: 's' });
      tracker.beginRun(RUN, 'tail -f x');
      tracker.feed(' tail -f x; printf ...\r\nline1\r\n');

      expect(tracker.snapshotRunning(RUN)?.output).toBe('line1\n');
      expect(tracker.snapshotRunning('tl-ffffffffffff')).toBeNull();
    });

    it('completes inside a nested shell while the outer block stays open', () => {
      const tracker = new CommandBlockTracker({ sessionId: 's' });
      const blocks = captureBlocks(tracker);

      tracker.feed(`${osc633('A')}$ ${osc633('B')}${osc633('E;sudo\\x20-i')}${osc633('C')}root# `);
      const outer = tracker.snapshotPending();

      tracker.beginRun(RUN, 'id -u');
      tracker.feed(` id -u; printf ...\r\n0\r\n${osc633(`R;${RUN};0`)}root# `);

      expect(blocks.map((b) => b.id)).toEqual([RUN]);
      expect(blocks[0].output).toBe('0\n');
      expect(tracker.snapshotPending()?.blockId).toBe(outer?.blockId);
    });

    it('drops the duplicate C/D block a hooked shell reports for the wrapped line', () => {
      const tracker = new CommandBlockTracker({ sessionId: 's' });
      const blocks = captureBlocks(tracker);

      tracker.beginRun(RUN, 'ls');
      tracker.feed([
        ` ls; printf '\\033]633;R;${RUN};%d\\007' $?\r\n`,
        osc633(`E;ls\\x3b\\x20printf\\x20'\\\\033]633\\x3bR\\x3b${RUN}\\x3b%d\\\\007'\\x20$?`),
        osc633('C'),
        'a\r\n',
        osc633(`R;${RUN};0`),
        osc633('D;0'),
      ].join(''));

      expect(blocks.map((b) => b.id)).toEqual([RUN]);
    });

    it('ignores markers for unknown runs and rejects malformed run ids', () => {
      const tracker = new CommandBlockTracker({ sessionId: 's' });
      const blocks = captureBlocks(tracker);

      tracker.feed(osc633('R;tl-aaaaaaaaaaaa;0'));
      expect(blocks).toHaveLength(0);
      expect(() => tracker.beginRun('rm -rf', 'x')).toThrow();
    });

    it('evicts the oldest unfinished run beyond the cap', () => {
      const tracker = new CommandBlockTracker({ sessionId: 's' });
      const ids = Array.from({ length: 17 }, (_, i) => `tl-${i.toString(16).padStart(12, '0')}`);
      for (const id of ids) {
        tracker.beginRun(id, 'x');
      }

      expect(tracker.snapshotRunning(ids[0])).toBeNull();
      expect(tracker.snapshotRunning(ids[16])).not.toBeNull();
    });
  });
});
