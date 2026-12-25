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

import type { IWebRendererConfig } from '../controllers/config.schema';
import { ConfigService, DesktopLogService, IConfigService, ILogService, Injector, UpdateStatus } from '@termlnk/core';
import { DefaultFetchProvider, FetchHTTPImplementation, HTTPService, IFetchProvider, IHTTPImplementation } from '@termlnk/network';
import { firstValueFrom, skip, take } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WEB_RENDERER_PLUGIN_CONFIG_KEY } from '../controllers/config.schema';
import { WebUpdaterService } from '../services/updater/web-updater.service';

function createService(cfg: IWebRendererConfig): WebUpdaterService {
  const injector = new Injector();
  injector.add([IConfigService, { useClass: ConfigService }]);
  injector.add([ILogService, { useClass: DesktopLogService }]);
  injector.add([IFetchProvider, { useClass: DefaultFetchProvider }]);
  injector.add([IHTTPImplementation, { useClass: FetchHTTPImplementation }]);
  injector.add([HTTPService]);
  injector.get(IConfigService).setConfig(WEB_RENDERER_PLUGIN_CONFIG_KEY, cfg);
  return new WebUpdaterService(injector.get(IConfigService), injector.get(ILogService), injector.get(HTTPService));
}

describe('WebUpdaterService', () => {
  // Delays far beyond test runtime so the auto-check timer never fires.
  const baseConfig: IWebRendererConfig = {
    origin: '',
    updater: {
      repo: 'termlnk/termlnk',
      githubApiBase: 'https://api.example',
      initialDelayMs: 60_000_000,
      checkIntervalMs: 60_000_000,
      currentVersion: '0.0.1',
    },
  };

  let originalFetch: typeof fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('flips status to AVAILABLE when GitHub returns a newer release', async () => {
    globalThis.fetch = vi.fn(async () => new Response(
      JSON.stringify({
        tag_name: 'v0.1.0',
        body: '## Changes\n- foo',
        published_at: '2026-05-10T00:00:00Z',
      }),
      { status: 200 }
    )) as unknown as typeof fetch;

    const svc = createService(baseConfig);
    const info = await svc.checkForUpdates();
    expect(info?.version).toBe('0.1.0');
    expect(await svc.getStatus()).toBe(UpdateStatus.AVAILABLE);
    const lastInfo = await firstValueFrom(svc.updateInfo$);
    expect(lastInfo?.version).toBe('0.1.0');
    svc.dispose();
  });

  it('reports NOT_AVAILABLE when GitHub release matches the current version', async () => {
    globalThis.fetch = vi.fn(async () => new Response(
      JSON.stringify({ tag_name: 'v0.0.1' }),
      { status: 200 }
    )) as unknown as typeof fetch;

    const svc = createService(baseConfig);
    expect(await svc.checkForUpdates()).toBeNull();
    expect(await svc.getStatus()).toBe(UpdateStatus.NOT_AVAILABLE);
    svc.dispose();
  });

  it('skips drafts and prereleases', async () => {
    globalThis.fetch = vi.fn(async () => new Response(
      JSON.stringify({ tag_name: 'v9.9.9', prerelease: true }),
      { status: 200 }
    )) as unknown as typeof fetch;

    const svc = createService(baseConfig);
    expect(await svc.checkForUpdates()).toBeNull();
    expect(await svc.getStatus()).toBe(UpdateStatus.NOT_AVAILABLE);
    svc.dispose();
  });

  it('flips status to ERROR when GitHub responds non-2xx', async () => {
    globalThis.fetch = vi.fn(async () => new Response('rate limited', { status: 403 })) as unknown as typeof fetch;

    const svc = createService(baseConfig);
    const errorPromise = firstValueFrom(svc.error$);
    await expect(svc.checkForUpdates()).rejects.toThrow('403');
    expect(await svc.getStatus()).toBe(UpdateStatus.ERROR);
    const err = await errorPromise;
    expect(err.message).toContain('403');
    svc.dispose();
  });

  it('emits CHECKING before settling on a terminal status', async () => {
    let resolveFetch: (() => void) | undefined;
    const fetchGate = new Promise<void>((resolve) => {
      resolveFetch = resolve;
    });
    globalThis.fetch = vi.fn(async () => {
      await fetchGate;
      return new Response(JSON.stringify({ tag_name: 'v0.1.0' }), { status: 200 });
    }) as unknown as typeof fetch;

    const svc = createService(baseConfig);
    // Skip the IDLE replay so we capture the CHECKING transition.
    const checkingPromise = firstValueFrom(svc.status$.pipe(skip(1), take(1)));
    const checkPromise = svc.checkForUpdates();
    expect(await checkingPromise).toBe(UpdateStatus.CHECKING);
    resolveFetch!();
    await checkPromise;
    svc.dispose();
  });
});
