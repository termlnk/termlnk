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
import { Disposable, IConfigService, ILogService, Inject, InjectSelf, Optional } from '@termlnk/core';
import { HostRepository, SnippetRepository } from '@termlnk/database';
import { IExtensionHookService } from '@termlnk/extension';
import { INetworkConfigService } from '@termlnk/network';
import { IFileTransferService, ITerminalSessionNotifyService, SSHSessionStatus } from '@termlnk/rpc';
import { SnippetType } from '@termlnk/snippet';
import { getCredentialUsername, ITerminalConfigService } from '@termlnk/terminal';
import { filter, take } from 'rxjs';
import { v4 } from 'uuid';
import { resolveHostWithProxy } from '../proxy/resolve-effective-proxy';
import { ICommandBlockService } from '../shell-integration/command-block.service';
import { buildSshBootstrapCommand } from '../shell-integration/scripts';
import { ISSHHostChainService } from '../ssh/ssh-host-chain.service';
import { resolveSessionIdentityEnv } from '../terminal-identity-env';
import { confirmTerminalSessionOpen } from '../terminal-session-open-hook';
import { SSHSession } from './ssh-session';

export class SSHSessionService extends Disposable implements ISSHSessionService {
  private _sessions = new Map<string, SSHSession>();

  constructor(
    @InjectSelf() private readonly _injector: Injector,
    @Inject(HostRepository) private readonly _hostRepository: HostRepository,
    @INetworkConfigService private readonly _networkConfigService: INetworkConfigService,
    @ISSHHostChainService private readonly _sshHostChainService: ISSHHostChainService,
    @ITerminalSessionNotifyService private readonly _notifyService: ITerminalSessionNotifyService,
    @ICommandBlockService private readonly _commandBlockService: ICommandBlockService,
    @ITerminalConfigService private readonly _terminalConfigService: ITerminalConfigService,
    @IConfigService private readonly _configService: IConfigService,
    @ILogService private readonly _logService: ILogService,
    @Optional(SnippetRepository) private readonly _snippetRepository?: SnippetRepository,
    @Optional(IExtensionHookService) private readonly _extensionHookService?: IExtensionHookService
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
    const initialPassword = password ?? (host.credential?.type === 'password' ? host.credential.password : undefined);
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

  async retrySession(sessionId: string, password: string): Promise<void> {
    const session = this._sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const host = await this._hostRepository.getInfoById(session.hostId);
    if (!host) {
      throw new Error('Host not found');
    }

    const resolvedHost = await resolveHostWithProxy(host as IHost, this._networkConfigService);

    // Idempotent per binding: a chain failure may have already released this reference.
    session.releaseSocketRef();

    if (password.length > 0) {
      session.setPassword(password);
    }

    const hostSocket = await this._sshHostChainService.acquireSocket(resolvedHost);
    session.rebindSocket(hostSocket.socket);
    if (hostSocket.chain) {
      session.attachHostChain(hostSocket.chain);
    }
    await this._connect(session, hostSocket, password);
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
   * Chain builds are fire-and-forget and surface failures via `session.markChainFailed`; a direct
   * connect rejects so the caller can roll back.
   */
  private async _connect(session: SSHSession, hostSocket: IHostSocketHandle, password: string | undefined): Promise<void> {
    const connecting = hostSocket.connect({
      password,
      onHostKeyPrompt: (info) => session.promptHostKey(info),
      isCancelled: () => session.status === SSHSessionStatus.CLOSED,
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
      session.markChainFailed(err instanceof Error ? err : new Error(String(err)));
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
