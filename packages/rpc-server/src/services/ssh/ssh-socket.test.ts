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

import type { EventEmitter } from 'node:events';
import { SSHSocketStatus } from '@termlnk/rpc';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSSHSocket } from './ssh-socket';

const { state } = vi.hoisted(() => ({
  state: {
    lastClient: null as EventEmitter | null,
  },
}));

vi.mock('ssh2', async () => {
  const { EventEmitter } = await import('node:events');

  class MockClient extends EventEmitter {
    connect(): void {}
    end(): void {}
    destroy(): void {
      this.emit('close');
    }

    exec(): void {}
    shell(): void {}
    forwardIn(): void {}
    unforwardIn(): void {}
    forwardOut(): void {}
    sftp(): void {}
    subsys(): void {}
    setNoDelay(): void {}

    constructor() {
      super();
      state.lastClient = this;
    }
  }

  return {
    Client: MockClient,
  };
});

describe('createSSHSocket', () => {
  beforeEach(() => {
    state.lastClient = null;
  });

  it('should track connection state without lifecycle subscribers', () => {
    const socket = createSSHSocket('socket-1');
    const client = state.lastClient!;

    socket.connect({});
    expect(socket.status).toBe(SSHSocketStatus.CONNECTING);

    client.emit('connect');
    expect(socket.status).toBe(SSHSocketStatus.CONNECTED);

    client.emit('ready');
    expect(socket.status).toBe(SSHSocketStatus.READY);

    const onComplete = vi.fn();
    socket.greeting$.subscribe({ complete: onComplete });
    socket.destroy();

    expect(socket.status).toBe(SSHSocketStatus.CLOSED);
    expect(onComplete).toHaveBeenCalledOnce();
    expect(client.listenerCount('greeting')).toBe(0);
  });

  it('connects once and never after it was destroyed', () => {
    const socket = createSSHSocket('socket-once');
    expect(socket.connect({})).toBe(true);
    expect(socket.connect({})).toBe(false);

    const released = createSSHSocket('socket-released');
    released.destroy();
    expect(released.connect({})).toBe(false);
  });

  it('should handle SSH errors after the last error subscriber unsubscribes', () => {
    const socket = createSSHSocket('socket-2');
    const onError = vi.fn();
    const subscription = socket.error$.subscribe(onError);
    const client = state.lastClient!;
    const err = new Error('Connection lost before handshake');

    client.emit('error', err);
    expect(onError).toHaveBeenCalledWith({ err });

    subscription.unsubscribe();

    expect(() => client.emit('error', err)).not.toThrow();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('should complete error$ on disposal and handle late SSH errors', () => {
    const socket = createSSHSocket('socket-3');
    const onError = vi.fn();
    const onComplete = vi.fn();
    socket.error$.subscribe({ next: onError, complete: onComplete });
    const client = state.lastClient!;

    socket.dispose();

    expect(onComplete).toHaveBeenCalledOnce();
    expect(() => client.emit('error', new Error('Connection lost before handshake'))).not.toThrow();
    expect(onError).not.toHaveBeenCalled();
  });
});
