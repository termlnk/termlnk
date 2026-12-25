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

import type { IDisposable, Nullable } from '@termlnk/core';
import type { HostKeyVerifyAction, ISSHConnectionLoss, ISSHReconnectAttempt, SSHConnectionLossCause, SSHSessionEvent } from '@termlnk/rpc';
import type { IHost } from '@termlnk/terminal';
import type { Observable } from 'rxjs';
import type { ChangePasswordCallback, KeyboardInteractiveCallback } from 'ssh2';
import type { ITerminalMiddlewareStack } from '../middleware/terminal-middleware-stack';
import type { ISSHChannel, ISSHChannelExitEvent } from '../ssh/ssh-channel';
import type { IHostChainHandle } from '../ssh/ssh-host-chain.service';
import type { ISSHSocket } from '../ssh/ssh-socket';
import type { IHostKeyPromptInfo } from '../ssh/ssh-socket.service';
import * as process from 'node:process';
import { Disposable, DisposableCollection, ILogService, takeAfter, toDisposable } from '@termlnk/core';
import { SSHSessionStatus, SSHSocketStatus } from '@termlnk/rpc';
import { getSavedPassword } from '@termlnk/terminal';
import { BehaviorSubject, merge, of, ReplaySubject, skip, Subject } from 'rxjs';
import { createTerminalMiddlewareStack } from '../middleware/terminal-middleware-stack';
import { ISSHSocketService } from '../ssh/ssh-socket.service';
import { bridgeX11Channel, connectToXServer, parseDisplay } from './x11-forward';

/** ssh2 tags errors of the link itself; a disconnect message sent by the server carries no level. */
const NETWORK_ERROR_LEVELS = new Set(['client-socket', 'client-timeout']);

export class SSHSession extends Disposable implements IDisposable {
  private readonly _status$ = new BehaviorSubject<SSHSessionStatus>(SSHSessionStatus.IDLE);
  readonly status$ = this._status$.asObservable();
  get status(): SSHSessionStatus {
    return this._status$.getValue();
  }

  private readonly _event$ = new ReplaySubject<SSHSessionEvent>(50);
  readonly event$ = this._event$.asObservable();

  private readonly _connected$ = new BehaviorSubject<boolean>(false);
  readonly connected$ = this._connected$.asObservable();
  get isConnected(): boolean {
    return this._connected$.getValue();
  }

  private readonly _data$ = new Subject<Uint8Array>();
  readonly data$ = this._data$.asObservable();

  /** Why the current connection failed; empty while it has not. */
  private readonly _error$ = new BehaviorSubject<string>('');
  readonly error$ = this._error$.asObservable();

  private readonly _connectionLoss$ = new BehaviorSubject<ISSHConnectionLoss | null>(null);
  readonly connectionLoss$ = this._connectionLoss$.asObservable();
  get connectionLoss(): ISSHConnectionLoss | null {
    return this._connectionLoss$.getValue();
  }

  private readonly _resize$ = new Subject<{ cols: number; rows: number }>();
  readonly resize$ = this._resize$.asObservable();

  get host(): IHost {
    return this._host;
  }

  private _channel: Nullable<ISSHChannel>;
  private _savedPassword: string | undefined;
  private _shellExit: ISSHChannelExitEvent | null = null;
  private _isOutputPaused = false;
  // Set once the session has ended for good: blocks _ensureChannel from opening
  // an orphan shell if the socket becomes ready afterwards.
  private _closed = false;
  // One socket reference per binding: multiple cleanup paths (channel close,
  // explicit close, chain failure, retry) must not double-decrement refcount.
  private _socketRefReleased = false;
  private readonly _middlewareStack = createTerminalMiddlewareStack();
  private _channelDisposables = new DisposableCollection();
  private _socketDisposables = new DisposableCollection();
  private _x11Disposables = new DisposableCollection();
  private _chainDisposables = new DisposableCollection();
  private _pendingKeyboardInteractiveFinish: Nullable<KeyboardInteractiveCallback> = null;
  private _pendingChangePasswordDone: Nullable<ChangePasswordCallback> = null;
  private _pendingHostKeyRespond: Nullable<(action: HostKeyVerifyAction) => void> = null;
  private _hostChain: Nullable<IHostChainHandle> = null;

  constructor(
    private readonly _sessionId: string,
    private _socket: ISSHSocket,
    private readonly _host: IHost,
    private _cols: number = 80,
    private _rows: number = 24,
    private _password: Nullable<string>,
    /** When non-null, runs in an `exec` channel with a PTY instead of a plain shell (shell-integration bootstrap). */
    private readonly _bootstrapCommand: Nullable<string>,
    // Caller-supplied override for the post-shell run-script.
    //   undefined → inherit host.settings.runScript
    //   null      → explicit suppress (snippet configured but unresolvable)
    //   string    → use verbatim ('' is a legitimate empty-body snippet, still a no-op)
    private readonly _runScriptOverride: string | null | undefined,
    @ISSHSocketService private readonly _sshSocketService: ISSHSocketService,
    @ILogService private readonly _logService: ILogService
  ) {
    super();

    this._savedPassword = getSavedPassword(this._host);
    this._ensureSocketStatusEvent();
    this._ensureInteractiveEvents();
    this._init();
    this.log('Session initialized.');
  }

  /**
   * Takes ownership of the chain. Must be called before `socket.connect` so hop
   * events flow from `chain.hopEvent$` into `session.event$`.
   */
  attachHostChain(chain: IHostChainHandle): void {
    this._hostChain = chain;
    this._chainDisposables = new DisposableCollection();
    this._chainDisposables.add(toDisposable(chain.hopEvent$.subscribe((hopEvent) => {
      this._event$.next(hopEvent.event);
    })));
    this._chainDisposables.add(toDisposable(chain.progress$.subscribe(({ hopId, hopLabel, hopIndex, hopCount, status, message }) => {
      this._event$.next({ type: 'hop_progress', hopId, hopLabel, hopIndex, hopCount, status, message });
    })));
    this._status$.next(SSHSessionStatus.CONNECTING);
  }

  markConnectFailed(err: Error): void {
    const message = formatSocketError(err as Error & { code?: string; level?: string });
    this._error$.next(message);
    this._status$.next(SSHSessionStatus.ERROR);
    this.log(`Connect failed: ${message}`);
    this.releaseSocketRef();
  }

  private _init() {
    if (this._socket.status === SSHSocketStatus.READY) {
      void this._ensureChannel();
    }
    this._socketDisposables.add(toDisposable(this._socket.ready$.subscribe(() => {
      // _ensureChannel never rejects: shell()/exec() failures are handled
      // inside and surfaced through _error$/status$.
      void this._ensureChannel();
    })));
    this._ensureSocketDiagnostics();
  }

  get sessionId(): string {
    return this._sessionId;
  }

  get hostId(): string {
    return this._host.id;
  }

  get label(): string {
    return this._host.label;
  }

  get socketId(): string {
    return this._socket.id;
  }

  /** Identifies the current connection attempt; it changes whenever the socket is unbound. */
  get binding(): object {
    return this._socketDisposables;
  }

  /** The password to reconnect with: the one last used, unless it was rejected or the saved one changed since. */
  resolvePassword(saved: string | undefined): string | undefined {
    return (saved === this._savedPassword ? this._password : saved) ?? saved;
  }

  setReconnectAttempt(reconnect: ISSHReconnectAttempt | null): void {
    const loss = this.connectionLoss;
    if (loss) {
      this._connectionLoss$.next({ ...loss, reconnect });
    }
  }

  get cols(): number {
    return this._cols;
  }

  get rows(): number {
    return this._rows;
  }

  get middlewareStack(): ITerminalMiddlewareStack {
    return this._middlewareStack;
  }

  rawWrite(data: Uint8Array): void {
    this._channel?.write(data);
  }

  pushData(data: Uint8Array): void {
    this._data$.next(data);
  }

  pauseOutput(): void {
    this._isOutputPaused = true;
    this._channel?.pause();
  }

  resumeOutput(): void {
    this._isOutputPaused = false;
    this._channel?.resume();
  }

  async write(data: string | Uint8Array): Promise<void> {
    if (!this._channel) {
      return;
    }
    const buf = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    const processed = this._middlewareStack.processFromTerminal(buf);
    if (processed !== null) {
      this._channel.write(processed);
    }
  }

  async resize(rows: number, cols: number): Promise<void> {
    this._cols = cols;
    this._rows = rows;
    this._resize$.next({ cols, rows });

    if (!this._channel) {
      return;
    }

    this._channel.setWindow(rows, cols, 0, 0);
  }

  async close(): Promise<void> {
    if (this._closed) {
      return;
    }
    this._closed = true;

    if (this._channel) {
      // Channel close$ handler completes the cleanup (CLOSED + socket release)
      this._channel.close();
      return;
    }

    this._handleDisconnected();
  }

  /** Must run before the status changes: only an established shell can be lost. */
  private _markLost(cause: SSHConnectionLossCause): void {
    if (this.status === SSHSessionStatus.READY && !this._closed) {
      this._connectionLoss$.next({ cause, reconnect: null });
    }
  }

  private get _hasFailed(): boolean {
    return this.status === SSHSessionStatus.ERROR || this.status === SSHSessionStatus.AUTH_FAILED;
  }

  /**
   * A failed session keeps its ERROR/AUTH_FAILED status so it can be retried;
   * CLOSED is terminal and only follows the shell exiting or an explicit close().
   */
  private _handleDisconnected(): void {
    this._channel = null;
    this._x11Disposables.dispose();
    this._connected$.next(false);
    this.releaseSocketRef();

    if (this._hasFailed && !this._closed) {
      return;
    }
    this._closed = true;
    this._status$.next(SSHSessionStatus.CLOSED);
  }

  /**
   * Release this session's socket reference exactly once per socket binding.
   * rebindSocket re-arms it for the newly acquired socket.
   */
  releaseSocketRef(): void {
    if (this._socketRefReleased) {
      return;
    }
    this._socketRefReleased = true;
    this._sshSocketService.releaseSocket(this._socket);
  }

  log(message: string): void {
    this._event$.next({ type: 'log', message });
    this._logService.log(`[SSHSession] ${this._sessionId}`, message);
  }

  respondKeyboardInteractive(responses: string[], viaHopId?: string): void {
    if (viaHopId) {
      this._hostChain?.respondKeyboardInteractive(viaHopId, responses);
      return;
    }
    this._pendingKeyboardInteractiveFinish?.(responses);
    this._pendingKeyboardInteractiveFinish = null;
  }

  respondChangePassword(newPassword: string, viaHopId?: string): void {
    if (viaHopId) {
      this._hostChain?.respondChangePassword(viaHopId, newPassword);
      return;
    }
    this._pendingChangePasswordDone?.(newPassword);
    this._pendingChangePasswordDone = null;
  }

  /** `saved` is what the host has stored right now; a later change to it takes precedence over `password`. */
  setPassword(password: string | undefined, saved: string | undefined): void {
    this._password = password ?? null;
    this._savedPassword = saved;
  }

  /** Drops the current connection without ending the session. Idempotent. */
  unbindSocket(): object {
    this._markLost('manual');
    this._socketDisposables.dispose();
    this._socketDisposables = new DisposableCollection();
    this._x11Disposables.dispose();
    this._x11Disposables = new DisposableCollection();
    // Detach before closing: the old channel's close$ must not reach the next binding.
    this._channelDisposables.dispose();
    this._channelDisposables = new DisposableCollection();
    this._channel?.close();
    this._channel = null;
    this._chainDisposables.dispose();
    this._hostChain?.dispose();
    this._hostChain = null;
    this._connected$.next(false);
    this.releaseSocketRef();
    this._error$.next('');
    this._status$.next(SSHSessionStatus.CONNECTING);
    return this.binding;
  }

  abortConnect(): void {
    this.unbindSocket();
    this._status$.next(SSHSessionStatus.ERROR);
  }

  rebindSocket(socket: ISSHSocket): void {
    this.unbindSocket();
    this._socket = socket;
    this._socketRefReleased = false;
    this._ensureSocketStatusEvent();
    this._ensureInteractiveEvents();
    this._init();
  }

  private _fail(cause: SSHConnectionLossCause, message: string): void {
    this._markLost(cause);
    this._error$.next(message);
    this._status$.next(SSHSessionStatus.ERROR);
  }

  private async _ensureChannel() {
    if (this._closed || this._channel) {
      return;
    }

    const binding = this._socketDisposables;
    const socket = this._socket;
    const x11Enabled = this._host?.settings?.x11Forward;
    const requestedRows = this._rows;
    const requestedCols = this._cols;
    const ptyOptions = {
      rows: requestedRows,
      cols: requestedCols,
      term: this._host?.settings?.termType || 'xterm-256color',
    };

    if (x11Enabled) {
      this._setupX11Forwarding();
    }

    // shell()/exec() can reject (e.g. remote MaxSessions) — surface as ERROR
    // instead of leaving the session stuck in OPENING_SHELL forever.
    let channel: ISSHChannel;
    try {
      if (this._bootstrapCommand) {
        channel = await socket.exec(
          this._bootstrapCommand,
          x11Enabled ? { pty: ptyOptions, x11: true } : { pty: ptyOptions }
        );
      } else {
        channel = x11Enabled
          ? await socket.shell(ptyOptions, { x11: true })
          : await socket.shell(ptyOptions);
      }
    } catch (err) {
      if (this._socketDisposables !== binding) {
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      this._error$.next(message);
      this._status$.next(SSHSessionStatus.ERROR);
      this.log(`Failed to open channel: ${message}`);
      return;
    }

    if (this._closed || this._socketDisposables !== binding) {
      // close() or a retry raced the async channel open — do not adopt an orphan shell
      channel.close();
      return;
    }
    this._channel = channel;
    this._shellExit = null;

    // resize() may update dimensions during await shell() — apply pending changes
    if (this._rows !== requestedRows || this._cols !== requestedCols) {
      this._channel.setWindow(this._rows, this._cols, 0, 0);
    }

    this._channelDisposables.add(toDisposable(this._channel.data$.subscribe((data) => {
      const processed = this._middlewareStack.processFromSession(data);
      if (processed !== null) {
        this._data$.next(processed);
      }
    })));
    if (this._isOutputPaused) {
      this._channel.pause();
    }
    this._channelDisposables.add(toDisposable(this._channel.error$.subscribe((err) => {
      this._error$.next(new TextDecoder().decode(err));
      this._status$.next(SSHSessionStatus.ERROR);
    })));

    this._channelDisposables.add(toDisposable(this._channel.exit$.subscribe((event) => {
      this._shellExit = event;
    })));

    this._channelDisposables.add(toDisposable(this._channel.close$.subscribe(() => {
      // A signal means the remote side killed the shell, e.g. while shutting down.
      if (this._shellExit?.signal && !this._closed && !this._hasFailed) {
        this._fail('server', `Shell terminated by ${this._shellExit.signal}`);
      }
      this._handleDisconnected();
    })));

    this._connected$.next(true);
    this._status$.next(SSHSessionStatus.READY);
    this._connectionLoss$.next(null);

    this._executeRunScript();
  }

  private _setupX11Forwarding(): void {
    this._x11Disposables.add(toDisposable(this._socket.x11$.subscribe(({ accept, reject }) => {
      const target = parseDisplay(process.env.DISPLAY);
      if (!target) {
        this._logService.warn('[SSHSession] X11 forwarding: cannot parse DISPLAY, rejecting channel');
        reject();
        return;
      }

      const xServerSocket = connectToXServer(target);

      xServerSocket.on('connect', () => {
        const x11Channel = accept();
        const cleanup = bridgeX11Channel(x11Channel, xServerSocket, (err) => {
          this._logService.warn('[SSHSession] X11 bridge error', err);
        });
        this._x11Disposables.add(toDisposable(cleanup));
      });

      xServerSocket.on('error', (err) => {
        this._logService.warn('[SSHSession] X11 forwarding: failed to connect to X server', err);
        reject();
      });
    })));
  }

  private _executeRunScript(): void {
    const runScript = this._runScriptOverride === undefined
      ? this._host?.settings?.runScript
      : this._runScriptOverride;
    if (!runScript || !this._channel) {
      return;
    }

    const lines = runScript.split('\n').filter((line) => line.trim().length > 0);
    if (lines.length === 0) {
      return;
    }

    // Delay to let the remote shell initialize before sending commands
    setTimeout(() => {
      for (const line of lines) {
        this._channel?.write(`${line}\r`);
      }
    }, 500);
  }

  private _ensureSocketStatusEvent() {
    const socketStatus$ = this._socket.status$.pipe(skip(1));
    const status$ = merge(
      getStatusAndBefore(this._socket.status),
      socketStatus$
    ).pipe(takeAfter((e) => e === SSHSocketStatus.CLOSED));

    this._socketDisposables.add(toDisposable(status$.subscribe((status) => {
      if (status === SSHSocketStatus.CLOSED) {
        // ssh2 reports no error for an orderly TCP close; unless the shell exited first, it is still a failure.
        const hasShellExited = !!this._channel && !!this._shellExit && !this._shellExit.signal;
        if (!hasShellExited && !this._closed && !this._hasFailed) {
          this._fail('server', 'Connection closed by remote host');
        }
        this._handleDisconnected();
        return;
      }
      this._status$.next(mapSocketStatusToSessionStatus(status));
    })));

    this._socketDisposables.add(toDisposable(this._socket.error$.subscribe(({ err }) => {
      if (!err) {
        return;
      }
      const message = formatSocketError(err);
      const isAuthError = (err as any).level === 'client-authentication';
      if (isAuthError) {
        this._password = null;
        this._status$.next(SSHSessionStatus.AUTH_FAILED);
        this._error$.next(message);
        this._event$.next({ type: 'auth_failed', message });
      } else {
        this._fail(NETWORK_ERROR_LEVELS.has((err as { level?: string }).level ?? '') ? 'network' : 'server', message);
      }
      this._logService.error('[SSHSession] Socket error', err);
    })));
  }

  private _ensureSocketDiagnostics() {
    this._socketDisposables.add(toDisposable(this._socket.connect$.subscribe(() => {
      this.log('TCP connected.');
    })));

    this._socketDisposables.add(toDisposable(this._socket.greeting$.subscribe((greeting) => {
      this.log(`Greeting: ${greeting}`);
    })));

    this._socketDisposables.add(toDisposable(this._socket.handshake$.subscribe(({ negotiated }) => {
      const hostKey = negotiated?.serverHostKey ? `, hostKey=${negotiated.serverHostKey}` : '';
      this.log(`Handshake completed${hostKey}.`);
    })));

    this._socketDisposables.add(toDisposable(this._socket.ready$.subscribe(() => {
      this.log('Authentication successful. Opening shell...');
    })));

    this._socketDisposables.add(toDisposable(this._socket.timeout$.subscribe(() => {
      const message = 'Connection timeout.';
      this._fail('network', message);
      this.log(message);
      this._socket.destroy();
    })));

    this._socketDisposables.add(toDisposable(this._socket.end$.subscribe(() => {
      this.log('Socket ended.');
    })));

    this._socketDisposables.add(toDisposable(this._socket.close$.subscribe(() => {
      this.log('Socket closed.');
    })));
  }

  private _ensureInteractiveEvents() {
    this._socketDisposables.add(toDisposable(this._socket.keyboardInteractive$.subscribe(({ name, instructions, prompts, finish }) => {
      const promptText = prompts[0]?.prompt?.toLowerCase?.() ?? '';
      const shouldAutoReply = !!this._password
        && prompts.length === 1
        && /password|passphrase|passwd|密码/.test(promptText);

      if (shouldAutoReply) {
        finish([this._password as string]);
        return;
      }

      this._pendingKeyboardInteractiveFinish = finish;
      this._event$.next({
        type: 'keyboard_interactive',
        name,
        instructions,
        prompts: prompts.map((p) => ({ prompt: p.prompt, echo: p.echo ?? false })),
      });
    })));

    this._socketDisposables.add(toDisposable(this._socket.changePassword$.subscribe(({ message, done }) => {
      this._pendingChangePasswordDone = done;
      this._event$.next({ type: 'change_password', message });
    })));

    this._socketDisposables.add(toDisposable(this._socket.banner$.subscribe((message) => {
      this._event$.next({ type: 'banner', message });
    })));
  }

  // Resolves once respondHostKeyVerify arrives; classification and known-hosts persistence live in SSHSocketService.
  promptHostKey(info: IHostKeyPromptInfo): Promise<HostKeyVerifyAction> {
    return new Promise<HostKeyVerifyAction>((resolve) => {
      this._pendingHostKeyRespond = resolve;
      this._event$.next({
        type: 'host_key_verify',
        algorithm: info.algorithm,
        fingerprint: info.fingerprint,
        changed: info.changed,
        knownFingerprint: info.knownFingerprint,
      });
    });
  }

  respondHostKeyVerify(action: HostKeyVerifyAction): void {
    const respond = this._pendingHostKeyRespond;
    this._pendingHostKeyRespond = null;
    respond?.(action);
  }

  override dispose(): void {
    // Fail closed: a pending host-key prompt left unanswered must reject, never hang or trust.
    if (this._pendingHostKeyRespond) {
      this._pendingHostKeyRespond('reject');
      this._pendingHostKeyRespond = null;
    }
    this._middlewareStack.dispose();
    this._channel?.close();
    this._channel = null;
    this._channelDisposables.dispose();
    this._x11Disposables.dispose();
    this._socketDisposables.dispose();
    this._chainDisposables.dispose();
    if (this._hostChain) {
      this._hostChain.dispose();
      this._hostChain = null;
    }
    super.dispose();
    this._status$.complete();
    this._connected$.complete();
    this._data$.complete();
    this._error$.complete();
    this._connectionLoss$.complete();
    this._resize$.complete();
    this._event$.complete();
  }
}

function formatSocketError(err: Error & { code?: string; level?: string }): string {
  const parts = [err.message, err.code, err.level].filter(Boolean);
  const unique = [...new Set(parts)];
  return unique.join(' | ') || String(err);
}

function getStatusAndBefore(socketStatus: SSHSocketStatus): Observable<SSHSocketStatus> {
  switch (socketStatus) {
    case SSHSocketStatus.CONNECTING:
    case SSHSocketStatus.CONNECTED:
      return of(
        SSHSocketStatus.IDLE,
        SSHSocketStatus.CONNECTING
      );
    case SSHSocketStatus.READY:
      return of(
        SSHSocketStatus.IDLE,
        SSHSocketStatus.CONNECTING,
        SSHSocketStatus.CONNECTED,
        SSHSocketStatus.READY
      );
    case SSHSocketStatus.CLOSED:
      return of(
        SSHSocketStatus.IDLE,
        SSHSocketStatus.CONNECTING,
        SSHSocketStatus.CONNECTED,
        SSHSocketStatus.READY,
        SSHSocketStatus.CLOSED
      );
    default:
      return of(SSHSocketStatus.IDLE);
  }
}

function mapSocketStatusToSessionStatus(status: Exclude<SSHSocketStatus, SSHSocketStatus.CLOSED>): SSHSessionStatus {
  switch (status) {
    case SSHSocketStatus.CONNECTING:
      return SSHSessionStatus.CONNECTING;
    case SSHSocketStatus.CONNECTED:
      return SSHSessionStatus.AUTHENTICATING;
    case SSHSocketStatus.READY:
      return SSHSessionStatus.OPENING_SHELL;
    default:
      return SSHSessionStatus.IDLE;
  }
}
