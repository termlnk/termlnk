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
import type { IdentityRepository, KnownHostRepository, SshKeyRepository } from '@termlnk/database';
import type { ISSHSocket } from './ssh-socket';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SSHSocketService } from './ssh-socket.service';

const { sockets } = vi.hoisted(() => ({
  sockets: [] as Array<{ close$: Subject<void>; destroy: ReturnType<typeof vi.fn> }>,
}));

vi.mock('./ssh-socket', () => ({
  createSSHSocket: (id: string) => {
    const socket = { id, close$: new Subject<void>(), destroy: vi.fn() };
    sockets.push(socket);
    return socket as unknown as ISSHSocket;
  },
}));

function createService(): SSHSocketService {
  return new SSHSocketService(
    {} as ILogService,
    {} as SshKeyRepository,
    {} as IdentityRepository,
    {} as KnownHostRepository
  );
}

describe('SSHSocketService socket ownership', () => {
  beforeEach(() => {
    sockets.length = 0;
  });

  it('shares one socket per key and destroys it with the last reference', () => {
    const service = createService();
    const first = service.createSocket('key');
    const second = service.createSocket('key');
    expect(second).toBe(first);

    service.releaseSocket(first);
    expect(sockets[0].destroy).not.toHaveBeenCalled();
    service.releaseSocket(second);
    expect(sockets[0].destroy).toHaveBeenCalledTimes(1);
  });

  it('a late close of a replaced socket does not evict its successor', () => {
    const service = createService();
    service.releaseSocket(service.createSocket('key'));
    const next = service.createSocket('key');

    sockets[0].close$.next();

    expect(service.createSocket('key')).toBe(next);
  });

  it('a stale release does not destroy the successor socket', () => {
    const service = createService();
    const dead = service.createSocket('key');
    sockets[0].close$.next();
    service.createSocket('key');

    service.releaseSocket(dead);

    expect(sockets[1].destroy).not.toHaveBeenCalled();
  });
});
