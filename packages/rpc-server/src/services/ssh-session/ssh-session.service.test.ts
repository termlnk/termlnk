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

import type { IConfigService, ILogService, Injector, LocaleService } from '@termlnk/core';
import type { HostRepository, SnippetRepository } from '@termlnk/database';
import type { INetworkConfigService } from '@termlnk/network';
import type { ITerminalSessionNotifyService } from '@termlnk/rpc';
import type { ITerminalConfigService } from '@termlnk/terminal';
import type { ICommandBlockService } from '../shell-integration/command-block.service';
import type { IHostChainHandle } from '../ssh/ssh-host-chain.service';
import type { ISSHSocket } from '../ssh/ssh-socket';
import type { ISSHSocketService } from '../ssh/ssh-socket.service';
import { DEFAULT_NETWORK_CONFIG } from '@termlnk/network';
import { SSHSessionStatus, SSHSocketStatus } from '@termlnk/rpc';
import { DEFAULT_TERMINAL_CONFIG } from '@termlnk/terminal';
import { BehaviorSubject, firstValueFrom, of, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SSHHostChainService } from '../ssh/ssh-host-chain.service';
import { SSHSessionService } from './ssh-session.service';

const FAKE_HOST = {
  id: 'host-1',
  type: 'host',
  label: 'test-host',
  addr: '127.0.0.1',
  port: 22,
  credential: { type: 'password', username: 'u', password: 'p' },
  settings: {},
};

function createFakeLogService(): ILogService {
  return {
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } as unknown as ILogService;
}

interface IFakeSocket {
  connect: ReturnType<typeof vi.fn>;
  exec: ReturnType<typeof vi.fn>;
  ready$: Subject<void>;
  error$: Subject<{ err?: Error }>;
  emitStatus(status: SSHSocketStatus): void;
}

function fake(socket: ISSHSocket): IFakeSocket {
  return socket as unknown as IFakeSocket;
}

function failSocket(socket: ISSHSocket, level: string): void {
  fake(socket).error$.next({ err: Object.assign(new Error('failed'), { level }) });
  fake(socket).emitStatus(SSHSocketStatus.CLOSED);
}

function createFakeSocket(id: string) {
  const status$ = new BehaviorSubject<SSHSocketStatus>(SSHSocketStatus.IDLE);
  return {
    id,
    get status() {
      return status$.getValue();
    },
    status$: status$.asObservable(),
    emitStatus: (status: SSHSocketStatus) => status$.next(status),
    connect$: new Subject<void>(),
    greeting$: new Subject<string>(),
    handshake$: new Subject<{ negotiated?: { serverHostKey?: string } }>(),
    ready$: new Subject<void>(),
    error$: new Subject<{ err?: Error }>(),
    timeout$: new Subject<void>(),
    end$: new Subject<void>(),
    close$: new Subject<void>(),
    keyboardInteractive$: new Subject<unknown>(),
    changePassword$: new Subject<unknown>(),
    banner$: new Subject<string>(),
    x11$: new Subject<unknown>(),
    connect: vi.fn(() => true),
    destroy: vi.fn(),
    shell: vi.fn(),
    exec: vi.fn(),
  } as unknown as ISSHSocket;
}

function createFailingChainHandle(error: Error): IHostChainHandle {
  return {
    hops: [],
    hopEvent$: new Subject(),
    progress$: new Subject(),
    ready: Promise.reject(error),
    respondKeyboardInteractive: vi.fn(),
    respondChangePassword: vi.fn(),
    dispose: vi.fn(),
  } as unknown as IHostChainHandle;
}

interface ITestBedOptions {
  chainHandle?: IHostChainHandle | null;
  connectConfigError?: Error;
  autoReconnect?: boolean;
}

function createTestBed(options: ITestBedOptions = {}) {
  const logService = createFakeLogService();
  const releaseSocket = vi.fn();
  const sockets: ISSHSocket[] = [];

  const sshSocketService = {
    createSocket: vi.fn((key: string) => {
      const socket = createFakeSocket(key);
      sockets.push(socket);
      return socket;
    }),
    releaseSocket,
    createConnectConfig: vi.fn(async () => {
      if (options.connectConfigError) {
        throw options.connectConfigError;
      }
      return { readyTimeout: 1000 };
    }),
    getMultiplexerKey: vi.fn(() => 'mux-key'),
  } as unknown as ISSHSocketService;

  const injector = {
    createInstance: (Ctor: any, ...args: unknown[]) => new Ctor(...args, sshSocketService, logService),
    get: () => null,
  } as unknown as Injector;

  const hostRepository = {
    getInfoById: vi.fn(async () => ({ ...FAKE_HOST })),
  } as unknown as HostRepository;

  const networkConfigService = {
    get: vi.fn(async () => DEFAULT_NETWORK_CONFIG.proxy),
  } as unknown as INetworkConfigService;

  const sshHostChainService = new SSHHostChainService(sshSocketService, hostRepository, logService);
  const startTunnel = vi.spyOn(sshHostChainService, 'startTunnel').mockResolvedValue(options.chainHandle ?? null);

  const notifyService = {
    notifySessionCreated: vi.fn(),
    notifySessionClosed: vi.fn(),
    notifySessionStatusChanged: vi.fn(),
  } as unknown as ITerminalSessionNotifyService;

  const commandBlockService = {
    attachSession: vi.fn(),
    detachSession: vi.fn(),
    interruptSession: vi.fn(),
  } as unknown as ICommandBlockService;

  const terminalConfigService = {
    get: vi.fn(async (field: 'shellIntegration' | 'identity') => DEFAULT_TERMINAL_CONFIG[field]),
    watch: () => of({ autoReconnect: options.autoReconnect ?? true }),
  } as unknown as ITerminalConfigService;

  const configService = {
    getConfig: () => ({ appVersion: '1.4.2' }),
  } as unknown as IConfigService;

  const service = new SSHSessionService(
    injector,
    hostRepository,
    networkConfigService,
    sshHostChainService,
    notifyService,
    commandBlockService,
    terminalConfigService,
    configService,
    { t: (key: string) => key } as unknown as LocaleService,
    logService,
    undefined as unknown as SnippetRepository
  );

  return { service, releaseSocket, sockets, startTunnel, hostRepository, sshSocketService, notifyService, commandBlockService };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('SSHSessionService session lifecycle', () => {
  it('rejects a duplicate client-provided sessionId instead of overwriting the live session', async () => {
    const { service } = createTestBed();

    const sessionId = await service.createSession('host-1', { sessionId: 's-dup' });
    expect(sessionId).toBe('s-dup');
    const live = service.getSession('s-dup');
    expect(live).toBeDefined();

    await expect(service.createSession('host-1', { sessionId: 's-dup' }))
      .rejects
      .toThrow('Session s-dup already exists');
    expect(service.getSession('s-dup')).toBe(live);

    service.dispose();
  });

  it('rolls back map entry and socket refcount when createConnectConfig throws', async () => {
    const { service, releaseSocket } = createTestBed({
      connectConfigError: new Error('credential resolve failed'),
    });

    await expect(service.createSession('host-1', { sessionId: 's-1' }))
      .rejects
      .toThrow('credential resolve failed');

    expect(service.getSession('s-1')).toBeUndefined();
    expect(releaseSocket).toHaveBeenCalledTimes(1);
    expect(releaseSocket).toHaveBeenCalledWith(expect.objectContaining({ id: 'mux-key' }));

    service.dispose();
  });

  it('does not double-release the socket when a chain failure is followed by a retry', async () => {
    const chainError = new Error('chain hop unreachable');
    const testBed = createTestBed({ chainHandle: createFailingChainHandle(chainError) });
    const { service, releaseSocket, startTunnel, sockets } = testBed;

    const sessionId = await service.createSession('host-1', { sessionId: 's-1' });
    await flushMicrotasks();

    expect(releaseSocket).toHaveBeenCalledTimes(1);

    // Retry without a chain: the old binding was already released, so the
    // retry path must not release it a second time.
    startTunnel.mockResolvedValue(null);
    await service.retrySession(sessionId, 'new-password');
    await flushMicrotasks();

    expect(releaseSocket).toHaveBeenCalledTimes(1);
    expect(sockets).toHaveLength(2);
    expect((sockets[1] as unknown as { connect: ReturnType<typeof vi.fn> }).connect).toHaveBeenCalledTimes(1);

    service.dispose();
  });

  it('keeps a failed session registered until it is closed', async () => {
    const { service, sockets, notifyService } = createTestBed();
    await service.createSession('host-1', { sessionId: 's-1' });

    failSocket(sockets[0], 'client-socket');

    expect(service.getSession('s-1')?.status).toBe(SSHSessionStatus.ERROR);
    expect(notifyService.notifySessionClosed).not.toHaveBeenCalled();

    await service.closeSession('s-1');
    expect(service.getSession('s-1')).toBeUndefined();
    expect(notifyService.notifySessionClosed).toHaveBeenCalledExactlyOnceWith({ sessionId: 's-1' });

    service.dispose();
  });

  it('retries a failed session on a new socket with the supplied password', async () => {
    const { service, sockets, sshSocketService, commandBlockService } = createTestBed();
    await service.createSession('host-1', { sessionId: 's-1' });
    const session = service.getSession('s-1')!;
    failSocket(sockets[0], 'client-authentication');
    expect(session.status).toBe(SSHSessionStatus.AUTH_FAILED);

    await service.retrySession('s-1', 'secret');

    expect(service.getSession('s-1')).toBe(session);
    expect(fake(sockets[1]).connect).toHaveBeenCalledTimes(1);
    expect(sshSocketService.createConnectConfig).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ password: 'secret' })
    );

    fake(sockets[1]).exec.mockResolvedValue({
      data$: new Subject(),
      error$: new Subject(),
      close$: new Subject(),
      exit$: new Subject(),
      close: vi.fn(),
      setWindow: vi.fn(),
    });
    fake(sockets[1]).ready$.next();
    await flushMicrotasks();
    expect(session.status).toBe(SSHSessionStatus.READY);
    expect(commandBlockService.attachSession).toHaveBeenCalledTimes(1);

    service.dispose();
  });

  it('reconnects with the password that was typed until the saved one changes', async () => {
    const { service, sockets, hostRepository, sshSocketService } = createTestBed();
    let saved = 'outdated';
    vi.mocked(hostRepository.getInfoById).mockImplementation(async () => ({
      ...FAKE_HOST,
      credential: { type: 'password', username: 'u', password: saved },
    }) as any);
    const lastPassword = () => vi.mocked(sshSocketService.createConnectConfig).mock.lastCall?.[1]?.password;
    await service.createSession('host-1', { sessionId: 's-1' });
    failSocket(sockets[0], 'client-authentication');

    await service.retrySession('s-1', 'typed');
    failSocket(sockets[1], 'client-socket');
    await service.retrySession('s-1', '');
    expect(lastPassword()).toBe('typed');

    failSocket(sockets.at(-1)!, 'client-authentication');
    await service.retrySession('s-1', '');
    expect(lastPassword()).toBe('outdated');

    saved = 'updated';
    failSocket(sockets.at(-1)!, 'client-socket');
    await service.retrySession('s-1', '');
    expect(lastPassword()).toBe('updated');

    service.dispose();
  });

  it('a retry that fails before connecting ends in ERROR and can be retried again', async () => {
    const { service, sockets, hostRepository } = createTestBed();
    await service.createSession('host-1', { sessionId: 's-1' });
    failSocket(sockets[0], 'client-socket');

    vi.mocked(hostRepository.getInfoById).mockResolvedValueOnce(null as never);
    await service.retrySession('s-1', '');
    expect(service.getSession('s-1')?.status).toBe(SSHSessionStatus.ERROR);
    expect(await firstValueFrom(service.getSession('s-1')!.error$)).toBe('Host host-1 not found');

    await service.retrySession('s-1', '');
    expect(fake(sockets[1]).connect).toHaveBeenCalledTimes(1);
    expect(await firstValueFrom(service.getSession('s-1')!.error$)).toBe('');

    service.dispose();
  });

  it('does not connect when the session is closed while a retry is resolving the host', async () => {
    const { service, sockets, releaseSocket } = createTestBed();
    await service.createSession('host-1', { sessionId: 's-1' });
    failSocket(sockets[0], 'client-socket');

    const retrying = service.retrySession('s-1', '');
    await service.closeSession('s-1');
    await retrying;

    expect(fake(sockets[1]).connect).not.toHaveBeenCalled();
    expect(releaseSocket).toHaveBeenLastCalledWith(sockets[1]);

    service.dispose();
  });

  it('closing a connecting session removes it from the map and releases its socket', async () => {
    const { service, releaseSocket } = createTestBed();

    const sessionId = await service.createSession('host-1', { sessionId: 's-1' });
    expect(service.getSession(sessionId)).toBeDefined();

    await service.closeSession(sessionId);

    expect(service.getSession(sessionId)).toBeUndefined();
    expect(releaseSocket).toHaveBeenCalledTimes(1);

    service.dispose();
  });
});

describe('SSHSessionService automatic reconnect', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function openShell(socket: ISSHSocket): Promise<void> {
    fake(socket).exec.mockResolvedValue({
      data$: new Subject(),
      error$: new Subject(),
      close$: new Subject(),
      exit$: new Subject(),
      close: vi.fn(),
      setWindow: vi.fn(),
      write: vi.fn(),
    });
    fake(socket).ready$.next();
    await vi.advanceTimersByTimeAsync(0);
  }

  async function createReadySession(options: ITestBedOptions = {}) {
    const testBed = createTestBed(options);
    await testBed.service.createSession('host-1', { sessionId: 's-1' });
    const session = testBed.service.getSession('s-1')!;
    await openShell(testBed.sockets[0]);
    expect(session.status).toBe(SSHSessionStatus.READY);
    return { ...testBed, session };
  }

  it('reconnects after the network breaks and marks both ends in the output', async () => {
    const { service, sockets, session } = await createReadySession();
    const output: string[] = [];
    session.data$.subscribe((data) => output.push(new TextDecoder().decode(data)));

    failSocket(sockets[0], 'client-timeout');
    expect(session.status).toBe(SSHSessionStatus.ERROR);
    expect(session.connectionLoss).toMatchObject({ cause: 'network', reconnect: { attempt: 1, maxAttempts: 6 } });
    expect(output.join('')).toContain('rpc-server.ssh-marker.lost-network');

    await vi.advanceTimersByTimeAsync(1_999);
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(2);

    await openShell(sockets[1]);
    expect(session.status).toBe(SSHSessionStatus.READY);
    expect(session.connectionLoss).toBeNull();
    expect(output.at(-1)).toContain('rpc-server.ssh-marker.reconnected');

    service.dispose();
  });

  it('backs off and gives up after the last attempt', async () => {
    const { service, sockets, session } = await createReadySession();
    failSocket(sockets[0], 'client-socket');

    for (const [index, seconds] of [2, 4, 8, 16, 32, 60].entries()) {
      expect(session.connectionLoss?.reconnect?.attempt).toBe(index + 1);
      await vi.advanceTimersByTimeAsync(seconds * 1_000);
      expect(sockets).toHaveLength(index + 2);
      failSocket(sockets[index + 1], 'client-socket');
    }

    expect(session.connectionLoss).toEqual({ cause: 'network', reconnect: null });
    await vi.advanceTimersByTimeAsync(600_000);
    expect(sockets).toHaveLength(7);

    service.dispose();
  });

  it('stops at rejected credentials instead of repeating them', async () => {
    const { service, sockets, session } = await createReadySession();
    failSocket(sockets[0], 'client-socket');
    await vi.advanceTimersByTimeAsync(2_000);
    failSocket(sockets[1], 'client-authentication');

    expect(session.status).toBe(SSHSessionStatus.AUTH_FAILED);
    expect(session.connectionLoss?.reconnect).toBeNull();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(sockets).toHaveLength(2);

    service.dispose();
  });

  it('stops when an attempt asks for something only a person can answer', async () => {
    const { service, sockets, session } = await createReadySession();
    failSocket(sockets[0], 'client-socket');
    await vi.advanceTimersByTimeAsync(2_000);
    void session.promptHostKey({ algorithm: 'ssh-ed25519', fingerprint: 'f', changed: true });
    failSocket(sockets[1], 'client-socket');

    expect(session.connectionLoss?.reconnect).toBeNull();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(sockets).toHaveLength(2);

    service.dispose();
  });

  it.each([
    ['the server disconnects', (socket: ISSHSocket) => fake(socket).emitStatus(SSHSocketStatus.CLOSED), {}],
    ['the setting is off', (socket: ISSHSocket) => failSocket(socket, 'client-socket'), { autoReconnect: false }],
  ])('leaves reconnecting to the user when %s', async (_, drop, options) => {
    const { service, sockets, session } = await createReadySession(options);
    drop(sockets[0]);

    expect(session.status).toBe(SSHSessionStatus.ERROR);
    expect(session.connectionLoss?.reconnect).toBeNull();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(sockets).toHaveLength(1);

    service.dispose();
  });

  it('never reconnects a session that was closed on purpose', async () => {
    const { service, sockets, session } = await createReadySession();
    failSocket(sockets[0], 'client-socket');
    await service.closeSession('s-1');

    expect(session.status).toBe(SSHSessionStatus.CLOSED);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(sockets).toHaveLength(1);

    service.dispose();
  });

  it('cancelling aborts the attempt in progress and keeps the session for a manual retry', async () => {
    const { service, sockets, session, releaseSocket } = await createReadySession();
    failSocket(sockets[0], 'client-socket');
    await vi.advanceTimersByTimeAsync(2_000);
    fake(sockets[1]).emitStatus(SSHSocketStatus.CONNECTING);
    expect(session.status).toBe(SSHSessionStatus.CONNECTING);

    service.cancelReconnect('s-1');
    expect(session.status).toBe(SSHSessionStatus.ERROR);
    expect(session.connectionLoss).toEqual({ cause: 'network', reconnect: null });
    expect(releaseSocket).toHaveBeenLastCalledWith(sockets[1]);

    await service.retrySession('s-1', '');
    await openShell(sockets[2]);
    expect(session.status).toBe(SSHSessionStatus.READY);

    service.dispose();
  });
});
