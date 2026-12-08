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
import type { IWebServerTestBed } from './test-helpers';
import { initTRPC } from '@trpc/server';
import { observable } from '@trpc/server/observable';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { TRPC_WS_PATH } from '../controllers/config.schema';
import { createWebServerTestBed } from './test-helpers';

function createSubscriptionRouter() {
  const t = initTRPC.context<{ injector: Injector }>().create();
  return t.router({
    countdown: t.procedure.subscription(() => {
      return observable<{ value: number }>((emit) => {
        let n = 0;
        const interval = setInterval(() => {
          n += 1;
          emit.next({ value: n });
          if (n >= 3) {
            emit.complete();
            clearInterval(interval);
          }
        }, 20);
        return () => clearInterval(interval);
      });
    }),
    greeting: t.procedure.query(() => ({ message: 'hello' })),
  });
}

async function collectSubscriptionEvents(
  url: string,
  procedurePath: string,
  timeoutMs = 5000
): Promise<{ started: boolean; data: any[]; stopped: boolean }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const data: any[] = [];
    let started = false;
    let stopped = false;
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error(`subscription timeout after ${timeoutMs}ms`));
    }, timeoutMs);

    ws.on('open', () => {
      ws.send(JSON.stringify({
        id: 1,
        jsonrpc: '2.0',
        method: 'subscription',
        params: { path: procedurePath, input: undefined },
      }));
    });

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.id !== 1) {
        return;
      }
      const type = msg.result?.type;
      if (type === 'started') {
        started = true;
      } else if (type === 'data') {
        data.push(msg.result.data);
      } else if (type === 'stopped') {
        stopped = true;
        clearTimeout(timer);
        ws.close();
        resolve({ started, data, stopped });
      }
    });

    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe('WebServerService tRPC WebSocket', () => {
  let bed: IWebServerTestBed | null = null;

  afterEach(async () => {
    if (bed) {
      await bed.webServerService.stop();
      bed = null;
    }
  });

  it('streams subscription events from started to stopped', { timeout: 10000 }, async () => {
    bed = createWebServerTestBed('allow-all');
    bed.webServerService.setRouter(createSubscriptionRouter() as any);
    await bed.webServerService.start();

    const result = await collectSubscriptionEvents(`ws://127.0.0.1:${bed.port}${TRPC_WS_PATH}`, 'countdown');
    expect(result.started).toBe(true);
    expect(result.stopped).toBe(true);
    expect(result.data.length).toBe(3);
    expect(result.data.map((d: any) => d.value)).toEqual([1, 2, 3]);
  });

  it('rejects WebSocket upgrade on unknown path', { timeout: 5000 }, async () => {
    bed = createWebServerTestBed('allow-all');
    bed.webServerService.setRouter(createSubscriptionRouter() as any);
    await bed.webServerService.start();

    // Unknown paths must be destroyed immediately so they cannot hold a TCP connection open.
    const ws = new WebSocket(`ws://127.0.0.1:${bed.port}/unknown-ws`);
    const closed = await new Promise<boolean>((resolve) => {
      ws.on('error', () => resolve(true));
      ws.on('open', () => resolve(false));
    });
    expect(closed).toBe(true);
    expect(ws.readyState).not.toBe(WebSocket.OPEN);
  });

  it('cleans up active WebSocket clients on stop()', { timeout: 10000 }, async () => {
    bed = createWebServerTestBed('allow-all');
    bed.webServerService.setRouter(createSubscriptionRouter() as any);
    await bed.webServerService.start();

    const ws = new WebSocket(`ws://127.0.0.1:${bed.port}${TRPC_WS_PATH}`);
    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => resolve());
      ws.on('error', reject);
    });
    expect(ws.readyState).toBe(WebSocket.OPEN);

    await bed.webServerService.stop();

    await new Promise<void>((resolve) => {
      if (ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        resolve();
        return;
      }
      ws.on('close', () => resolve());
    });
    expect(ws.readyState).toBe(WebSocket.CLOSED);
  });
});
