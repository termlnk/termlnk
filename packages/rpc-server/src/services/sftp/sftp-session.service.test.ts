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

import type { ILogService, Injector } from '@termlnk/core';
import type { HostRepository } from '@termlnk/database';
import type { INetworkConfigService } from '@termlnk/network';
import type { ISSHHostChainService } from '../ssh/ssh-host-chain.service';
import type { ISSHSocketService } from '../ssh/ssh-socket.service';
import { EventEmitter } from 'node:events';
import { DEFAULT_NETWORK_CONFIG } from '@termlnk/network';
import { SFTPSessionStatus, SSHSocketStatus } from '@termlnk/rpc';
import { BehaviorSubject, NEVER, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SFTPSessionService } from './sftp-session.service';

const HOST = {
  id: 'host-1',
  type: 'host',
  label: 'test-host',
  addr: '127.0.0.1',
  port: 22,
  credential: { type: 'password', username: 'u', password: 'p' },
  settings: {},
};

function createFakeSocket() {
  const status$ = new BehaviorSubject<SSHSocketStatus>(SSHSocketStatus.IDLE);
  const ready$ = new Subject<void>();
  const error$ = new Subject<{ err: Error }>();
  const sftpWrapper = Object.assign(new EventEmitter(), { end: vi.fn() });
  return {
    id: 'mux-key',
    get status() {
      return status$.getValue();
    },
    status$,
    ready$,
    error$,
    connect$: NEVER,
    timeout$: NEVER,
    close$: NEVER,
    keyboardInteractive$: NEVER,
    changePassword$: NEVER,
    destroy: vi.fn(),
    sftp: vi.fn(async () => sftpWrapper),
    sftpWrapper,
    open() {
      status$.next(SSHSocketStatus.READY);
      ready$.next();
    },
    fail() {
      error$.next({ err: new Error('connect ECONNREFUSED') });
      status$.next(SSHSocketStatus.CLOSED);
    },
  };
}

function createTestBed() {
  const sockets: ReturnType<typeof createFakeSocket>[] = [];
  const connect = vi.fn(async () => null);
  const logService = { log: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } as unknown as ILogService;
  const releaseSocket = vi.fn();
  const injector = {
    createInstance: (Ctor: any, ...args: unknown[]) => new Ctor(...args, { releaseSocket } as unknown as ISSHSocketService, logService),
  } as unknown as Injector;
  const chainService = {
    acquireSocket: vi.fn(async () => {
      const socket = createFakeSocket();
      sockets.push(socket);
      return { socket, chain: null, connect, release: vi.fn() };
    }),
  } as unknown as ISSHHostChainService;

  const service = new SFTPSessionService(
    injector,
    { getInfoById: vi.fn(async () => ({ ...HOST })) } as unknown as HostRepository,
    { get: vi.fn(async () => DEFAULT_NETWORK_CONFIG.proxy) } as unknown as INetworkConfigService,
    chainService,
    logService
  );
  return { service, sockets, connect, releaseSocket };
}

describe('SFTPSessionService retry', () => {
  it('keeps a failed session and reaches READY on the next socket', async () => {
    const { service, sockets, releaseSocket } = createTestBed();
    const sessionId = await service.createSession('host-1');
    const session = service.getSession(sessionId)!;

    sockets[0].fail();
    expect(session.status).toBe(SFTPSessionStatus.ERROR);
    expect(releaseSocket).toHaveBeenCalledExactlyOnceWith(sockets[0]);

    await service.retrySession(sessionId, '');
    expect(service.getSession(sessionId)).toBe(session);
    sockets[1].open();
    await vi.waitFor(() => expect(session.status).toBe(SFTPSessionStatus.READY));

    service.dispose();
  });

  it('turns a dropped connection into a retryable failure', async () => {
    const { service, sockets } = createTestBed();
    const sessionId = await service.createSession('host-1');
    const session = service.getSession(sessionId)!;
    sockets[0].open();
    await vi.waitFor(() => expect(session.status).toBe(SFTPSessionStatus.READY));

    sockets[0].status$.next(SSHSocketStatus.CLOSED);

    expect(service.getSession(sessionId)).toBe(session);
    expect(session.status).toBe(SFTPSessionStatus.ERROR);

    service.dispose();
  });

  it('ignores the old channel closing after a retry', async () => {
    const { service, sockets } = createTestBed();
    const sessionId = await service.createSession('host-1');
    const session = service.getSession(sessionId)!;
    sockets[0].open();
    await vi.waitFor(() => expect(session.status).toBe(SFTPSessionStatus.READY));

    await service.retrySession(sessionId, '');
    sockets[0].sftpWrapper.emit('close');

    expect(service.getSession(sessionId)).toBe(session);
    expect(session.status).not.toBe(SFTPSessionStatus.CLOSED);

    service.dispose();
  });

  it('surfaces a rejected connect as ERROR', async () => {
    const { service, connect } = createTestBed();
    const sessionId = await service.createSession('host-1');

    connect.mockRejectedValueOnce(new Error('proxy unreachable'));
    await service.retrySession(sessionId, '');

    expect(service.getSession(sessionId)?.status).toBe(SFTPSessionStatus.ERROR);

    service.dispose();
  });

  it('removes a failed session once it is closed', async () => {
    const { service, sockets } = createTestBed();
    const sessionId = await service.createSession('host-1');
    sockets[0].fail();

    await service.closeSession(sessionId);

    expect(service.getSession(sessionId)).toBeUndefined();
  });
});
