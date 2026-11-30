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

import type { Injector } from '@termlnk/core';
import type { ISSHExecResult, ISSHSessionService } from '@termlnk/rpc';
import type { IHost, IShellIntegrationConfig, ITerminalIdentityConfig } from '@termlnk/terminal';
import type { IHostChainHandle } from '../ssh/ssh-host-chain.service';
import type { ISSHSocket } from '../ssh/ssh-socket';
import { Disposable, ILogService, Inject, InjectSelf, Optional } from '@termlnk/core';
import { ConfigRepository, HostRepository, SnippetRepository } from '@termlnk/database';
import { IFileTransferService, ITerminalSessionNotifyService, SSHSessionStatus, SSHSocketStatus } from '@termlnk/rpc';
import { getCredentialUsername, normalizeShellIntegrationConfig, normalizeTerminalIdentityConfig, resolveTerminalIdentityEnv, TERMINAL_PLUGIN_CONFIG_KEY } from '@termlnk/terminal';
import { filter, take } from 'rxjs';
import { v4 } from 'uuid';
import { resolveHostWithProxy } from '../proxy/resolve-effective-proxy';
import { ICommandBlockService } from '../shell-integration/command-block.service';
import { buildSshBootstrapCommand } from '../shell-integration/scripts';
import { ISSHHostChainService } from '../ssh/ssh-host-chain.service';
import { ISSHSocketService } from '../ssh/ssh-socket.service';
import { SSHSession } from './ssh-session';

export class SSHSessionService extends Disposable implements ISSHSessionService {
  private _sessions = new Map<string, SSHSession>();

  constructor(
    @InjectSelf() private readonly _injector: Injector,
    @Inject(HostRepository) private readonly _hostRepository: HostRepository,
    @Inject(ConfigRepository) private readonly _configRepository: ConfigRepository,
    @ISSHSocketService private readonly _sshSocketService: ISSHSocketService,
    @ISSHHostChainService private readonly _sshHostChainService: ISSHHostChainService,
    @ITerminalSessionNotifyService private readonly _notifyService: ITerminalSessionNotifyService,
    @ICommandBlockService private readonly _commandBlockService: ICommandBlockService,
    @ILogService private readonly _logService: ILogService,
    @Optional(SnippetRepository) private readonly _snippetRepository?: SnippetRepository
  ) {
    super();
  }

  override dispose(): void {
    for (const session of this._sessions.values()) {
      session.close().catch(this._logService.error);
    }
    this._sessions.clear();
    super.dispose();
  }

  async createSession(hostId: string, options: { sessionId?: string; rows?: number; cols?: number; password?: string }): Promise<string> {
    const { sessionId: providedSessionId, rows = 24, cols = 80, password } = options;
    const sessionId = providedSessionId ?? v4();
    // A client-provided id must not silently replace a live session: the old
    // session's CLOSED subscription would later delete the new one by id.
    if (this._sessions.has(sessionId)) {
      throw new Error(`Session ${sessionId} already exists`);
    }

    const host = await this._hostRepository.getInfoById(hostId);
    if (!host) {
      throw new Error(`Host ${hostId} not found`);
    }
    if (host.type !== 'host') {
      throw new Error(`Host ${hostId} is not a valid host type`);
    }

    const resolvedHost = await resolveHostWithProxy(host as IHost, this._configRepository);

    // startupSnippetId, when set, supersedes inline runScript; the host record is not mutated.
    const runScriptOverride = await this._resolveStartupSnippet(resolvedHost);

    // Chain handle is synchronously subscribable; the build runs asynchronously
    // so sessionId returns immediately. Hop events fired before the renderer
    // subscribes are buffered by session._event$ (ReplaySubject).
    const chainHandle = await this._sshHostChainService.startTunnel(resolvedHost);

    const multiplexerKey = this._sshSocketService.getMultiplexerKey(resolvedHost);

    // Create an ssh socket (increments refCount)
    const socket = this._sshSocketService.createSocket(multiplexerKey);

    const shellIntegrationConfig = await this._readShellIntegrationConfig();
    const bootstrapCommand = this._resolveBootstrapCommand(
      shellIntegrationConfig,
      await this._resolveIdentityEnv()
    );

    let session: SSHSession;
    const initialPassword = password ?? (host.credential?.type === 'password' ? host.credential.password : undefined);
    try {
      session = this._injector.createInstance(
        SSHSession,
        sessionId,
        socket,
        resolvedHost,
        cols,
        rows,
        initialPassword,
        bootstrapCommand,
        runScriptOverride
      );
      if (chainHandle) {
        session.attachHostChain(chainHandle);
      }
    } catch (error) {
      this._sshSocketService.releaseSocket(multiplexerKey);
      chainHandle?.dispose();
      this._logService.error('[SSHSessionService] Failed to create session', error);
      throw error instanceof Error ? error : new Error(String(error));
    }

    this._sessions.set(sessionId, session);

    const hostLabel = resolvedHost.label ?? hostId;

    this._notifyService.notifySessionCreated({
      sessionId,
      type: 'ssh',
      hostId,
      hostLabel,
    });

    session.log(`Connecting to ${hostLabel} (${host.addr}:${host.port || 22}) as ${getCredentialUsername(host.credential) || 'unknown'}...`);

    this.disposeWithMe(
      session.status$
        .pipe(
          filter((status) => status === SSHSessionStatus.CLOSED),
          take(1)
        )
        .subscribe(() => {
          this._notifyService.notifySessionClosed({ sessionId, reason: session.closeReason });
          const fileTransferService = this._injector.get(IFileTransferService);
          fileTransferService?.disposeSession(sessionId);
          this._commandBlockService.detachSession(sessionId);
          this._sessions.delete(sessionId);
          session.dispose();
        })
    );

    // The bootstrap command already provisioned OSC 633 hooks; this only wires data$ to the tracker.
    this.disposeWithMe(
      session.status$
        .pipe(
          filter((status) => status === SSHSessionStatus.READY),
          take(1)
        )
        .subscribe(() => {
          this._attachCommandTracker(sessionId, session, shellIntegrationConfig);
        })
    );

    this.disposeWithMe(
      session.status$.subscribe((status) => {
        this._notifyService.notifySessionStatusChanged({ sessionId, status });
      })
    );

    const fileTransferService = this._injector.get(IFileTransferService);
    fileTransferService?.initSession(sessionId);

    if (chainHandle) {
      this._connectViaChain(session, socket, resolvedHost, password, chainHandle, true);
    } else if (socket.status === SSHSocketStatus.IDLE) {
      try {
        const connectConfig = await this._sshSocketService.createConnectConfig(resolvedHost, {
          password,
          onHostKeyPrompt: (info) => session.promptHostKey(info),
        });
        session.log(`Socket connect requested (timeout=${connectConfig.readyTimeout}ms).`);
        socket.connect(connectConfig);
      } catch (error) {
        // The session is already registered — roll back map entry and socket
        // refcount through the normal close path before rethrowing.
        this._logService.error('[SSHSessionService] Failed to create connect config', error);
        await session.close();
        throw error instanceof Error ? error : new Error(String(error));
      }
    }

    return sessionId;
  }

  async retrySession(sessionId: string, password: string): Promise<void> {
    const session = this._sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const host = await this._hostRepository.getInfoById(session.hostId);
    if (!host) {
      throw new Error('Host not found');
    }

    const resolvedHost = await resolveHostWithProxy(host as IHost, this._configRepository);

    // Idempotent per binding: a chain failure may have already released this reference.
    session.releaseSocketRef();

    if (password.length > 0) {
      session.setPassword(password);
    }

    const chainHandle = await this._sshHostChainService.startTunnel(resolvedHost);

    const multiplexerKey = this._sshSocketService.getMultiplexerKey(resolvedHost);
    const newSocket = this._sshSocketService.createSocket(multiplexerKey);
    session.rebindSocket(newSocket);
    if (chainHandle) {
      session.attachHostChain(chainHandle);
      this._connectViaChain(session, newSocket, resolvedHost, password, chainHandle, false);
    } else {
      const connectConfig = await this._sshSocketService.createConnectConfig(resolvedHost, {
        password,
        onHostKeyPrompt: (info) => session.promptHostKey(info),
      });
      newSocket.connect(connectConfig);
    }
  }

  async closeSession(sessionId: string): Promise<void> {
    const session = this._sessions.get(sessionId);
    if (!session) {
      return;
    }

    const fileTransferService = this._injector.get(IFileTransferService);
    fileTransferService?.disposeSession(sessionId);

    await session.close();
  }

  getSession(sessionId: string): SSHSession | undefined {
    return this._sessions.get(sessionId);
  }

  getAllSessions(): SSHSession[] {
    return [...this._sessions.values()];
  }

  findSessionIdByHostId(hostId: string): string | undefined {
    for (const [sessionId, session] of this._sessions) {
      if (session.hostId === hostId) {
        return sessionId;
      }
    }
    return undefined;
  }

  async execCommand(sessionId: string, command: string): Promise<ISSHExecResult> {
    const session = this._sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    return session.execCommand(command);
  }

  async write(sessionId: string, data: string | Uint8Array): Promise<void> {
    const session = this._sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    return session.write(data);
  }

  async resize(sessionId: string, rows: number, cols: number): Promise<void> {
    const session = this._sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    return session.resize(rows, cols);
  }

  private _attachCommandTracker(
    sessionId: string,
    session: SSHSession,
    config: IShellIntegrationConfig
  ): void {
    if (config.mode === 'disabled') {
      this._logService.log('[SSHSessionService]', `shell integration disabled by config for ${sessionId}`);
      return;
    }

    this._commandBlockService.attachSession(sessionId, session.data$, {
      maxOutputBytes: config.maxCommandOutputBytes,
      keepRawOutput: config.keepRawAnsi,
    });

    if (!config.ssh.autoInject) {
      this._logService.log(
        '[SSHSessionService]',
        `shell integration attach only (autoInject disabled) for ${sessionId}`
      );
    }
  }

  /** Fire-and-forget; failures surface via `session.markChainFailed`. */
  private _connectViaChain(
    session: SSHSession,
    socket: ISSHSocket,
    host: IHost,
    password: string | undefined,
    chainHandle: IHostChainHandle,
    log: boolean
  ): void {
    chainHandle.ready
      .then(async (finalSock) => {
        // The session may have been closed (socket ref released, socket
        // destroyed) while the chain was still building.
        if (session.status === SSHSessionStatus.CLOSED) {
          return;
        }
        if (socket.status !== SSHSocketStatus.IDLE) {
          return;
        }
        const connectConfig = await this._sshSocketService.createConnectConfig(host, {
          password,
          chainTunnel: finalSock,
          onHostKeyPrompt: (info) => session.promptHostKey(info),
        });
        if (log) {
          session.log(`Socket connect requested (timeout=${connectConfig.readyTimeout}ms).`);
        }
        socket.connect(connectConfig);
      })
      .catch((err) => {
        const error = err instanceof Error ? err : new Error(String(err));
        session.markChainFailed(error);
        session.releaseSocketRef();
      });
  }

  /**
   * Returns null when shell integration is disabled. The bootstrap is also the only way to
   * export the terminal identity on a remote: OpenSSH's default `AcceptEnv` only allows
   * LANG/LC_*, so an ssh2 env request for TERM_PROGRAM is silently refused.
   */
  private _resolveBootstrapCommand(
    config: IShellIntegrationConfig,
    identityEnv: Record<string, string>
  ): string | null {
    if (config.mode === 'disabled') {
      return null;
    }
    if (!config.ssh.autoInject) {
      return null;
    }
    return buildSshBootstrapCommand({ identityEnv });
  }

  private async _readShellIntegrationConfig(): Promise<IShellIntegrationConfig> {
    try {
      const raw = await this._configRepository.getField<Partial<IShellIntegrationConfig>>(
        TERMINAL_PLUGIN_CONFIG_KEY,
        'shellIntegration'
      );
      return normalizeShellIntegrationConfig(raw);
    } catch {
      return normalizeShellIntegrationConfig(null);
    }
  }

  private async _resolveIdentityEnv(): Promise<Record<string, string>> {
    try {
      const raw = await this._configRepository.getField<Partial<ITerminalIdentityConfig>>(
        TERMINAL_PLUGIN_CONFIG_KEY,
        'identity'
      );
      return resolveTerminalIdentityEnv(normalizeTerminalIdentityConfig(raw).identity);
    } catch {
      return resolveTerminalIdentityEnv('termlnk');
    }
  }

  private async _resolveStartupSnippet(host: IHost): Promise<string | null | undefined> {
    const snippetId = host.settings?.startupSnippetId;
    if (!snippetId) {
      return undefined;
    }
    if (!this._snippetRepository) {
      this._logService.warn('[SSHSessionService] startupSnippetId set but SnippetRepository is unavailable');
      return null;
    }
    try {
      const snippet = await this._snippetRepository.getSnippetById(snippetId);
      if (!snippet) {
        this._logService.warn(`[SSHSessionService] startup snippet ${snippetId} not found; skipping runScript`);
        return null;
      }
      return snippet.content;
    } catch (err) {
      this._logService.warn('[SSHSessionService] Failed to resolve startup snippet:', err);
      return null;
    }
  }
}
