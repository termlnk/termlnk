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
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initTRPC } from '@trpc/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createWebServerTestBed } from './test-helpers';

function createTestBed(staticRoot?: string): IWebServerTestBed {
  return createWebServerTestBed('allow-all', { staticRoot });
}

function createMinimalRouter() {
  const t = initTRPC.context<{ injector: Injector }>().create();
  return t.router({
    greeting: t.procedure.query(() => ({ message: 'hello from web-server' })),
  });
}

describe('WebServerService', () => {
  let bed: IWebServerTestBed | null = null;

  afterEach(async () => {
    if (bed) {
      await bed.webServerService.stop();
      bed = null;
    }
  });

  it('refuses to start without a router (misuse — state stays stopped)', async () => {
    bed = createTestBed();
    await expect(bed.webServerService.start()).rejects.toThrow(/setRouter/);
    expect(bed.webServerService.getState().status).toBe('stopped');
  });

  it('handles tRPC query over HTTP', async () => {
    bed = createTestBed();
    bed.webServerService.setRouter(createMinimalRouter() as any);
    await bed.webServerService.start();

    expect(bed.webServerService.getState().status).toBe('running');

    const resp = await fetch(`${bed.origin}/trpc/greeting`);
    expect(resp.ok).toBe(true);
    const body: any = await resp.json();
    expect(body?.result?.data?.message ?? body?.message).toBe('hello from web-server');
  });

  it('serves static SPA from staticRoot', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'web-server-static-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>spa</title>');
    writeFileSync(join(dir, 'app.js'), 'console.log(1);');

    bed = createTestBed(dir);
    bed.webServerService.setRouter(createMinimalRouter() as any);
    await bed.webServerService.start();

    const resp = await fetch(`${bed.origin}/app.js`);
    expect(resp.status).toBe(200);
    expect(resp.headers.get('content-type')).toContain('javascript');
    const body = await resp.text();
    expect(body).toContain('console.log(1)');
  });

  it('falls back to index.html for unknown SPA history paths', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'web-server-fallback-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>spa</title>');

    bed = createTestBed(dir);
    bed.webServerService.setRouter(createMinimalRouter() as any);
    await bed.webServerService.start();

    const resp = await fetch(`${bed.origin}/some/spa/route`);
    expect(resp.status).toBe(200);
    expect(resp.headers.get('content-type')).toContain('text/html');
    const body = await resp.text();
    expect(body).toContain('spa');
  });

  it('does NOT fallback to index.html for missing assets with extension', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'web-server-noext-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>spa</title>');

    bed = createTestBed(dir);
    bed.webServerService.setRouter(createMinimalRouter() as any);
    await bed.webServerService.start();

    const resp = await fetch(`${bed.origin}/missing.png`);
    expect(resp.status).toBe(404);
  });

  it('rejects path-traversal attempts with 403', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'web-server-traversal-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>spa</title>');

    bed = createTestBed(dir);
    bed.webServerService.setRouter(createMinimalRouter() as any);
    await bed.webServerService.start();

    const resp = await fetch(`${bed.origin}/..%2F..%2Fetc%2Fpasswd`);
    expect(resp.status).toBe(403);
  });

  it('returns 404 when no staticRoot configured and no tRPC match', async () => {
    bed = createTestBed();
    bed.webServerService.setRouter(createMinimalRouter() as any);
    await bed.webServerService.start();

    const resp = await fetch(`${bed.origin}/some/random`);
    expect(resp.status).toBe(404);
  });

  it('mountRouteHandler handler runs before tRPC and SPA fallback', async () => {
    bed = createTestBed();
    bed.webServerService.setRouter(createMinimalRouter() as any);
    bed.webServerService.mountRouteHandler('/__termlnk-web', (_req, res) => {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/plain');
      res.end('not implemented');
      return true;
    });
    await bed.webServerService.start();

    const resp = await fetch(`${bed.origin}/__termlnk-web/login/init`);
    expect(resp.status).toBe(200);
    expect(await resp.text()).toBe('not implemented');
  });

  it('start is idempotent when already running', async () => {
    bed = createTestBed();
    bed.webServerService.setRouter(createMinimalRouter() as any);
    await bed.webServerService.start();
    await bed.webServerService.start();
    expect(bed.webServerService.getState().status).toBe('running');
  });

  it('stop transitions to stopped', async () => {
    bed = createTestBed();
    bed.webServerService.setRouter(createMinimalRouter() as any);
    await bed.webServerService.start();
    await bed.webServerService.stop();
    expect(bed.webServerService.getState().status).toBe('stopped');

    await bed.webServerService.stop();
    expect(bed.webServerService.getState().status).toBe('stopped');
  });
});
