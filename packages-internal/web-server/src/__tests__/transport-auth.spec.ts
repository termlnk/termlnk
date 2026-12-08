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
import { TERMINAL_OUTPUT_WEB_SOCKET_PATH } from '@termlnk/terminal';
import { initTRPC } from '@trpc/server';
import { observable } from '@trpc/server/observable';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { TRPC_WS_PATH } from '../controllers/config.schema';
import { createWebServerTestBed } from './test-helpers';

const trpcWsUrl = (bed: IWebServerTestBed): string => `ws://127.0.0.1:${bed.port}${TRPC_WS_PATH}`;
const terminalOutputWsUrl = (bed: IWebServerTestBed): string => `ws://127.0.0.1:${bed.port}${TERMINAL_OUTPUT_WEB_SOCKET_PATH}`;

function createTestRouter() {
  const t = initTRPC.context<{ injector: Injector }>().create();
  return t.router({
    greeting: t.procedure.query(() => ({ message: 'authorized hello' })),
    countdown: t.procedure.subscription(() => observable<{ value: number }>((emit) => {
      let n = 0;
      const id = setInterval(() => {
        n += 1;
        emit.next({ value: n });
        if (n >= 2) {
          emit.complete();
          clearInterval(id);
        }
      }, 20);
      return () => clearInterval(id);
    })),
  });
}

describe('WebServerService cookie transport authentication', () => {
  let bed: IWebServerTestBed | null = null;

  afterEach(async () => {
    if (bed) {
      await bed.webServerService.stop();
      bed = null;
    }
  });

  it.each([
    ['no session cookie', {}],
    ['a wrong cookie', { cookie: 'termlnk-web-sid=stolen-or-stale' }],
  ])('rejects /trpc HTTP query with 401 given %s', { timeout: 10000 }, async (_label, headers) => {
    bed = createWebServerTestBed('cookie-required');
    bed.webServerService.setRouter(createTestRouter() as any);
    await bed.webServerService.start();

    const resp = await fetch(`${bed.origin}/trpc/greeting`, { headers });
    expect(resp.status).toBe(401);
  });

  it('lets /trpc HTTP query through with a valid session cookie', { timeout: 10000 }, async () => {
    bed = createWebServerTestBed('cookie-required');
    bed.webServerService.setRouter(createTestRouter() as any);
    await bed.webServerService.start();

    const resp = await fetch(`${bed.origin}/trpc/greeting`, {
      headers: { cookie: 'termlnk-web-sid=test-session' },
    });
    expect(resp.status).toBe(200);
    const body: any = await resp.json();
    expect(body?.result?.data?.message ?? body?.message).toBe('authorized hello');
  });

  it.each([
    ['tRPC subscription', trpcWsUrl],
    ['terminal output', terminalOutputWsUrl],
  ])('rejects %s WebSocket upgrade without a session cookie', { timeout: 10000 }, async (_label, url) => {
    bed = createWebServerTestBed('cookie-required');
    bed.webServerService.setRouter(createTestRouter() as any);
    await bed.webServerService.start();

    const ws = new WebSocket(url(bed));
    const opened = await new Promise<boolean>((resolve) => {
      ws.on('error', () => resolve(false));
      ws.on('open', () => resolve(true));
    });
    expect(opened).toBe(false);
    expect(ws.readyState).not.toBe(WebSocket.OPEN);
  });

  it('accepts WebSocket subscription upgrade when the cookie is valid', { timeout: 10000 }, async () => {
    bed = createWebServerTestBed('cookie-required');
    bed.webServerService.setRouter(createTestRouter() as any);
    await bed.webServerService.start();

    const ws = new WebSocket(trpcWsUrl(bed), { headers: { cookie: 'termlnk-web-sid=test-session' } });
    const opened = await new Promise<boolean>((resolve) => {
      ws.on('error', () => resolve(false));
      ws.on('open', () => resolve(true));
    });
    expect(opened).toBe(true);

    const messages = await new Promise<any[]>((resolve, reject) => {
      const seen: any[] = [];
      const timer = setTimeout(() => reject(new Error('subscription timeout')), 5000);
      ws.send(JSON.stringify({
        id: 1,
        jsonrpc: '2.0',
        method: 'subscription',
        params: { path: 'countdown', input: undefined },
      }));
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.id !== 1) {
          return;
        }
        seen.push(msg);
        if (msg.result?.type === 'stopped') {
          clearTimeout(timer);
          ws.close();
          resolve(seen);
        }
      });
    });

    const dataFrames = messages.filter((m) => m.result?.type === 'data');
    expect(dataFrames.map((m) => m.result.data.value)).toEqual([1, 2]);
  });

  it('accepts terminal output WebSocket upgrades with a valid session cookie', { timeout: 10000 }, async () => {
    bed = createWebServerTestBed('cookie-required');
    bed.webServerService.setRouter(createTestRouter() as any);
    await bed.webServerService.start();

    const ws = new WebSocket(terminalOutputWsUrl(bed), { headers: { cookie: 'termlnk-web-sid=test-session' } });
    const opened = await new Promise<boolean>((resolve) => {
      ws.on('error', () => resolve(false));
      ws.on('open', () => resolve(true));
    });

    expect(opened).toBe(true);
    ws.close(1000);
  });
});
