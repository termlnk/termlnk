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
import type { ISSHSessionService } from '@termlnk/rpc';
import type { IHost, IShellIntegrationConfig } from '@termlnk/terminal';
import type { IHostSocketHandle } from '../ssh/ssh-host-chain.service';
import { Disposable, IConfigService, ILogService, Inject, InjectSelf, LocaleService, Optional } from '@termlnk/core';
import { HostRepository, SnippetRepository } from '@termlnk/database';
import { IExtensionHookService } from '@termlnk/extension';
import { INetworkConfigService } from '@termlnk/network';
import { IFileTransferService, ITerminalSessionNotifyService, SSHSessionStatus } from '@termlnk/rpc';
import { SnippetType } from '@termlnk/snippet';
import { DEFAULT_TERMINAL_CONFIG, getCredentialUsername, getSavedPassword, ITerminalConfigService } from '@termlnk/terminal';
import { distinctUntilChanged, filter, map, take } from 'rxjs';
import { v4 } from 'uuid';
import { resolveHostWithProxy } from '../proxy/resolve-effective-proxy';
import { ICommandBlockService } from '../shell-integration/command-block.service';
import { buildSshBootstrapCommand } from '../shell-integration/scripts';
import { ISSHHostChainService } from '../ssh/ssh-host-chain.service';
import { resolveSessionIdentityEnv } from '../terminal-identity-env';
import { confirmTerminalSessionOpen } from '../terminal-session-open-hook';
import { SSHAutoReconnect } from './ssh-auto-reconnect';
import { buildConnectionMarker } from './ssh-connection-marker';
import { SSHSession } from './ssh-session';

export class SSHSessionService extends Disposable implements ISSHSessionService {
  private _sessions = new Map<string, SSHSession>();
  private readonly _autoReconnects = new Map<string, SSHAutoReconnect>();
  private _connectionConfig = DEFAULT_TERMINAL_CONFIG.connection;

  constructor(
    @InjectSelf() private readonly _injector: Injector,
    @Inject(HostRepository) private readonly _hostRepository: HostRepository,
    @INetworkConfigService private readonly _networkConfigService: INetworkConfigService,
    @ISSHHostChainService private readonly _sshHostChainService: ISSHHostChainService,
    @ITerminalSessionNotifyService private readonly _notifyService: ITerminalSessionNotifyService,
    @ICommandBlockService private readonly _commandBlockService: ICommandBlockService,
    @ITerminalConfigService private readonly _terminalConfigService: ITerminalConfigService,
    @IConfigService private readonly _configService: IConfigService,
    @Inject(LocaleService) private readonly _localeService: LocaleService,
    @ILogService private readonly _logService: ILogService,
    @Optional(SnippetRepository) private readonly _snippetRepository?: SnippetRepository,
    @Optional(IExtensionHookService) private readonly _extensionHookService?: IExtensionHookService
  ) {
    super();

    this.disposeWithMe(this._terminalConfigService.watch('connection').subscribe((config) => {
      this._connectionConfig = config;
    }));
  }

  override dispose(): void {
    for (const session of this._sessions.values()) {
      session.close().catch(this._logService.error);
    }
    this._sessions.clear();
    for (const autoReconnect of this._autoReconnects.values()) {
      autoReconnect.dispose();
    }
    this._autoReconnects.clear();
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

    const resolvedHost = await resolveHostWithProxy(host as IHost, this._networkConfigService);
    await confirmTerminalSessionOpen(this._extensionHookService, { type: 'ssh', hostId, title: resolvedHost.label ?? hostId });

    // startupSnippetId, when set, supersedes inline runScript; the host record is not mutated.
    const runScriptOverride = await this._resolveStartupSnippet(resolvedHost);

    const shellIntegrationConfig = await this._terminalConfigService.get('shellIntegration');
    const bootstrapCommand = this._resolveBootstrapCommand(
      shellIntegrationConfig,
      await resolveSessionIdentityEnv(this._terminalConfigService, this._configService)
    );

    // The chain handle is synchronously subscribable while the build runs asynchronously, so
    // sessionId returns immediately. Hop events fired before the renderer subscribes are
    // buffered by session._event$ (ReplaySubject).
    const hostSocket = await this._sshHostChainService.acquireSocket(resolvedHost);

    let session: SSHSession;
    const initialPassword = password ?? getSavedPassword(host as IHost);
    try {
      session = this._injector.createInstance(
        SSHSession,
        sessionId,
        hostSocket.socket,
        resolvedHost,
        cols,
        rows,
        initialPassword,
        bootstrapCommand,
        runScriptOverride
      );
      if (hostSocket.chain) {
        session.attachHostChain(hostSocket.chain);
      }
    } catch (error) {
      hostSocket.release();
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
          this._notifyService.notifySessionClosed({ sessionId });
          const fileTransferService = this._injector.get(IFileTransferService);
          fileTransferService?.disposeSession(sessionId);
          this._commandBlockService.detachSession(sessionId);
          this._sessions.delete(sessionId);
          this._autoReconnects.get(sessionId)?.dispose();
          this._autoReconnects.delete(sessionId);
          session.dispose();
        })
    );

    // A running command and a file transfer belong to one shell, so both end with its connection.
    // The bootstrap command already provisioned OSC 633 hooks; this only wires data$ to the tracker.
    this.disposeWithMe(
      session.status$
        .pipe(
          map((status) => status === SSHSessionStatus.READY),
          distinctUntilChanged()
        )
        .subscribe((isReady) => {
          if (isReady) {
            this._attachCommandTracker(sessionId, session, shellIntegrationConfig);
            if (session.connectionLoss) {
              this._writeMarker(session, 'reconnected', false);
            }
            return;
          }
          this._commandBlockService.interruptSession(sessionId);
          if (session.connectionLoss) {
            this._writeMarker(session, `lost-${session.connectionLoss.cause}`, true);
          }
          if (session.middlewareStack.hasActiveMiddleware) {
            void this._injector.get(IFileTransferService)?.cancelTransfer(sessionId);
          }
        })
    );

    this.disposeWithMe(
      session.status$.subscribe((status) => {
        this._notifyService.notifySessionStatusChanged({ sessionId, status });
      })
    );

    this._autoReconnects.set(sessionId, new SSHAutoReconnect(session, {
      isEnabled: () => this._connectionConfig.autoReconnect,
      reconnect: () => void this.retrySession(sessionId, ''),
    }));

    const fileTransferService = this._injector.get(IFileTransferService);
    fileTransferService?.initSession(sessionId);

    try {
      await this._connect(session, hostSocket, password);
    } catch (error) {
      // The session is already registered: roll back the map entry and socket refcount through
      // the normal close path before rethrowing.
      this._logService.error('[SSHSessionService] Failed to create connect config', error);
      await session.close();
      throw error instanceof Error ? error : new Error(String(error));
    }

    return sessionId;
  }

  /** Connection failures surface through the session's status$ and error$, not as a rejection. */
  async retrySession(sessionId: string, password: string): Promise<void> {
    const session = this._sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    this._autoReconnects.get(sessionId)?.beginAttempt();
    let binding = session.unbindSocket();

    try {
      const host = await this._hostRepository.getInfoById(session.hostId);
      if (host?.type !== 'host') {
        throw new Error(`Host ${session.hostId} not found`);
      }

      const savedPassword = getSavedPassword(host as IHost);
      const sessionPassword = password || session.resolvePassword(savedPassword);
      session.setPassword(sessionPassword, savedPassword);

      const resolvedHost = await resolveHostWithProxy(host as IHost, this._networkConfigService);
      const hostSocket = await this._sshHostChainService.acquireSocket(resolvedHost);
      if (session.status === SSHSessionStatus.CLOSED || session.binding !== binding) {
        hostSocket.release();
        return;
      }

      session.rebindSocket(hostSocket.socket);
      binding = session.binding;
      if (hostSocket.chain) {
        session.attachHostChain(hostSocket.chain);
      }
      await this._connect(session, hostSocket, sessionPassword);
    } catch (error) {
      if (session.binding === binding) {
        session.markConnectFailed(error instanceof Error ? error : new Error(String(error)));
      }
    }
  }

  cancelReconnect(sessionId: string): void {
    const session = this._sessions.get(sessionId);
    if (!session) {
      return;
    }
    this._autoReconnects.get(sessionId)?.stop();
    if (![SSHSessionStatus.READY, SSHSessionStatus.ERROR, SSHSessionStatus.AUTH_FAILED].includes(session.status)) {
      session.abortConnect();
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

  /** Written into the session's own stream so it always follows the last output of the lost shell. */
  private _writeMarker(session: SSHSession, key: string, resetModes: boolean): void {
    session.pushData(buildConnectionMarker(this._localeService.t(`rpc-server.ssh-marker.${key}`), { resetModes }));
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

  /**
   * Chain builds are fire-and-forget and surface failures via `session.markConnectFailed`; a direct
   * connect rejects so the caller can roll back.
   */
  private async _connect(session: SSHSession, hostSocket: IHostSocketHandle, password: string | undefined): Promise<void> {
    const binding = session.binding;
    const connecting = hostSocket.connect({
      password,
      onHostKeyPrompt: (info) => session.promptHostKey(info),
      isCancelled: () => session.status === SSHSessionStatus.CLOSED || session.binding !== binding,
    }).then((config) => {
      if (config) {
        session.log(`Socket connect requested (timeout=${config.readyTimeout}ms).`);
      }
    });

    if (!hostSocket.chain) {
      await connecting;
      return;
    }

    connecting.catch((err) => {
      if (session.binding !== binding) {
        return;
      }
      session.markConnectFailed(err instanceof Error ? err : new Error(String(err)));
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
      const snippet = await this._snippetRepository.getItemById(snippetId);
      if (snippet?.type !== SnippetType.SNIPPET) {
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
