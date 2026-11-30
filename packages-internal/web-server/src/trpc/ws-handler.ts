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
import type { IRPCContext } from '@termlnk/rpc';
import type { Buffer } from 'node:buffer';
import type { IncomingMessage } from 'node:http';
import type { Socket } from 'node:net';
import type { AnyRouter } from './types';
import { TRPCError } from '@trpc/server';
import { applyWSSHandler } from '@trpc/server/adapters/ws';
import { WebSocketServer } from 'ws';

export interface ICreateTRPCWSHandlerOptions {
  readonly router: AnyRouter;
  readonly injector: Injector;
  /** Defaults to 30s ping / 5s pong-wait; NAT / proxies commonly drop idle TCP at 60s. */
  readonly keepAlive?: { pingMs?: number; pongWaitMs?: number };
  /** Returning `false` rejects the upgrade before a WebSocket connection is established. */
  readonly authenticate?: (req: IncomingMessage) => boolean;
}

export interface ITRPCWSHandlerHandle {
  /** Caller already filtered by URL. */
  handleUpgrade(req: IncomingMessage, socket: Socket, head: Buffer): void;
  broadcastReconnect(): void;
  close(): Promise<void>;
}

// Does not subscribe to server.upgrade itself so multiple WS subsystems can share
// one port without racing upgrade listeners.
export function createTRPCWSHandler(
  opts: ICreateTRPCWSHandlerOptions
): ITRPCWSHandlerHandle {
  const wss = new WebSocketServer({ noServer: true });

  const trpcHandle = applyWSSHandler({
    wss,
    router: opts.router,
    keepAlive: {
      enabled: true,
      pingMs: opts.keepAlive?.pingMs ?? 30_000,
      pongWaitMs: opts.keepAlive?.pongWaitMs ?? 5_000,
    },
    createContext: async ({ req }): Promise<IRPCContext> => {
      // Defense in depth in case a caller bypasses handleUpgrade's gate.
      if (opts.authenticate && req && !opts.authenticate(req)) {
        throw new TRPCError({ code: 'UNAUTHORIZED' });
      }
      return { injector: opts.injector };
    },
  });

  return {
    handleUpgrade: (req, socket, head) => {
      if (opts.authenticate && !opts.authenticate(req)) {
        // Write a 401 so the client sees a deterministic rejection instead of ECONNRESET.
        try {
          socket.write(
            'HTTP/1.1 401 Unauthorized\r\n'
            + 'Connection: close\r\n'
            + 'Content-Length: 0\r\n'
            + '\r\n'
          );
        } finally {
          socket.destroy();
        }
        return;
      }
      wss.handleUpgrade(req, socket, head, (client) => {
        wss.emit('connection', client, req);
      });
    },
    broadcastReconnect: () => trpcHandle.broadcastReconnectNotification(),
    close: async () => {
      for (const client of wss.clients) {
        client.terminate();
      }
      await new Promise<void>((resolve) => {
        wss.close(() => resolve());
      });
    },
  };
}
