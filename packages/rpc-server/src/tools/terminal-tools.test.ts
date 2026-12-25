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

import type { IAgentTool, IAgentToolRegistryService } from '@termlnk/agent';
import type { ILogService } from '@termlnk/core';
import type { ISSHToolService } from '@termlnk/rpc';
import type { IPTYSessionService } from '@termlnk/terminal';
import { Buffer } from 'node:buffer';
import { PTYSessionStatus } from '@termlnk/terminal';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CommandBlockService } from '../services/shell-integration/command-block.service';
import { buildWrappedCommand, registerTerminalTools } from './terminal-tools';

const ESC = '\u001B';
const BEL = '\u0007';
function osc633(data: string): string {
  return `${ESC}]633;${data}${BEL}`;
}

function createLogService(): ILogService {
  return {
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } as unknown as ILogService;
}

function createFakeSshToolService(): ISSHToolService {
  return {
    listHosts: vi.fn(),
    connectHost: vi.fn(),
    closeSession: vi.fn(),
    listSessions: vi.fn(),
    writeToSession: vi.fn(),
    getSessionData$: vi.fn().mockReturnValue(null),
    getSessionStatus: vi.fn().mockReturnValue(null),
    isReconnecting: vi.fn().mockReturnValue(false),
    reconnectSession: vi.fn(),
  } as unknown as ISSHToolService;
}

interface ITestHarness {
  tools: Record<string, IAgentTool>;
  dataStream: Subject<Buffer>;
  commandBlockService: CommandBlockService;
  writeCalls: string[];
  sshToolService: ISSHToolService;
}

function createHarness(sessionId: string): ITestHarness {
  const logService = createLogService();
  const commandBlockService = new CommandBlockService(logService);
  const dataStream = new Subject<Buffer>();
  const writeCalls: string[] = [];

  const fakePtySession = {
    sessionId,
    data$: dataStream.asObservable(),
    status: PTYSessionStatus.READY,
    write: (text: string) => writeCalls.push(text),
  };

  const ptySessionService = {
    getSession: (id: string) => (id === sessionId ? fakePtySession : undefined),
    write: async (id: string, text: string) => {
      if (id === sessionId) {
        writeCalls.push(text);
      }
    },
    createSession: vi.fn(),
    closeSession: vi.fn(),
    getAllSessions: vi.fn(),
    resize: vi.fn(),
    getShellPath: vi.fn(),
  } as unknown as IPTYSessionService;

  commandBlockService.attachSession(sessionId, dataStream.asObservable());

  const tools: Record<string, IAgentTool> = {};
  const registry = {
    registerTool(tool: IAgentTool) {
      tools[tool.name] = tool;
      return { dispose: () => delete tools[tool.name] };
    },
    unregisterTool: vi.fn(),
    getTools: vi.fn(),
    getToolByName: vi.fn(),
  } as unknown as IAgentToolRegistryService;

  const sshToolService = createFakeSshToolService();
  registerTerminalTools(
    {
      sshToolService,
      logService,
      ptySessionService,
      commandBlockService,
    },
    registry
  );

  return { tools, dataStream, commandBlockService, writeCalls, sshToolService };
}

function emitBytes(stream: Subject<Buffer>, text: string): void {
  stream.next(Buffer.from(text, 'utf8'));
}

function resultOf(result: { content: unknown[] }): Record<string, unknown> {
  return JSON.parse((result.content[0] as { text: string }).text) as Record<string, unknown>;
}

function atPrompt(stream: Subject<Buffer>): void {
  emitBytes(stream, `${osc633('A')}user@host:~$ ${osc633('B')}`);
}

function tick(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

function runIdOf(written: string): string {
  const match = written.match(/633;R;(tl-[0-9a-f]+);/);
  if (!match) {
    throw new Error(`not a wrapped command: ${written}`);
  }
  return match[1];
}

describe('buildWrappedCommand', () => {
  const ID = 'tl-0123456789ab';
  const MARKER = `printf '\\033]633;R;${ID};%d\\007' $?`;

  it('appends the marker on the same line, with a leading space for history', () => {
    expect(buildWrappedCommand('ls -la', ID)).toBe(` ls -la; ${MARKER}`);
  });

  it('drops trailing separators and unquoted comments', () => {
    expect(buildWrappedCommand('ls;  ', ID)).toBe(` ls; ${MARKER}`);
    expect(buildWrappedCommand('ls # list', ID)).toBe(` ls; ${MARKER}`);
  });

  it('keeps # inside quotes and parameter expansions', () => {
    // eslint-disable-next-line no-template-curly-in-string -- shell syntax under test
    expect(buildWrappedCommand('echo "#x" \'#y\' $# ${#a}', ID)).toBe(` echo "#x" '#y' $# \${#a}; ${MARKER}`);
  });

  it('does not add `;` after a background job', () => {
    expect(buildWrappedCommand('sleep 9 &', ID)).toBe(` sleep 9 & ${MARKER}`);
    expect(buildWrappedCommand('a && b', ID)).toBe(` a && b; ${MARKER}`);
  });

  it('puts the marker on its own line for multi-line commands', () => {
    expect(buildWrappedCommand('cat <<EOF\nx\nEOF', ID)).toBe(` cat <<EOF\nx\nEOF\n${MARKER}`);
  });
});

describe('termlnk_terminal_run', () => {
  describe('at a hooked prompt', () => {
    it('writes the bare command and returns its own C/D block', async () => {
      const { tools, dataStream, writeCalls } = createHarness('sess-run');
      atPrompt(dataStream);

      const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-run', command: 'ls', timeoutMs: 2000 });
      await tick();
      expect(writeCalls).toEqual(['ls\r']);

      emitBytes(dataStream, `${osc633('E;ls')}${osc633('C')}file1\nfile2\n${osc633('D;0')}`);

      const parsed = resultOf(await resultPromise);
      expect(parsed.status).toBe('completed');
      expect(parsed.exitCode).toBe(0);
      expect(parsed.command).toBe('ls');
      expect(parsed.output).toBe('file1\nfile2\n');
      expect(parsed.shellIntegrated).toBe(true);
      expect(parsed.seq).toBe(1);
    });

    it('reports the command it sent, not the shell\'s E label', async () => {
      const { tools, dataStream } = createHarness('sess-label');
      atPrompt(dataStream);

      const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-label', command: 'ls | wc -l' });
      await tick();
      emitBytes(dataStream, `${osc633('E;ls')}${osc633('C')}3\n${osc633('D;0')}`);

      expect(resultOf(await resultPromise).command).toBe('ls | wc -l');
    });

    it('returns the running block on timeout', async () => {
      const { tools, dataStream } = createHarness('sess-t');
      atPrompt(dataStream);

      const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-t', command: 'sleep 5', timeoutMs: 1000 });
      await tick();
      emitBytes(dataStream, `${osc633('E;sleep\\x205')}${osc633('C')}still running\n`);

      const parsed = resultOf(await resultPromise);
      expect(parsed.status).toBe('timeout');
      expect(parsed.output).toContain('still running');
      expect(parsed.blockId).toBeTruthy();
      expect(parsed.hint).toContain('termlnk_terminal_poll_block');
    });

    it('reports a command that never started', async () => {
      vi.useFakeTimers();
      try {
        const { tools, dataStream } = createHarness('sess-ns');
        atPrompt(dataStream);

        const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-ns', command: 'ls', timeoutMs: 1000 });
        await vi.advanceTimersByTimeAsync(1000);

        const parsed = resultOf(await resultPromise);
        expect(parsed.status).toBe('timeout');
        expect(parsed.blockId).toBeUndefined();
        expect(parsed.hint).toContain('never started');
      } finally {
        vi.useRealTimers();
      }
    });

    it('with waitForExit=false returns a running status as soon as C is seen', async () => {
      const { tools, dataStream } = createHarness('sess-bg');
      atPrompt(dataStream);

      const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-bg', command: 'tail -f /var/log/foo', waitForExit: false });
      await tick();
      emitBytes(dataStream, `${osc633('E;tail')}${osc633('C')}`);

      const parsed = resultOf(await resultPromise);
      expect(parsed.status).toBe('running');
      expect(parsed.blockId).toBeTruthy();
      expect(parsed.hint).toContain('poll_block');
    });

    it('keeps likely streaming commands in foreground for legacy calls', async () => {
      const { tools, dataStream, writeCalls } = createHarness('sess-legacy-fg');
      atPrompt(dataStream);

      const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-legacy-fg', command: 'pnpm dev', timeoutMs: 1000 });
      await tick();
      expect(writeCalls).toEqual(['pnpm dev\r']);
      emitBytes(dataStream, `${osc633('E;pnpm\\x20dev')}${osc633('C')}ready\n`);

      const parsed = resultOf(await resultPromise);
      expect(parsed.status).toBe('timeout');
      expect(parsed.output).toContain('ready');
    });

    it('auto-backgrounds likely streaming commands when mode=auto is explicit', async () => {
      const { tools, dataStream } = createHarness('sess-auto-bg');
      atPrompt(dataStream);

      const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-auto-bg', command: 'pnpm dev', mode: 'auto', timeoutMs: 120000 });
      await tick();
      emitBytes(dataStream, `${osc633('E;pnpm\\x20dev')}${osc633('C')}`);

      const parsed = resultOf(await resultPromise);
      expect(parsed.status).toBe('running');
      expect(parsed.mode).toBe('auto-background');
    });

    it('ignores a stray D that arrives before its own block starts', async () => {
      const { tools, dataStream } = createHarness('sess-race');
      atPrompt(dataStream);

      const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-race', command: 'whoami' });
      await tick();
      emitBytes(dataStream, `${osc633('D;7')}${osc633('A')}$ ${osc633('E;whoami')}${osc633('C')}me\n${osc633('D;0')}`);

      const parsed = resultOf(await resultPromise);
      expect(parsed.exitCode).toBe(0);
      expect(parsed.output).toBe('me\n');
    });
  });

  it('wraps multi-line commands even at a hooked prompt', async () => {
    const { tools, dataStream, writeCalls } = createHarness('sess-multi');
    atPrompt(dataStream);

    const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-multi', command: 'cd /tmp\nls' });
    await tick();
    expect(writeCalls[0]).toMatch(/^ cd \/tmp\nls\nprintf '\\033\]633;R;tl-[0-9a-f]+;%d\\007' \$\?\r$/);

    // The first line's own C/D block must not end the call.
    emitBytes(dataStream, `${osc633('E;cd\\x20/tmp')}${osc633('C')}${osc633('D;0')}${osc633('A')}$ ${osc633('E;ls')}${osc633('C')}a\n${osc633('D;0')}`);
    emitBytes(dataStream, osc633(`R;${runIdOf(writeCalls[0])};0`));

    const parsed = resultOf(await resultPromise);
    expect(parsed.status).toBe('completed');
    expect(parsed.shellIntegrated).toBe(false);
  });

  describe('without a hooked prompt', () => {
    it('wraps the command and completes on its R marker in a shell without hooks', async () => {
      const { tools, dataStream, writeCalls } = createHarness('sess-plain');
      emitBytes(dataStream, 'user@host:~$ ');

      const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-plain', command: 'echo hello', timeoutMs: 120000 });
      await tick();
      expect(writeCalls).toHaveLength(1);
      expect(writeCalls[0]).toMatch(/^ echo hello; printf '\\033\]633;R;tl-[0-9a-f]+;%d\\007' \$\?\r$/);
      const runId = runIdOf(writeCalls[0]);

      emitBytes(dataStream, `${writeCalls[0].trimEnd()}\r\nhello\r\n${osc633(`R;${runId};0`)}user@host:~$ `);

      const parsed = resultOf(await resultPromise);
      expect(parsed.status).toBe('completed');
      expect(parsed.blockId).toBe(runId);
      expect(parsed.command).toBe('echo hello');
      expect(parsed.output).toBe('hello\n');
      expect(parsed.exitCode).toBe(0);
      expect(parsed.shellIntegrated).toBe(false);
    });

    it('wraps the command inside a nested shell and leaves the outer block open', async () => {
      const { tools, dataStream, writeCalls, commandBlockService } = createHarness('sess-nested');
      atPrompt(dataStream);
      emitBytes(dataStream, `${osc633('E;sudo\\x20-i')}${osc633('C')}root# `);

      const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-nested', command: 'false' });
      await tick();
      const runId = runIdOf(writeCalls[0]);
      emitBytes(dataStream, `\r\n${osc633(`R;${runId};1`)}root# `);

      const parsed = resultOf(await resultPromise);
      expect(parsed.status).toBe('completed');
      expect(parsed.exitCode).toBe(1);
      expect(commandBlockService.getPendingSnapshot('sess-nested')).not.toBeNull();
    });

    it('returns a pollable run id in background mode', async () => {
      const { tools, dataStream, writeCalls } = createHarness('sess-wbg');

      const parsed = resultOf(await tools.termlnk_terminal_run.handler({ sessionId: 'sess-wbg', command: 'tail -f x', waitForExit: false }));
      const runId = runIdOf(writeCalls[0]);
      expect(parsed.status).toBe('running');
      expect(parsed.blockId).toBe(runId);
      expect(parsed.shellIntegrated).toBe(false);

      emitBytes(dataStream, 'echo\r\nline1\r\n');
      const poll = resultOf(await tools.termlnk_terminal_poll_block.handler({ sessionId: 'sess-wbg', blockId: runId, maxWaitMs: 100 }));
      expect(poll.status).toBe('running');
      expect(poll.output).toBe('line1\n');

      emitBytes(dataStream, osc633(`R;${runId};130`));
      const done = resultOf(await tools.termlnk_terminal_poll_block.handler({ sessionId: 'sess-wbg', blockId: runId }));
      expect(done.status).toBe('completed');
      expect(done.exitCode).toBe(130);
    });
  });

  it('stops waiting when the call is aborted', async () => {
    const { tools, dataStream } = createHarness('sess-abort');
    atPrompt(dataStream);
    const controller = new AbortController();

    const resultPromise = tools.termlnk_terminal_run.handler({ sessionId: 'sess-abort', command: 'sleep 60', timeoutMs: 120000 }, { signal: controller.signal });
    await tick();
    emitBytes(dataStream, `${osc633('E;sleep\\x2060')}${osc633('C')}`);
    controller.abort();

    const parsed = resultOf(await resultPromise);
    expect(parsed.status).toBe('cancelled');
    expect(parsed.blockId).toBeTruthy();
  });

  it('does not write anything when already aborted', async () => {
    const { tools, writeCalls } = createHarness('sess-pre-abort');
    const controller = new AbortController();
    controller.abort();

    const result = await tools.termlnk_terminal_run.handler({ sessionId: 'sess-pre-abort', command: 'ls' }, { signal: controller.signal });
    expect(result.isError).toBe(true);
    expect(writeCalls).toEqual([]);
  });
});

describe('termlnk_terminal_list_blocks / read_block / poll_block', () => {
  it('list_blocks returns metadata only, read_block returns full output, poll_block finds running blocks', async () => {
    const { tools, dataStream } = createHarness('sess-list');
    const run = tools.termlnk_terminal_run;

    atPrompt(dataStream);
    const p1 = run.handler({ sessionId: 'sess-list', command: 'pwd', timeoutMs: 1000 });
    await tick();
    emitBytes(dataStream, `${osc633('E;pwd')}${osc633('C')}/home/user\n${osc633('D;0')}`);
    await p1;

    const list = resultOf(await tools.termlnk_terminal_list_blocks.handler({ sessionId: 'sess-list' })) as {
      blocks: Array<{ command: string; exitCode: number; outputPreview: string }>;
      totalFinished: number;
    };
    expect(list.totalFinished).toBe(1);
    expect(list.blocks[0].command).toBe('pwd');
    expect(list.blocks[0].exitCode).toBe(0);
    expect(list.blocks[0].outputPreview).toBe('/home/user');

    const read = resultOf(await tools.termlnk_terminal_read_block.handler({ sessionId: 'sess-list', seq: 1 }));
    expect(read.command).toBe('pwd');
    expect(read.output).toBe('/home/user\n');

    atPrompt(dataStream);
    const runningPromise = run.handler({ sessionId: 'sess-list', command: 'tail -f x', waitForExit: false });
    await tick();
    emitBytes(dataStream, `${osc633('E;tail')}${osc633('C')}line1\n`);
    const running = resultOf(await runningPromise) as { blockId: string };

    emitBytes(dataStream, 'line2\n');
    const poll = resultOf(await tools.termlnk_terminal_poll_block.handler({ sessionId: 'sess-list', blockId: running.blockId, maxWaitMs: 150 }));
    expect(poll.status).toBe('running');
    expect(poll.isRunning).toBe(true);
    expect(poll.output).toContain('line1');
    expect(poll.output).toContain('line2');

    emitBytes(dataStream, osc633('D;0'));
    const done = resultOf(await tools.termlnk_terminal_poll_block.handler({ sessionId: 'sess-list', blockId: running.blockId, maxWaitMs: 500 }));
    expect(done.status).toBe('completed');
    expect(done.exitCode).toBe(0);
    expect(done.isRunning).toBe(false);
  });
});

describe('terminal tools when the shell goes away', () => {
  it('run returns at once with the partial output and an unknown outcome', async () => {
    const { tools, dataStream, commandBlockService, sshToolService } = createHarness('s-1');
    atPrompt(dataStream);
    const running = tools.termlnk_terminal_run.handler({ sessionId: 's-1', command: 'npm run build', timeoutMs: 120000 });
    await tick();
    emitBytes(dataStream, `${osc633('E;npm run build')}${osc633('C')}building\r\n`);

    vi.mocked(sshToolService.getSessionStatus).mockReturnValue('error');
    commandBlockService.interruptSession('s-1');

    const result = resultOf(await running);
    expect(result).toMatchObject({ status: 'disconnected', command: 'npm run build', exitCode: null });
    expect(result.output).toContain('building');

    const polled = resultOf(await tools.termlnk_terminal_poll_block.handler({ sessionId: 's-1', blockId: result.blockId }));
    expect(polled).toMatchObject({ status: 'disconnected', exitCode: null });
  });

  it('run returns at once when the drop comes before the command started', async () => {
    const { tools, dataStream, commandBlockService, sshToolService } = createHarness('s-1');
    atPrompt(dataStream);
    const running = tools.termlnk_terminal_run.handler({ sessionId: 's-1', command: 'ls', timeoutMs: 120000 });
    await tick();
    vi.mocked(sshToolService.getSessionStatus).mockReturnValue('error');
    commandBlockService.interruptSession('s-1');

    expect(resultOf(await running)).toMatchObject({ status: 'disconnected', blockId: null });
  });

  it('run reports a closed session when the command ended the shell', async () => {
    const { tools, dataStream, commandBlockService } = createHarness('s-1');
    atPrompt(dataStream);
    const running = tools.termlnk_terminal_run.handler({ sessionId: 's-1', command: 'exit', timeoutMs: 120000 });
    await tick();
    commandBlockService.detachSession('s-1');

    expect(resultOf(await running)).toMatchObject({ status: 'session_closed' });
  });

  it('a wrapped run is interrupted too, and the next shell tracks commands again', async () => {
    const { tools, dataStream, commandBlockService, writeCalls, sshToolService } = createHarness('s-1');
    const running = tools.termlnk_terminal_run.handler({ sessionId: 's-1', command: 'make', timeoutMs: 120000 });
    await tick();
    emitBytes(dataStream, `${writeCalls[0]}\r\ncompiling\r\n`);
    vi.mocked(sshToolService.getSessionStatus).mockReturnValue('error');
    commandBlockService.interruptSession('s-1');
    expect(resultOf(await running)).toMatchObject({ status: 'disconnected', output: expect.stringContaining('compiling') });

    vi.mocked(sshToolService.getSessionStatus).mockReturnValue(null);
    atPrompt(dataStream);
    const next = tools.termlnk_terminal_run.handler({ sessionId: 's-1', command: 'pwd' });
    await tick();
    emitBytes(dataStream, `${osc633('E;pwd')}${osc633('C')}/root\r\n${osc633('D;0')}`);
    expect(resultOf(await next)).toMatchObject({ status: 'completed', exitCode: 0 });
  });

  it('reconnect asks for the user when credentials are needed', async () => {
    const { tools, sshToolService } = createHarness('s-1');
    vi.mocked(sshToolService.reconnectSession).mockResolvedValue({ status: 'auth_failed', needsUser: true, error: 'denied' });
    expect(resultOf(await tools.termlnk_terminal_reconnect.handler({ sessionId: 's-1' })))
      .toMatchObject({ status: 'not_connected', error: 'denied', hint: expect.stringContaining('user') });

    vi.mocked(sshToolService.reconnectSession).mockResolvedValue({ status: 'ready' });
    expect(resultOf(await tools.termlnk_terminal_reconnect.handler({ sessionId: 's-1' }))).toMatchObject({ status: 'reconnected' });
  });

  it('reconnect needs no approval only while the app is reconnecting anyway', () => {
    const { tools, sshToolService } = createHarness('s-1');
    expect(tools.termlnk_terminal_reconnect.resolveMetadata?.({ sessionId: 's-1' })).toBeUndefined();
    vi.mocked(sshToolService.isReconnecting).mockReturnValue(true);
    expect(tools.termlnk_terminal_reconnect.resolveMetadata?.({ sessionId: 's-1' })).toEqual({ isReadOnly: true });
  });
});
