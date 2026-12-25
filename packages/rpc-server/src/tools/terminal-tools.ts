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

import type { IAgentTool, IAgentToolRegistryService, IAgentToolResult } from '@termlnk/agent';
import type { IDisposable, ILogService } from '@termlnk/core';
import type { ISSHToolService } from '@termlnk/rpc';
import type { IPTYSessionService, ITerminalCommand } from '@termlnk/terminal';
import type { Buffer as NodeBuffer } from 'node:buffer';
import type { Observable } from 'rxjs';
import type { ICommandBlockService } from '../services/shell-integration/command-block.service';
import { randomBytes } from 'node:crypto';
import { PTYSessionStatus } from '@termlnk/terminal';
import { concat, filter, firstValueFrom, fromEvent, map, merge, NEVER, of, ReplaySubject, switchMap, take, timeout, timer } from 'rxjs';

export type TerminalRunMode = 'auto' | 'foreground' | 'background';

export const BLOCK_START_TIMEOUT_MS = 5000;

export interface IRunModeResolution {
  mode: TerminalRunMode;
  explicitMode: boolean;
}

export interface ITerminalToolDeps {
  sshToolService: ISSHToolService;
  logService: ILogService;
  ptySessionService?: IPTYSessionService;
  commandBlockService?: ICommandBlockService;
}

export function registerTerminalTools(deps: ITerminalToolDeps, toolRegistry: IAgentToolRegistryService): IDisposable[] {
  const { sshToolService, logService, ptySessionService, commandBlockService } = deps;

  const disposables: IDisposable[] = [];

  disposables.push(
    toolRegistry.registerTool(createCreateSessionTool(sshToolService, ptySessionService, logService))
  );

  disposables.push(
    toolRegistry.registerTool(createListSessionsTool(sshToolService, logService, ptySessionService))
  );

  if (commandBlockService) {
    disposables.push(
      toolRegistry.registerTool(createRunTool(commandBlockService, sshToolService, logService, ptySessionService))
    );
    disposables.push(
      toolRegistry.registerTool(createListBlocksTool(commandBlockService, logService))
    );
    disposables.push(
      toolRegistry.registerTool(createReadBlockTool(commandBlockService, logService))
    );
    disposables.push(
      toolRegistry.registerTool(createPollBlockTool(commandBlockService, sshToolService, logService))
    );
  }

  disposables.push(
    toolRegistry.registerTool(createReconnectTool(sshToolService, logService))
  );

  disposables.push(
    toolRegistry.registerTool(createCloseSessionTool(sshToolService, logService, ptySessionService))
  );

  return disposables;
}

function createCreateSessionTool(
  sshToolService: ISSHToolService,
  ptySessionService: IPTYSessionService | undefined,
  logService: ILogService
): IAgentTool {
  return {
    name: 'termlnk_terminal_create_session',
    label: 'Create Terminal Session',
    category: 'terminal',
    description: 'Open a terminal session and return its sessionId. Pass hostId to open an SSH session to a configured host (use termlnk_host_list first); omit hostId to open a local PTY. Before opening, call termlnk_terminal_list_sessions to avoid duplicates.',
    inputSchema: {
      type: 'object',
      properties: {
        hostId: {
          type: 'string',
          description: 'Configured host ID for an SSH session. Omit to open a local PTY.',
        },
        cols: { type: 'number', description: 'Terminal width in columns. Default: 80.', default: 80 },
        rows: { type: 'number', description: 'Terminal height in rows. Default: 24.', default: 24 },
      },
    },
    handler: async (args) => {
      try {
        const hostId = typeof args.hostId === 'string' && args.hostId ? args.hostId : null;
        const cols = Number(args.cols) || 80;
        const rows = Number(args.rows) || 24;

        if (hostId) {
          const result = await sshToolService.connectHost(hostId, cols, rows);
          return jsonOk({
            success: true,
            type: 'ssh',
            sessionId: result.sessionId,
            hostId: result.hostId,
            hostLabel: result.hostLabel,
          });
        }

        if (!ptySessionService) {
          return jsonError('Local PTY is not available in this process; pass a hostId to open a remote SSH session.');
        }

        const sessionId = await ptySessionService.createSession({ cols, rows });
        return jsonOk({ success: true, type: 'local', sessionId });
      } catch (err) {
        logService.error('[TerminalTools]', 'create_session failed:', err);
        return jsonError(`Failed to create session: ${formatError(err)}`);
      }
    },
  };
}

function createListSessionsTool(sshToolService: ISSHToolService, logService: ILogService, ptySessionService?: IPTYSessionService): IAgentTool {
  return {
    name: 'termlnk_terminal_list_sessions',
    label: 'List Terminal Sessions',
    category: 'terminal',
    description: 'List active terminal sessions (SSH + local PTY). Always call before operating on a session — never assume a sessionId. Returns id, type, host label, status.',
    isReadOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          description: 'Filter by status. If omitted, all sessions are returned.',
          enum: ['idle', 'connecting', 'authenticating', 'opening_shell', 'ready', 'auth_failed', 'error'],
        },
      },
    },
    handler: async (args) => {
      try {
        const statusFilter = typeof args.status === 'string' ? args.status : undefined;

        const sshSessions = await sshToolService.listSessions(statusFilter);

        const ptyInfos: { sessionId: string; type: 'local'; status: string; isConnected: boolean }[] = [];
        if (ptySessionService) {
          const ptySessions = ptySessionService.getAllSessions();
          for (const session of ptySessions) {
            const status = session.status;
            if (statusFilter && status !== statusFilter) {
              continue;
            }
            ptyInfos.push({
              sessionId: session.sessionId,
              type: 'local' as const,
              status,
              isConnected: status === PTYSessionStatus.READY,
            });
          }
        }

        const sessions = [...sshSessions, ...ptyInfos];
        return jsonOk({ sessions, count: sessions.length });
      } catch (err) {
        logService.error('[TerminalTools]', 'list_sessions failed:', err);
        return jsonError(`Failed to list sessions: ${formatError(err)}`);
      }
    },
  };
}

function createCloseSessionTool(
  sshToolService: ISSHToolService,
  logService: ILogService,
  ptySessionService?: IPTYSessionService
): IAgentTool {
  return {
    name: 'termlnk_terminal_close_session',
    label: 'Close Terminal Session',
    category: 'terminal',
    description: 'Close a terminal session (SSH or local PTY) and its UI tab. The sessionId becomes invalid after this call.',
    isDestructive: true,
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'Session ID to close.' },
      },
      required: ['sessionId'],
    },
    handler: async (args) => {
      try {
        const sessionId = String(args.sessionId ?? '');
        if (!sessionId) {
          return jsonError('sessionId is required.');
        }

        const sshStatus = sshToolService.getSessionStatus(sessionId);
        if (sshStatus !== null) {
          await sshToolService.closeSession(sessionId);
          return jsonOk({ success: true, sessionId, type: 'ssh' });
        }

        if (ptySessionService) {
          const ptySession = ptySessionService.getSession(sessionId);
          if (ptySession) {
            await ptySessionService.closeSession(sessionId);
            return jsonOk({ success: true, sessionId, type: 'local' });
          }
        }

        return jsonError(`Session "${sessionId}" not found.`);
      } catch (err) {
        logService.error('[TerminalTools]', 'close_session failed:', err);
        return jsonError(`Failed to close session: ${formatError(err)}`);
      }
    },
  };
}

function createReconnectTool(sshToolService: ISSHToolService, logService: ILogService): IAgentTool {
  return {
    name: 'termlnk_terminal_reconnect',
    label: 'Reconnect Terminal Session',
    category: 'terminal',
    description: 'Reconnect an SSH session whose connection dropped, keeping its sessionId and tab, and wait for the result. If an automatic reconnect is under way, this waits for it. The session gets a new shell: the working directory, environment variables and foreground programs of the old one are gone.',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'The disconnected SSH session ID.' },
        timeoutMs: { type: 'number', description: 'Max ms to wait. Default 60000, max 120000.', default: 60000 },
      },
      required: ['sessionId'],
    },
    // Waiting for a reconnect the app already decided on changes nothing.
    resolveMetadata: (args) => (sshToolService.isReconnecting(String(args.sessionId ?? '')) ? { isReadOnly: true } : undefined),
    handler: async (args, context) => {
      try {
        const sessionId = String(args.sessionId ?? '');
        if (!sessionId) {
          return jsonError('sessionId is required.');
        }
        const timeoutMs = Math.min(Math.max(Number(args.timeoutMs) || 60000, 1000), 120000);
        const result = await sshToolService.reconnectSession(sessionId, timeoutMs, context?.signal);
        if (result.status === 'ready') {
          return jsonOk({ status: 'reconnected', sessionId, hint: NEW_SHELL_HINT });
        }
        return jsonOk({
          status: 'not_connected',
          sessionId,
          sessionStatus: result.status,
          error: result.error,
          hint: result.needsUser
            ? 'Reconnecting needs input only the user can give in the terminal tab (password, prompt or host key). Ask the user, then continue once they confirm.'
            : 'The host is still unreachable. Tell the user; do not open a second session to work around it.',
        });
      } catch (err) {
        logService.error('[TerminalTools]', 'reconnect failed:', err);
        return jsonError(`Failed to reconnect: ${formatError(err)}`);
      }
    },
  };
}

const NEW_SHELL_HINT = 'This is a new shell: cd back and set the environment again. Check whether an interrupted command finished, partly ran or is still running before deciding to run it again.';

type IRunEvent = { type: 'started'; blockId: string } | { type: 'finished'; block: ITerminalCommand } | { type: 'interrupted' };

type IWaitOutcome<T> = { kind: 'value'; value: T } | { kind: 'timeout' } | { kind: 'aborted' };

function createRunTool(
  commandBlockService: ICommandBlockService,
  sshToolService: ISSHToolService,
  logService: ILogService,
  ptySessionService?: IPTYSessionService
): IAgentTool {
  return {
    name: 'termlnk_terminal_run',
    label: 'Run Terminal Command',
    category: 'terminal',
    description: 'Run a command in a terminal session and return a structured result (exit code, ANSI-stripped output, cwd, duration, blockId). Use mode=auto, mode=background, or waitForExit=false for long-running commands, then poll the returned blockId with termlnk_terminal_poll_block. If outputTruncated is true, fetch more via termlnk_terminal_read_block. For destructive commands (rm -rf, dd, mkfs, DROP TABLE, shutdown, git push --force, ...) confirm with the user first.',
    isDestructive: true,
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'Session ID to run the command in.' },
        command: { type: 'string', description: 'Command to execute. Do NOT include a trailing newline — it is added automatically.' },
        timeoutMs: { type: 'number', description: 'Max ms to wait. Default 15000, max 120000. On timeout, returns partial output + blockId.', default: 15000 },
        outputPreviewLines: { type: 'number', description: 'Max lines of output returned inline. Default 200.', default: 200 },
        mode: {
          type: 'string',
          description: 'Execution mode. auto backgrounds known streaming commands; foreground waits for command exit; background returns after command start. Omit to preserve legacy foreground behavior.',
          enum: ['auto', 'foreground', 'background'],
        },
        waitForExit: { type: 'boolean', description: 'Backward-compatible alias. false maps to mode=background when mode is omitted.', default: true },
      },
      required: ['sessionId', 'command'],
    },
    /** Approval itself is handled by the agent-core wrap layer, not here. */
    resolveMetadata: (args) => {
      const sessionId = String(args.sessionId ?? '');
      if (!sessionId) {
        return undefined;
      }
      const isSSH = sshToolService.getSessionStatus(sessionId) !== null;
      return { terminalSessionType: isSSH ? 'ssh' : 'local' };
    },
    handler: async (args, context) => {
      try {
        const sessionId = String(args.sessionId ?? '');
        const command = String(args.command ?? '');
        const timeoutMs = Math.min(Math.max(Number(args.timeoutMs) || 15000, 1000), 120000);
        const outputPreviewLines = Math.min(Math.max(Number(args.outputPreviewLines) || 200, 1), 10000);
        const signal = context?.signal;

        if (!sessionId || !command) {
          return jsonError('Both sessionId and command are required.');
        }
        if (signal?.aborted) {
          return jsonError('Cancelled before the command was sent.');
        }

        const { mode, explicitMode } = resolveRunMode(args.mode, args.waitForExit);
        const autoBackgrounded = mode === 'auto' && explicitMode && isLikelyStreamingCommand(command);
        const waitForExit = mode === 'foreground' || (mode === 'auto' && !autoBackgrounded);

        if (!commandBlockService.isAttached(sessionId)) {
          const data$ = resolveDataStream(sessionId, sshToolService, ptySessionService);
          if (!data$) {
            return jsonError(`Session "${sessionId}" not found.`);
          }
          commandBlockService.attachSession(sessionId, data$);
        }

        // Decided before writing, never by waiting: a shell whose hooks report
        // an idle prompt produces its own C/D block for a single-line command.
        // Anything else (no hooks, a nested shell under an open block, a
        // command still running, several lines that would each get a block)
        // gets an explicit end marker bound to this call.
        const body = command.replace(/[\r\n]+$/, '');
        const shellIntegrated = !body.includes('\n') && commandBlockService.isAtPrompt(sessionId);
        const runId = shellIntegrated ? null : createRunId();
        if (runId) {
          commandBlockService.beginRun(sessionId, runId, command);
        }
        const text = runId ? buildWrappedCommand(body, runId) : body;

        const events$ = new ReplaySubject<IRunEvent>();
        const subscription = trackBlock$(commandBlockService, sessionId, runId).subscribe(events$);
        let blockId = runId;
        subscription.add(events$.subscribe((event) => {
          if (event.type === 'started') {
            blockId = event.blockId;
          }
        }));

        try {
          const writeResult = await writeCommandToSession(sessionId, `${text}\r`, sshToolService, ptySessionService);
          if (!writeResult.ok) {
            return jsonError(writeResult.error);
          }

          const runMode = autoBackgrounded ? 'auto-background' : mode;
          const notStarted = (): IAgentToolResult => jsonOk({
            status: 'timeout',
            sessionId,
            command,
            shellIntegrated,
            hint: 'The shell reported an idle prompt but never started the command. It may be waiting for input (password prompt, pager, TUI). Inspect the terminal, or write "\\u0003" to interrupt.',
          });

          if (!waitForExit) {
            const started = await waitFor(events$, (e) => e.type === 'started' || e.type === 'interrupted', BLOCK_START_TIMEOUT_MS, signal);
            if (started.kind === 'value' && started.value.type === 'interrupted') {
              return interruptedResult(sessionId, command, null, outputPreviewLines, sshToolService);
            }
            if (started.kind === 'aborted') {
              return cancelledResult(sessionId, command, blockId);
            }
            if (started.kind === 'timeout' || !blockId) {
              return notStarted();
            }
            return jsonOk({
              status: 'running',
              blockId,
              sessionId,
              command,
              mode: runMode,
              shellIntegrated,
              hint: `Command started in background. Poll with termlnk_terminal_poll_block (blockId=${blockId}).`,
            });
          }

          const finished = await waitFor(events$, (e) => e.type !== 'started', timeoutMs, signal);
          if (finished.kind === 'value') {
            const block = finished.value.type === 'finished' ? finished.value.block : null;
            return !block || block.exitCode === null
              ? interruptedResult(sessionId, command, block, outputPreviewLines, sshToolService)
              : formatBlockResult({ ...block, command }, outputPreviewLines, false);
          }
          if (finished.kind === 'aborted') {
            return cancelledResult(sessionId, command, blockId);
          }
          if (!blockId) {
            return notStarted();
          }
          const running = commandBlockService.getRunningSnapshot(sessionId, blockId);
          return jsonOk({
            status: 'timeout',
            blockId,
            sessionId,
            command,
            shellIntegrated,
            output: truncateToLines(running?.output ?? '', outputPreviewLines).text,
            outputTotalBytes: running?.outputTotalBytes ?? 0,
            outputTruncated: true,
            hint: `Not finished after ${timeoutMs}ms. Poll with termlnk_terminal_poll_block (blockId=${blockId}) or send Ctrl-C by writing "\\u0003" to interrupt.`,
          });
        } finally {
          subscription.unsubscribe();
          events$.complete();
        }
      } catch (err) {
        logService.error('[TerminalTools]', 'run failed:', err);
        return jsonError(`Failed to run command: ${formatError(err)}`);
      }
    },
  };
}

function createListBlocksTool(
  commandBlockService: ICommandBlockService,
  logService: ILogService
): IAgentTool {
  return {
    name: 'termlnk_terminal_list_blocks',
    label: 'List Command Blocks',
    category: 'terminal',
    description: 'List recent completed command blocks for a session. Returns metadata only (command, exitCode, durationMs, cwd, seq) plus a 1-line outputPreview. Use termlnk_terminal_read_block to fetch a full block.',
    isReadOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'The terminal session ID.' },
        limit: { type: 'number', description: 'Max blocks to return, newest last. Default 20.', default: 20 },
        sinceSeq: { type: 'number', description: 'Only return blocks with seq strictly greater than this value.' },
      },
      required: ['sessionId'],
    },
    handler: async (args) => {
      try {
        const sessionId = String(args.sessionId ?? '');
        const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 200);
        const sinceSeq = typeof args.sinceSeq === 'number' ? args.sinceSeq : null;

        if (!sessionId) {
          return jsonError('sessionId is required.');
        }

        if (!commandBlockService.isAttached(sessionId)) {
          return jsonError(`Session "${sessionId}" has no command block tracker attached. Run a command with termlnk_terminal_run first, or ensure shell integration is active.`);
        }

        let blocks = commandBlockService.getBlocks(sessionId);
        if (sinceSeq !== null) {
          blocks = blocks.filter((b) => (b.seq ?? 0) > sinceSeq);
        }
        const sliced = blocks.slice(-limit);
        const pending = commandBlockService.getPendingSnapshot(sessionId);

        return jsonOk({
          sessionId,
          totalFinished: blocks.length,
          blocks: sliced.map((b) => ({
            blockId: b.id,
            seq: b.seq,
            command: b.command,
            exitCode: b.exitCode,
            durationMs: b.duration,
            cwd: b.cwd,
            outputPreview: firstLine(b.output),
            outputTotalBytes: b.outputTotalBytes ?? b.output.length,
            outputTruncated: b.outputTruncated ?? false,
            shellIntegrated: b.shellIntegrated ?? true,
          })),
          running: pending
            ? {
              blockId: pending.blockId,
              command: pending.command,
              outputTotalBytes: pending.outputTotalBytes,
            }
            : null,
        });
      } catch (err) {
        logService.error('[TerminalTools]', 'list_blocks failed:', err);
        return jsonError(`Failed to list blocks: ${formatError(err)}`);
      }
    },
  };
}

function createReadBlockTool(
  commandBlockService: ICommandBlockService,
  logService: ILogService
): IAgentTool {
  return {
    name: 'termlnk_terminal_read_block',
    label: 'Read Command Block',
    category: 'terminal',
    description: 'Read the full output (or a line range) of a completed command block. Use when termlnk_terminal_run reports outputTruncated=true, or to revisit an earlier block. For running blocks, use termlnk_terminal_poll_block.',
    isReadOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'The terminal session ID.' },
        blockId: { type: 'string', description: 'Block UUID. Mutually exclusive with seq and last.' },
        seq: { type: 'number', description: 'Block seq (monotonic within session). Mutually exclusive with blockId and last.' },
        last: { type: 'number', description: 'Read the N-th most recent block (1 = most recent). Mutually exclusive with blockId and seq.' },
        lineStart: { type: 'number', description: 'Optional 1-based start line (inclusive). Default 1.' },
        lineEnd: { type: 'number', description: 'Optional 1-based end line (inclusive). Default = full.' },
      },
      required: ['sessionId'],
    },
    handler: async (args) => {
      try {
        const sessionId = String(args.sessionId ?? '');
        if (!sessionId) {
          return jsonError('sessionId is required.');
        }

        const blockIdArg = typeof args.blockId === 'string' ? args.blockId : null;
        const seqArg = typeof args.seq === 'number' ? args.seq : null;
        const lastArg = typeof args.last === 'number' ? args.last : null;

        let block: ITerminalCommand | null = null;
        if (blockIdArg) {
          block = commandBlockService.getBlockById(sessionId, blockIdArg);
        } else if (seqArg !== null) {
          const blocks = commandBlockService.getBlocks(sessionId);
          block = blocks.find((b) => b.seq === seqArg) ?? null;
        } else if (lastArg !== null) {
          const n = Math.max(1, Math.floor(lastArg));
          const blocks = commandBlockService.getBlocks(sessionId);
          block = blocks.length >= n ? blocks[blocks.length - n] : null;
        } else {
          block = commandBlockService.getLastBlock(sessionId);
        }

        if (!block) {
          return jsonError('No matching command block found for the given selector.');
        }

        const lineStart = typeof args.lineStart === 'number' ? Math.max(1, Math.floor(args.lineStart)) : 1;
        const lineEnd = typeof args.lineEnd === 'number' ? Math.max(lineStart, Math.floor(args.lineEnd)) : undefined;

        const allLines = block.output.split('\n');
        const totalLines = allLines.length;
        const slice = allLines.slice(lineStart - 1, lineEnd ?? totalLines);

        return jsonOk({
          sessionId,
          blockId: block.id,
          seq: block.seq,
          command: block.command,
          exitCode: block.exitCode,
          cwd: block.cwd,
          durationMs: block.duration,
          output: slice.join('\n'),
          lineStart,
          lineEnd: lineEnd ?? totalLines,
          totalLines,
          outputTotalBytes: block.outputTotalBytes ?? block.output.length,
          outputTruncated: block.outputTruncated ?? false,
          shellIntegrated: block.shellIntegrated ?? true,
        });
      } catch (err) {
        logService.error('[TerminalTools]', 'read_block failed:', err);
        return jsonError(`Failed to read block: ${formatError(err)}`);
      }
    },
  };
}

function createPollBlockTool(
  commandBlockService: ICommandBlockService,
  sshToolService: ISSHToolService,
  logService: ILogService
): IAgentTool {
  return {
    name: 'termlnk_terminal_poll_block',
    label: 'Poll Command Block',
    category: 'terminal',
    description: 'Poll a running command block. Returns the current ANSI-stripped output, a running flag, and exitCode (only when finished; null if the session was lost). Use after termlnk_terminal_run waitForExit=false. Waits up to maxWaitMs for new data.',
    isReadOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'The terminal session ID.' },
        blockId: { type: 'string', description: 'The blockId returned by termlnk_terminal_run.' },
        maxWaitMs: { type: 'number', description: 'Max ms to wait for the block to finish. Default 2000, max 30000.', default: 2000 },
        outputPreviewLines: { type: 'number', description: 'Max lines of output returned inline. Default 200.', default: 200 },
      },
      required: ['sessionId', 'blockId'],
    },
    handler: async (args) => {
      try {
        const sessionId = String(args.sessionId ?? '');
        const blockId = String(args.blockId ?? '');
        const maxWaitMs = Math.min(Math.max(Number(args.maxWaitMs) || 2000, 100), 30000);
        const outputPreviewLines = Math.min(Math.max(Number(args.outputPreviewLines) || 200, 1), 10000);

        if (!sessionId || !blockId) {
          return jsonError('Both sessionId and blockId are required.');
        }

        const formatPolledBlock = (block: ITerminalCommand): IAgentToolResult => (block.exitCode === null
          ? interruptedResult(sessionId, block.command, block, outputPreviewLines, sshToolService)
          : formatBlockResult(block, outputPreviewLines, true));

        const finishedBlock = commandBlockService.getBlockById(sessionId, blockId);
        if (finishedBlock) {
          return formatPolledBlock(finishedBlock);
        }

        if (!commandBlockService.getRunningSnapshot(sessionId, blockId)) {
          return jsonError(`Block "${blockId}" not found for session "${sessionId}". It may have been evicted or the sessionId is wrong.`);
        }

        try {
          const block = await firstValueFrom(
            commandBlockService.blockFinished$.pipe(
              filter((b) => b.sessionId === sessionId && b.id === blockId),
              take(1),
              timeout(maxWaitMs)
            )
          );
          return formatPolledBlock(block);
        } catch {
          const latest = commandBlockService.getRunningSnapshot(sessionId, blockId);
          if (!latest) {
            const finished = commandBlockService.getBlockById(sessionId, blockId);
            if (finished) {
              return formatPolledBlock(finished);
            }
            return jsonError(`Block "${blockId}" is no longer being tracked. It may have been aborted.`);
          }
          const truncated = truncateToLines(latest.output, outputPreviewLines);
          return jsonOk({
            status: 'running',
            sessionId,
            blockId: latest.blockId,
            command: latest.command,
            output: truncated.text,
            outputTotalBytes: latest.outputTotalBytes,
            outputTruncated: truncated.truncated,
            isRunning: true,
          });
        }
      } catch (err) {
        logService.error('[TerminalTools]', 'poll_block failed:', err);
        return jsonError(`Failed to poll block: ${formatError(err)}`);
      }
    },
  };
}

function resolveRunMode(mode: unknown, waitForExit: unknown): IRunModeResolution {
  if (mode === 'auto' || mode === 'foreground' || mode === 'background') {
    return { mode, explicitMode: true };
  }
  if (waitForExit === false) {
    return { mode: 'background', explicitMode: false };
  }
  return { mode: 'auto', explicitMode: false };
}

function isLikelyStreamingCommand(command: string): boolean {
  const normalized = command.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return false;
  }

  const lower = normalized.toLowerCase();
  const patterns = [
    /\b(?:pnpm|npm|yarn|bun)\s+(?:run\s+)?(?:dev|serve|watch)\b/,
    /\b(?:pnpm|npm|yarn|bun)\s+start\b/,
    /\bturbo\s+(?:dev|watch)\b/,
    /\b(?:vite|nodemon)\b/,
    /\bnext\s+dev\b/,
    /\bwebpack(?:\s+serve)?\b.*(?:--watch|\s-w\b)/,
    /\brollup\b.*(?:--watch|\s-w\b)/,
    /\btsc\b.*(?:--watch|\s-w\b)/,
    /\btsx\s+watch\b/,
    /\btail\b.*(?:^|[\s-])f\b/,
    /\bdocker\s+(?:compose\s+)?logs\b.*(?:^|[\s-])f\b/,
    /\bjournalctl\b.*(?:^|[\s-])f\b/,
    /\bwatch\s+/,
    /\b(?:top|htop|btop)\b/,
    /\byes\b/,
    /\bwhile\s+true\b/,
    /\bfor\s*;\s*;\b/,
  ];

  if (patterns.some((pattern) => pattern.test(lower))) {
    return true;
  }

  return isUnboundedPing(lower);
}

function isUnboundedPing(command: string): boolean {
  if (!/\bping\b/.test(command)) {
    return false;
  }
  return !/(?:^|\s)-(?:c|n)\s*\d+\b/.test(command);
}

function resolveDataStream(
  sessionId: string,
  sshToolService: ISSHToolService,
  ptySessionService?: IPTYSessionService
): Observable<NodeBuffer | Uint8Array | string> | null {
  const sshData$ = sshToolService.getSessionData$(sessionId);
  if (sshData$) {
    return sshData$ as Observable<NodeBuffer | Uint8Array | string>;
  }
  const ptySession = ptySessionService?.getSession(sessionId);
  return ptySession ? ptySession.data$ as unknown as Observable<NodeBuffer | Uint8Array | string> : null;
}

function createRunId(): string {
  return `tl-${randomBytes(6).toString('hex')}`;
}

/**
 * Wrap a command so it reports its own end: `<command>; printf '\033]633;R;<runId>;%d\007' $?`.
 * POSIX syntax, so it works in sh/dash/bash/zsh/ksh whether or not our hooks
 * are loaded. The marker is written as `\033` text, so the terminal echo of
 * this line can never be mistaken for the marker itself. A leading space keeps
 * the line out of history where HISTCONTROL=ignorespace (Debian/Ubuntu default).
 */
export function buildWrappedCommand(command: string, runId: string): string {
  const marker = `printf '\\033]633;R;${runId};%d\\007' $?`;
  const body = command.replace(/[\r\n]+$/, '');
  if (body.includes('\n')) {
    // A separate line keeps heredoc terminators and trailing comments intact.
    return ` ${body}\n${marker}`;
  }
  const line = stripTrailingComment(body).replace(/[\s;]+$/, '');
  if (!line) {
    return ` ${marker}`;
  }
  // `cmd &; next` is a syntax error; a background job is already terminated by `&`.
  const separator = /(?:^|[^&])&$/.test(line) ? ' ' : '; ';
  return ` ${line}${separator}${marker}`;
}

/** Drop an unquoted `# comment` so the appended marker is not commented out. */
function stripTrailingComment(line: string): string {
  let quote: '\'' | '"' | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote === '\'') {
      if (ch === '\'') {
        quote = null;
      }
      continue;
    }
    if (ch === '\\') {
      i++;
      continue;
    }
    if (quote === '"') {
      if (ch === '"') {
        quote = null;
      }
      continue;
    }
    if (ch === '\'' || ch === '"') {
      quote = ch;
    } else if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i);
    }
  }
  return line;
}

/**
 * Emits `started` then `finished` for one block. With a known id (wrapped run)
 * `started` is immediate; otherwise the next block the session starts is
 * ours. The finished subscription is opened synchronously inside `started`,
 * so a command that starts and ends within one data chunk is not missed.
 */
function trackBlock$(service: ICommandBlockService, sessionId: string, knownId: string | null): Observable<IRunEvent> {
  const blockId$ = knownId
    ? of(knownId)
    : service.blockStarted$.pipe(
      filter((e) => e.sessionId === sessionId),
      take(1),
      map((e) => e.blockId)
    );
  const block$ = blockId$.pipe(
    switchMap((blockId) => concat(
      of<IRunEvent>({ type: 'started', blockId }),
      service.blockFinished$.pipe(
        filter((b) => b.sessionId === sessionId && b.id === blockId),
        take(1),
        map((block): IRunEvent => ({ type: 'finished', block }))
      )
    ))
  );
  return merge(block$, service.sessionInterrupted$.pipe(
    filter((id) => id === sessionId),
    map((): IRunEvent => ({ type: 'interrupted' }))
  ));
}

function waitFor<T>(source$: Observable<T>, predicate: (value: T) => boolean, ms: number, signal?: AbortSignal): Promise<IWaitOutcome<T>> {
  return firstValueFrom(merge(
    source$.pipe(filter(predicate), map((value): IWaitOutcome<T> => ({ kind: 'value', value }))),
    timer(ms).pipe(map((): IWaitOutcome<T> => ({ kind: 'timeout' }))),
    (signal ? fromEvent(signal, 'abort') : NEVER).pipe(map((): IWaitOutcome<T> => ({ kind: 'aborted' })))
  ));
}

function cancelledResult(sessionId: string, command: string, blockId: string | null): IAgentToolResult {
  return jsonOk({
    status: 'cancelled',
    sessionId,
    command,
    blockId,
    hint: 'Stopped waiting. The command may still be running in the terminal.',
  });
}

/** The shell went away before the command reported its exit code, so nobody knows how it ended. */
function interruptedResult(
  sessionId: string,
  command: string,
  block: ITerminalCommand | null,
  maxPreviewLines: number,
  sshToolService: ISSHToolService
): IAgentToolResult {
  const sshStatus = sshToolService.getSessionStatus(sessionId);
  const isDisconnected = sshStatus !== null && sshStatus !== 'closed';
  const output = truncateToLines(block?.output ?? '', maxPreviewLines);
  return jsonOk({
    status: isDisconnected ? 'disconnected' : 'session_closed',
    sessionId,
    blockId: block?.id ?? null,
    command,
    exitCode: null,
    cwd: block?.cwd,
    output: output.text,
    outputTruncated: output.truncated || (block?.outputTruncated ?? false),
    hint: isDisconnected
      ? `The SSH connection dropped while the command was running, so its outcome is unknown. Call termlnk_terminal_reconnect to get the session back. ${NEW_SHELL_HINT}`
      : 'The session ended (the shell exited or the tab was closed) before the command reported an exit code. The sessionId is no longer valid.',
  });
}

async function writeCommandToSession(
  sessionId: string,
  text: string,
  sshToolService: ISSHToolService,
  ptySessionService?: IPTYSessionService
): Promise<{ ok: true; type: 'ssh' | 'local' } | { ok: false; error: string }> {
  const sshStatus = sshToolService.getSessionStatus(sessionId);
  if (sshStatus !== null) {
    if (sshStatus !== 'ready') {
      return { ok: false, error: `Session "${sessionId}" is not connected (status: ${sshStatus}). Nothing was sent. Call termlnk_terminal_reconnect first.` };
    }
    await sshToolService.writeToSession(sessionId, text);
    return { ok: true, type: 'ssh' };
  }
  if (ptySessionService) {
    const ptySession = ptySessionService.getSession(sessionId);
    if (ptySession) {
      if (ptySession.status !== PTYSessionStatus.READY) {
        return { ok: false, error: `Session "${sessionId}" is not ready (status: ${ptySession.status}).` };
      }
      await ptySessionService.write(sessionId, text);
      return { ok: true, type: 'local' };
    }
  }
  return { ok: false, error: `Session "${sessionId}" not found.` };
}

function formatBlockResult(block: ITerminalCommand, maxPreviewLines: number, fromPoll: boolean): IAgentToolResult {
  const truncated = truncateToLines(block.output, maxPreviewLines);
  const wasTruncated = (block.outputTruncated ?? false) || truncated.truncated;
  const hintSuffix = 'Use termlnk_terminal_read_block with a lineRange to fetch more, or re-run with grep/head/tail piped.';
  return jsonOk({
    status: 'completed',
    sessionId: block.sessionId,
    blockId: block.id,
    seq: block.seq,
    command: block.command,
    exitCode: block.exitCode,
    cwd: block.cwd,
    durationMs: block.duration,
    output: truncated.text,
    outputTotalBytes: block.outputTotalBytes ?? block.output.length,
    outputTruncated: wasTruncated,
    shellIntegrated: block.shellIntegrated ?? true,
    isRunning: fromPoll ? false : undefined,
    ...(wasTruncated ? { truncationHint: hintSuffix } : {}),
  });
}

function truncateToLines(text: string, maxLines: number): { text: string; truncated: boolean } {
  const lines = text.split('\n');
  if (lines.length <= maxLines) {
    return { text, truncated: false };
  }
  return { text: `${lines.slice(0, maxLines).join('\n')}\n… [truncated ${lines.length - maxLines} more lines]`, truncated: true };
}

function firstLine(text: string): string {
  const idx = text.indexOf('\n');
  const line = idx === -1 ? text : text.slice(0, idx);
  return line.length > 200 ? `${line.slice(0, 200)}…` : line;
}

function jsonOk(data: Record<string, unknown>): IAgentToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

function jsonError(message: string): IAgentToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify({ error: message }, null, 2) }],
    isError: true,
  };
}

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
