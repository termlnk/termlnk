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
import type { SSHHopProgressStatus, SSHSessionEvent } from '@termlnk/rpc';
import type { IHost } from '@termlnk/terminal';
import type { Duplex } from 'node:stream';
import type { ChangePasswordCallback, ConnectConfig, KeyboardInteractiveCallback } from 'ssh2';
import type { ISSHSocket } from './ssh-socket';
import type { ISSHConnectConfigOverrides } from './ssh-socket.service';
import { createIdentifier, Disposable, DisposableCollection, ILogService, Inject, Optional, toDisposable } from '@termlnk/core';
import { HostRepository } from '@termlnk/database';
import { IExtensionHookService } from '@termlnk/extension';
import { SSHSocketStatus } from '@termlnk/rpc';
import { firstValueFrom, mergeMap, race, Subject, take, takeUntil, throwError, timer } from 'rxjs';
import { ISSHSocketService } from './ssh-socket.service';

export interface IHostChainHopEvent {
  hopId: string;
  hopLabel: string;
  event: SSHSessionEvent;
}

export interface IHostChainProgressEvent {
  hopId: string;
  hopLabel: string;
  hopIndex: number;
  hopCount: number;
  status: SSHHopProgressStatus;
  message?: string;
}

/**
 * `hops`/`hopEvent$`/`progress$` are populated immediately so callers can
 * subscribe before any progress events fire. `ready` rejects on the first failing hop.
 *
 * `dispose()` is idempotent and releases every hop's socket refcount.
 */
export interface IHostChainHandle extends IDisposable {
  readonly hops: ReadonlyArray<{ hostId: string; hopLabel: string }>;
  readonly hopEvent$: Subject<IHostChainHopEvent>;
  readonly progress$: Subject<IHostChainProgressEvent>;
  readonly ready: Promise<Duplex>;
  respondKeyboardInteractive(hopId: string, responses: string[]): void;
  respondChangePassword(hopId: string, newPassword: string): void;
}

export interface IHostSocketConnectOptions extends Omit<ISSHConnectConfigOverrides, 'chainTunnel'> {
  /** Returning true skips the connect because the owner went away. */
  isCancelled?: () => boolean;
}

/** A socket reference for a host plus the jump-host chain in front of it, both owned by the caller. */
export interface IHostSocketHandle {
  readonly socket: ISSHSocket;
  readonly chain: IHostChainHandle | null;
  /**
   * Waits for the chain (if any), then connects the socket. Resolves with the issued config, or
   * null when a multiplexed peer already connected the socket or the connect was cancelled.
   */
  connect(options?: IHostSocketConnectOptions): Promise<ConnectConfig | null>;
  /** Releases the socket reference and disposes the chain. Idempotent. */
  release(): void;
}

export interface ISSHHostChainService {
  /** Returns null when the host has no chain configured. */
  startTunnel(host: IHost): Promise<IHostChainHandle | null>;
  /** Acquires the host's multiplexed socket, starting its jump-host chain first when configured. */
  acquireSocket(host: IHost): Promise<IHostSocketHandle>;
}

export const ISSHHostChainService = createIdentifier<ISSHHostChainService>('rpc-server.ssh-host-chain-service');

interface IConnectTarget {
  hostId: string;
  host: string;
  port: number;
  username: string;
}

interface IHopRuntime {
  host: IHost;
  hopLabel: string;
  hopIndex: number;
  hopCount: number;
  socket: ISSHSocket;
  multiplexerKey: string;
  disposables: DisposableCollection;
  pendingKeyboardInteractive: KeyboardInteractiveCallback | null;
  pendingChangePassword: ChangePasswordCallback | null;
}

export class SSHHostChainService extends Disposable implements ISSHHostChainService {
  constructor(
    @ISSHSocketService private readonly _sshSocketService: ISSHSocketService,
    @Inject(HostRepository) private readonly _hostRepository: HostRepository,
    @ILogService private readonly _logService: ILogService,
    @Optional(IExtensionHookService) private readonly _extensionHookService: IExtensionHookService | null = null
  ) {
    super();
  }

  async startTunnel(host: IHost): Promise<IHostChainHandle | null> {
    const chain = await this._hostRepository.resolveHostChain(host);
    if (chain.length === 0) {
      return null;
    }

    const hops: ReadonlyArray<{ hostId: string; hopLabel: string }> = chain.map((h) => ({
      hostId: h.id,
      hopLabel: h.label,
    }));
    const hopEvent$ = new Subject<IHostChainHopEvent>();
    const progress$ = new Subject<IHostChainProgressEvent>();
    const runtimes: IHopRuntime[] = [];
    let disposed = false;

    const respondKeyboardInteractive = (hopId: string, responses: string[]): void => {
      const runtime = runtimes.find((r) => r.host.id === hopId);
      runtime?.pendingKeyboardInteractive?.(responses);
      if (runtime) {
        runtime.pendingKeyboardInteractive = null;
      }
    };

    const respondChangePassword = (hopId: string, newPassword: string): void => {
      const runtime = runtimes.find((r) => r.host.id === hopId);
      runtime?.pendingChangePassword?.(newPassword);
      if (runtime) {
        runtime.pendingChangePassword = null;
      }
    };

    const dispose = (): void => {
      if (disposed) {
        return;
      }
      disposed = true;
      for (const runtime of runtimes) {
        runtime.disposables.dispose();
        this._sshSocketService.releaseSocket(runtime.socket);
      }
      runtimes.length = 0;
      hopEvent$.complete();
      progress$.complete();
    };

    const ready = this._driveBuild(host, chain, runtimes, hopEvent$, progress$, () => disposed)
      .catch((err) => {
        // Keep subjects open until dispose() so subscribers still observe the `failed` event.
        for (const runtime of runtimes) {
          runtime.disposables.dispose();
          this._sshSocketService.releaseSocket(runtime.socket);
        }
        runtimes.length = 0;
        throw err;
      });

    return {
      hops,
      hopEvent$,
      progress$,
      ready,
      respondKeyboardInteractive,
      respondChangePassword,
      dispose,
    };
  }

  async acquireSocket(host: IHost): Promise<IHostSocketHandle> {
    const chain = await this.startTunnel(host);
    const socket = this._sshSocketService.createSocket(this._sshSocketService.getMultiplexerKey(host));
    let released = false;

    return {
      socket,
      chain,
      connect: async ({ isCancelled, ...overrides } = {}) => {
        const chainTunnel = chain ? await chain.ready : undefined;
        if (isCancelled?.() || socket.status !== SSHSocketStatus.IDLE) {
          return null;
        }
        const config = await this._sshSocketService.createConnectConfig(host, { ...overrides, chainTunnel });
        const target = { hostId: host.id, host: host.addr, port: host.port, username: config.username ?? '' };
        try {
          await this._confirmConnect(host, target);
        } catch (error) {
          config.sock?.destroy();
          throw error;
        }
        // The owner may have left, or a multiplexed peer connected the socket, while the config was prepared.
        if (isCancelled?.() || !socket.connect(config)) {
          config.sock?.destroy();
          return null;
        }
        this._reportLifecycle(socket, target);
        return config;
      },
      release: () => {
        if (released) {
          return;
        }
        released = true;
        this._sshSocketService.releaseSocket(socket);
        chain?.dispose();
      },
    };
  }

  /** Throws when an extension cancels the connection. */
  private async _confirmConnect(host: IHost, target: IConnectTarget): Promise<void> {
    if (!this._extensionHookService?.hasListeners('ssh.connection.willEstablish')) {
      return;
    }
    const output = await this._extensionHookService.intercept('ssh.connection.willEstablish', target, {});
    if (output.cancel === true) {
      throw new Error(`Connection to ${host.label} was cancelled by an extension`);
    }
  }

  private _reportLifecycle(socket: ISSHSocket, target: IConnectTarget): void {
    const hooks = this._extensionHookService;
    if (!hooks) {
      return;
    }

    socket.ready$.pipe(take(1), takeUntil(socket.close$)).subscribe(() => {
      if (hooks.hasListeners('ssh.connection.didEstablish')) {
        hooks.notify('ssh.connection.didEstablish', target);
      }
    });
    socket.close$.pipe(take(1)).subscribe(() => {
      if (hooks.hasListeners('ssh.connection.didDisconnect')) {
        hooks.notify('ssh.connection.didDisconnect', { hostId: target.hostId });
      }
    });
  }

  private async _driveBuild(
    target: IHost,
    chain: IHost[],
    runtimes: IHopRuntime[],
    hopEvent$: Subject<IHostChainHopEvent>,
    progress$: Subject<IHostChainProgressEvent>,
    isDisposed: () => boolean
  ): Promise<Duplex> {
    const hopCount = chain.length;
    let prevSock: Nullable<Duplex> = null;

    for (let i = 0; i < chain.length; i++) {
      if (isDisposed()) {
        throw new Error('Host chain build aborted');
      }

      const hopHost = chain[i];
      const nextHost = chain[i + 1] ?? target;
      const multiplexerKey = this._sshSocketService.getMultiplexerKey(hopHost);
      const socket = this._sshSocketService.createSocket(multiplexerKey);

      const runtime: IHopRuntime = {
        host: hopHost,
        hopLabel: hopHost.label,
        hopIndex: i,
        hopCount,
        socket,
        multiplexerKey,
        disposables: new DisposableCollection(),
        pendingKeyboardInteractive: null,
        pendingChangePassword: null,
      };
      runtimes.push(runtime);

      this._wireHopEvents(runtime, hopEvent$);

      progress$.next({
        hopId: hopHost.id,
        hopLabel: hopHost.label,
        hopIndex: i,
        hopCount,
        status: 'connecting',
      });

      try {
        if (socket.status === SSHSocketStatus.IDLE) {
          const config = await this._sshSocketService.createConnectConfig(
            hopHost,
            prevSock ? { chainTunnel: prevSock } : undefined
          );
          if (isDisposed()) {
            config.sock?.destroy();
            throw new Error('Host chain build aborted');
          }
          if (!socket.connect(config)) {
            config.sock?.destroy();
          }
        }

        progress$.next({
          hopId: hopHost.id,
          hopLabel: hopHost.label,
          hopIndex: i,
          hopCount,
          status: 'authenticating',
        });

        await this._waitForReady(runtime);

        progress$.next({
          hopId: hopHost.id,
          hopLabel: hopHost.label,
          hopIndex: i,
          hopCount,
          status: 'ready',
        });

        prevSock = await runtime.socket.forwardOut('127.0.0.1', 0, nextHost.addr, nextHost.port);
      } catch (err) {
        progress$.next({
          hopId: hopHost.id,
          hopLabel: hopHost.label,
          hopIndex: i,
          hopCount,
          status: 'failed',
          message: err instanceof Error ? err.message : String(err),
        });
        this._logService.error('[SSHHostChainService] hop failed', { hopId: hopHost.id, hopLabel: hopHost.label }, err);
        throw err instanceof Error ? err : new Error(String(err));
      }
    }

    if (!prevSock) {
      // Unreachable: chain.length === 0 already short-circuited in startTunnel.
      throw new Error('Host chain produced no terminal channel');
    }

    return prevSock;
  }

  private _wireHopEvents(runtime: IHopRuntime, sink: Subject<IHostChainHopEvent>): void {
    const { host, hopLabel, socket, disposables } = runtime;
    const viaHopId = host.id;
    const viaHopLabel = hopLabel;

    disposables.add(toDisposable(socket.keyboardInteractive$.subscribe(({ name, instructions, prompts, finish }) => {
      runtime.pendingKeyboardInteractive = finish;
      sink.next({
        hopId: host.id,
        hopLabel,
        event: {
          type: 'keyboard_interactive',
          name,
          instructions,
          prompts: prompts.map((p) => ({ prompt: p.prompt, echo: p.echo ?? false })),
          viaHopId,
          viaHopLabel,
        },
      });
    })));

    disposables.add(toDisposable(socket.changePassword$.subscribe(({ message, done }) => {
      runtime.pendingChangePassword = done;
      sink.next({
        hopId: host.id,
        hopLabel,
        event: { type: 'change_password', message, viaHopId, viaHopLabel },
      });
    })));

    disposables.add(toDisposable(socket.banner$.subscribe((message) => {
      sink.next({
        hopId: host.id,
        hopLabel,
        event: { type: 'banner', message, viaHopId, viaHopLabel },
      });
    })));

    disposables.add(toDisposable(socket.error$.subscribe(({ err }) => {
      const isAuthError = (err as { level?: string })?.level === 'client-authentication';
      if (!isAuthError) {
        return;
      }
      sink.next({
        hopId: host.id,
        hopLabel,
        event: { type: 'auth_failed', message: err.message, viaHopId, viaHopLabel },
      });
    })));
  }

  private async _waitForReady(runtime: IHopRuntime): Promise<void> {
    const { socket, host } = runtime;
    if (socket.status === SSHSocketStatus.READY) {
      return;
    }
    const timeoutMs = host.settings?.connectTimeout || 30000;
    await firstValueFrom(
      race(
        socket.ready$,
        socket.error$.pipe(mergeMap(({ err }) => throwError(() => err))),
        socket.close$.pipe(mergeMap(() => throwError(() => new Error(`Hop ${host.label} closed before ready`)))),
        timer(timeoutMs).pipe(mergeMap(() => throwError(() => new Error(`Hop ${host.label} timed out after ${timeoutMs}ms`))))
      )
    );
  }
}
