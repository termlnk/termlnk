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

import type { ILogService } from '@termlnk/core';
import type { HostRepository } from '@termlnk/database';
import type { IHost } from '@termlnk/terminal';
import type { Duplex } from 'node:stream';
import type { ConnectConfig } from 'ssh2';
import type { IHostChainHandle } from './ssh-host-chain.service';
import type { ISSHSocket } from './ssh-socket';
import type { ISSHSocketService } from './ssh-socket.service';
import { SSHSocketStatus } from '@termlnk/rpc';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SSHHostChainService } from './ssh-host-chain.service';

const HOST = { id: 'host-1', addr: '10.0.0.1', port: 22 } as IHost;

function createTestBed(chain: IHostChainHandle | null, socketStatus = SSHSocketStatus.IDLE) {
  const socket = { id: 'mux-key', status: socketStatus, connect: vi.fn(() => true) } as unknown as ISSHSocket;
  const sshSocketService = {
    createSocket: vi.fn(() => socket),
    releaseSocket: vi.fn(),
    createConnectConfig: vi.fn(async () => ({ readyTimeout: 1000 })),
    getMultiplexerKey: vi.fn(() => 'mux-key'),
  } as unknown as ISSHSocketService;
  const service = new SSHHostChainService(sshSocketService, {} as HostRepository, {} as ILogService);
  vi.spyOn(service, 'startTunnel').mockResolvedValue(chain);
  return { service, socket, sshSocketService };
}

function createChain(ready: Promise<Duplex>): IHostChainHandle {
  return { hops: [], hopEvent$: new Subject(), progress$: new Subject(), ready, dispose: vi.fn() } as unknown as IHostChainHandle;
}

describe('SSHHostChainService.acquireSocket', () => {
  it('connects through the chain tunnel once the chain is ready', async () => {
    const tunnel = {} as Duplex;
    const { service, socket, sshSocketService } = createTestBed(createChain(Promise.resolve(tunnel)));

    const handle = await service.acquireSocket(HOST);
    const config = await handle.connect({ password: 'pw' });

    expect(sshSocketService.createConnectConfig).toHaveBeenCalledWith(HOST, { password: 'pw', chainTunnel: tunnel });
    expect(socket.connect).toHaveBeenCalledWith(config);
  });

  it('skips the connect when a multiplexed peer already connected the socket', async () => {
    const { service, socket } = createTestBed(null, SSHSocketStatus.READY);

    const handle = await service.acquireSocket(HOST);

    expect(await handle.connect()).toBeNull();
    expect(socket.connect).not.toHaveBeenCalled();
  });

  it('skips the connect when cancelled while the chain was building', async () => {
    const { service, socket, sshSocketService } = createTestBed(createChain(Promise.resolve({} as Duplex)));

    const handle = await service.acquireSocket(HOST);

    expect(await handle.connect({ isCancelled: () => true })).toBeNull();
    expect(sshSocketService.createConnectConfig).not.toHaveBeenCalled();
    expect(socket.connect).not.toHaveBeenCalled();
  });

  it('does not connect when the owner leaves while the config is prepared', async () => {
    const { service, socket, sshSocketService } = createTestBed(null);
    const sock = { destroy: vi.fn() };
    let isCancelled = false;
    vi.mocked(sshSocketService.createConnectConfig).mockImplementation(async () => {
      isCancelled = true;
      return { sock } as unknown as ConnectConfig;
    });

    const handle = await service.acquireSocket(HOST);

    expect(await handle.connect({ isCancelled: () => isCancelled })).toBeNull();
    expect(socket.connect).not.toHaveBeenCalled();
    expect(sock.destroy).toHaveBeenCalledOnce();
  });

  it('drops its tunnel when a multiplexed peer connected the socket first', async () => {
    const { service, socket, sshSocketService } = createTestBed(null);
    const sock = { destroy: vi.fn() };
    vi.mocked(sshSocketService.createConnectConfig).mockResolvedValue({ sock } as unknown as ConnectConfig);
    vi.mocked(socket.connect).mockReturnValue(false);

    const handle = await service.acquireSocket(HOST);

    expect(await handle.connect()).toBeNull();
    expect(sock.destroy).toHaveBeenCalledOnce();
  });

  it('releases the socket and the chain exactly once', async () => {
    const chain = createChain(new Promise(() => {}));
    const { service, socket, sshSocketService } = createTestBed(chain);

    const handle = await service.acquireSocket(HOST);
    handle.release();
    handle.release();

    expect(sshSocketService.releaseSocket).toHaveBeenCalledTimes(1);
    expect(sshSocketService.releaseSocket).toHaveBeenCalledWith(socket);
    expect(chain.dispose).toHaveBeenCalledTimes(1);
  });
});
