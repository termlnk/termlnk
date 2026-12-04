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

import type {
  IACPPermissionOption,
  IACPPromptBlock,
  IACPProviderDescriptor,
  IACPSessionInfo,
  IACPStreamEvent,
  IACPTurnCompleteEvent,
} from '@termlnk/acp';
import type { IChatMessage } from '@termlnk/agent';
import type { ILogService } from '@termlnk/core';
import type { Buffer } from 'node:buffer';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import type { Observable } from 'rxjs';
import { spawn } from 'node:child_process';
import process from 'node:process';
import { AGENT_TERMINATE_GRACE_MS, DEFAULT_HANDSHAKE_TIMEOUT_MS } from '@termlnk/acp';
import { Disposable, generateRandomId } from '@termlnk/core';
import { Subject } from 'rxjs';
import { treeKill } from '../../common/kill-tree';
import { toSpawnArgs } from '../../common/spawn-args';
import { reduceStreamEvents } from './translate/message-stream';

export interface IAgentConnectionParams {
  sessionId: string;
  descriptor: IACPProviderDescriptor;
  /** Full argv to spawn, resolved from the provider's installed availability. */
  command: readonly [string, ...string[]];
  cwd: string;
  env: Record<string, string>;
  /** The agent's own session id to resume. */
  nativeSessionId?: string;
  autoAccept?: boolean;
  hostId?: string;
  /** Deadline for the agent to start and open (or resume) its session. */
  handshakeTimeoutMs?: number;
}

export type TurnStopReason = IACPTurnCompleteEvent['stopReason'];

export interface ITurnOutcome {
  stopReason: TurnStopReason;
  /** The turn ended on an agent-side failure; the session itself stays usable. */
  error?: string;
}

/** A permission prompt as a protocol raises it, before Termlnk assigns the request id. */
export interface IPermissionPrompt {
  toolCallId: string;
  toolName: string;
  title?: string;
  options: IACPPermissionOption[];
  input?: unknown;
}

/** Stderr lines retained to explain a failed start. */
const STDERR_TAIL_LINES = 8;

/**
 * One agent process serving one Termlnk tab. Owns what every protocol shares:
 * session info, the event stream, turns, permission prompts, the handshake
 * deadline, the process lifetime and history replay. Adapters only map their
 * wire format onto IACPStreamEvent.
 */
export abstract class AgentConnection extends Disposable {
  private readonly _events$ = new Subject<IACPStreamEvent>();
  readonly events$: Observable<IACPStreamEvent> = this._events$.asObservable();

  private _info: IACPSessionInfo;
  private _starting: Promise<void> | null = null;
  private _promptInFlight = false;
  private _replayBuffer: IACPStreamEvent[] | null = null;
  private _permissionSeq = 0;
  private readonly _pendingPermissions = new Map<string, (optionId: string | null) => void>();
  private _child: ChildProcessWithoutNullStreams | null = null;
  private _stderrTail: string[] = [];
  /** Set while the handshake runs, so a process that dies before answering fails the start at once. */
  private _abortHandshake: ((reason: Error) => void) | null = null;

  constructor(
    protected readonly _params: IAgentConnectionParams,
    protected readonly _logService: ILogService
  ) {
    super();
    const now = Date.now();
    this._info = {
      id: _params.sessionId,
      providerId: _params.descriptor.id,
      providerTitle: _params.descriptor.title,
      cwd: _params.cwd,
      status: 'idle',
      nativeSessionId: _params.nativeSessionId,
      hostId: _params.hostId,
      createdAt: now,
      updatedAt: now,
    };
  }

  get info(): IACPSessionInfo {
    return this._info;
  }

  get sessionId(): string {
    return this._params.sessionId;
  }

  async start(): Promise<void> {
    if (this._starting) {
      return this._starting;
    }
    this._starting = this._doStart();
    try {
      await this._starting;
    } finally {
      this._starting = null;
    }
  }

  async prompt(blocks: IACPPromptBlock[]): Promise<void> {
    if (this._info.status !== 'ready') {
      throw new Error(this._promptInFlight ? 'A prompt is already in progress' : `Agent session is ${this._info.status}`);
    }
    this._emit({ type: 'message_upsert', message: buildUserMessage(blocks) });
    this._promptInFlight = true;
    this._setStatus('streaming');
    try {
      const outcome = await this._runTurn(blocks);
      this._emit({ type: 'turn_complete', stopReason: outcome.stopReason });
      if (outcome.error) {
        this._emit({ type: 'error', message: outcome.error });
      }
      if (this._isStreaming()) {
        this._setStatus('ready');
      }
    } catch (err) {
      // A dead process already reported itself through _onProcessExit.
      if (this._isStreaming()) {
        this._fail(err instanceof Error ? err.message : String(err));
      }
      throw err;
    } finally {
      this._promptInFlight = false;
      this._cancelPermissions();
    }
  }

  async cancel(): Promise<void> {
    if (!this._promptInFlight) {
      return;
    }
    try {
      await this._cancelTurn();
    } catch (err) {
      this._logService.warn(`[AgentConnection:${this._params.descriptor.id}] cancel failed`, err);
    }
    this._cancelPermissions();
  }

  async respondPermission(requestId: string, optionId: string): Promise<void> {
    const resolve = this._pendingPermissions.get(requestId);
    if (!resolve) {
      throw new Error(`Unknown permission request: ${requestId}`);
    }
    this._pendingPermissions.delete(requestId);
    resolve(optionId);
    this._emit({ type: 'permission_resolved', requestId, optionId });
  }

  async setMode(modeId: string): Promise<void> {
    await this._applyMode(modeId);
    this._emit({ type: 'mode_update', currentModeId: modeId });
  }

  async setModel(modelId: string): Promise<void> {
    await this._applyModel(modelId);
    this._emit({ type: 'models_update', currentModelId: modelId });
  }

  override dispose(): void {
    super.dispose();
    this._cancelPermissions();
    // Status first: the exit handler keys off 'closed' to stay quiet.
    this._setStatus('closed');
    this._closeTransport();
    void this._killProcess();
    this._events$.complete();
  }

  /** Starts the agent and opens or resumes its session; info is patched along the way. */
  protected abstract _open(): Promise<void>;
  /** Sends one user turn and resolves when the agent finishes it. */
  protected abstract _runTurn(blocks: IACPPromptBlock[]): Promise<ITurnOutcome>;
  protected abstract _cancelTurn(): Promise<void>;
  protected abstract _applyMode(modeId: string): Promise<void>;
  protected abstract _applyModel(modelId: string): Promise<void>;
  /** Releases protocol resources; the process itself is killed by the base. */
  protected abstract _closeTransport(): void;

  /**
   * Spawns the agent in its own process group so terminating it also reaps the
   * helpers it forks (node wrappers, MCP servers). Exit and spawn errors are
   * routed through the handshake or reported as a session failure.
   */
  protected _spawnAgent(
    command: readonly [string, ...string[]],
    options: { cwd: string; env: Record<string, string | undefined> }
  ): ChildProcessWithoutNullStreams {
    const { file, args, shell } = toSpawnArgs(command);
    const child = spawn(file, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      shell,
      detached: process.platform !== 'win32',
    });
    this._child = child;

    child.stderr.on('data', (buf: Buffer) => {
      const text = buf.toString('utf8').trim();
      if (text) {
        this._logService.debug(`[Agent:${this._params.descriptor.id}] ${text}`);
        // A CLI that cannot start explains itself on stderr and nowhere else.
        this._stderrTail = [...this._stderrTail, text].slice(-STDERR_TAIL_LINES);
      }
    });
    child.on('error', (err) => {
      this._onProcessExit(err.message || String(err));
    });
    child.on('exit', (code, signal) => {
      this._onProcessExit(`Agent process exited (code=${code}, signal=${signal})`);
    });
    return child;
  }

  /** Replays a stored conversation as a single message list instead of a live stream. */
  protected async _replayHistory(load: () => Promise<void>): Promise<void> {
    this._replayBuffer = [];
    this._emit({ type: 'history_replay_start' });
    try {
      await load();
    } finally {
      const messages = reduceStreamEvents([], this._replayBuffer);
      this._replayBuffer = null;
      this._emit({ type: 'history_replay_end', messages });
    }
  }

  /** Asks the user; resolves with the chosen option id, or null when the turn ended first. */
  protected _requestPermission(prompt: IPermissionPrompt): Promise<string | null> {
    if (this._params.autoAccept) {
      const allow = prompt.options.find((o) => o.kind === 'allow_once' || o.kind === 'allow_always');
      if (allow) {
        return Promise.resolve(allow.optionId);
      }
    }
    const requestId = `perm_${++this._permissionSeq}_${Date.now().toString(36)}`;
    return new Promise((resolve) => {
      this._pendingPermissions.set(requestId, resolve);
      this._emit({
        type: 'permission_requested',
        request: { ...prompt, requestId, sessionId: this._params.sessionId, createdAt: Date.now() },
      });
    });
  }

  protected _emit(event: IACPStreamEvent): void {
    this._applyMetaEvent(event);
    if (this._replayBuffer && event.type !== 'history_replay_start' && event.type !== 'history_replay_end') {
      this._replayBuffer.push(event);
      return;
    }
    this._events$.next(event);
  }

  protected _patchInfo(patch: Partial<IACPSessionInfo>): void {
    this._info = { ...this._info, ...patch, updatedAt: Date.now() };
  }

  /** Appends the agent's stderr tail, which is usually the only real diagnosis. */
  protected _describeFailure(message: string): string {
    const tail = this._stderrTail.join('\n').trim();
    const base = `${message} (command: ${this._params.command.join(' ')})`;
    return tail ? `${base}\n${tail}` : base;
  }

  /** The transport broke after the handshake: the session cannot continue. */
  protected _fail(message: string): void {
    this._emit({ type: 'error', message });
    this._setStatus('error', message);
    this._cancelPermissions();
  }

  private async _doStart(): Promise<void> {
    this._setStatus('connecting');
    const aborted = new Promise<never>((_, reject) => {
      this._abortHandshake = reject;
    });
    const timeoutMs = this._params.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS;
    const timer = setTimeout(() => {
      this._abortHandshake?.(new Error(this._describeFailure(`Handshake timed out after ${timeoutMs}ms`)));
    }, timeoutMs);
    const opening = this._open();
    // Losing the race leaves _open pending; its eventual rejection is not news.
    opening.catch(() => undefined);
    try {
      await Promise.race([opening, aborted]);
      this._setStatus('ready');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this._emit({ type: 'error', message });
      this._setStatus('error', message);
      this._closeTransport();
      await this._killProcess();
      throw err;
    } finally {
      clearTimeout(timer);
      this._abortHandshake = null;
    }
  }

  /** Re-read on purpose: the status changes while a turn is awaited. */
  private _isStreaming(): boolean {
    return this._info.status === 'streaming';
  }

  private _onProcessExit(message: string): void {
    if (this._abortHandshake) {
      this._abortHandshake(new Error(this._describeFailure(message)));
      return;
    }
    if (this._info.status === 'closed' || this._info.status === 'error') {
      return;
    }
    this._fail(message);
  }

  private _applyMetaEvent(event: IACPStreamEvent): void {
    switch (event.type) {
      case 'mode_update':
        this._patchInfo({
          currentModeId: event.currentModeId ?? this._info.currentModeId,
          availableModes: event.availableModes ?? this._info.availableModes,
        });
        break;
      case 'commands_update':
        this._patchInfo({ availableCommands: event.commands });
        break;
      case 'models_update':
        this._patchInfo({
          currentModelId: event.currentModelId ?? this._info.currentModelId,
          availableModels: event.availableModels ?? this._info.availableModels,
        });
        break;
      case 'title_update':
        this._patchInfo({ title: event.title });
        break;
      default:
        break;
    }
  }

  private _setStatus(status: IACPSessionInfo['status'], errorMessage?: string): void {
    this._patchInfo({ status, errorMessage });
    this._emit({ type: 'session_status', status, errorMessage });
  }

  private _cancelPermissions(): void {
    for (const [requestId, resolve] of this._pendingPermissions) {
      resolve(null);
      this._emit({ type: 'permission_resolved', requestId, cancelled: true });
    }
    this._pendingPermissions.clear();
  }

  private async _killProcess(): Promise<void> {
    const child = this._child;
    this._child = null;
    if (!child || child.killed) {
      return;
    }
    await treeKill(child.pid, AGENT_TERMINATE_GRACE_MS);
  }
}

function buildUserMessage(blocks: IACPPromptBlock[]): IChatMessage {
  const text = blocks
    .filter((b): b is Extract<IACPPromptBlock, { type: 'text' }> => b.type === 'text')
    .map((b) => b.text)
    .join('');
  return {
    id: `acp_${generateRandomId()}`,
    role: 'user',
    parts: text ? [{ type: 'text', text }] : [],
    createdAt: Date.now(),
  };
}
