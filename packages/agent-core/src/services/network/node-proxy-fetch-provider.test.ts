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

import type { INetworkConfigService, INetworkProxyConfig } from '@termlnk/network';
import { DEFAULT_NETWORK_CONFIG } from '@termlnk/network';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NodeProxyFetchProvider } from './node-proxy-fetch-provider';

const mocks = vi.hoisted(() => {
  const handles: Array<{ fetch: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> }> = [];
  const createProxyFetch = vi.fn(() => {
    const handle = { fetch: vi.fn(), close: vi.fn(() => Promise.resolve()) };
    handles.push(handle);
    return handle;
  });
  return { handles, createProxyFetch };
});

vi.mock('../mcp/proxy-fetch', async (importOriginal) => ({
  ...await importOriginal<typeof import('../mcp/proxy-fetch')>(),
  createProxyFetch: mocks.createProxyFetch,
}));

const noopLog = {
  debug: () => {},
  log: () => {},
  warn: () => {},
  error: () => {},
  setLogLevel: () => {},
};

function makeProxy(overrides: Partial<INetworkProxyConfig> = {}): INetworkProxyConfig {
  return {
    ...DEFAULT_NETWORK_CONFIG.proxy,
    enabled: true,
    type: 'http',
    host: '127.0.0.1',
    port: 8080,
    ...overrides,
  };
}

function makeConfigStub(initialProxy: INetworkProxyConfig) {
  const proxy$ = new BehaviorSubject(initialProxy);
  const service = { watch: () => proxy$.asObservable() } as unknown as INetworkConfigService;
  return { proxy$, service };
}

describe('NodeProxyFetchProvider dispatcher lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.handles.length = 0;
    mocks.createProxyFetch.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('closes the previous dispatcher when the proxy config changes', async () => {
    const { proxy$, service } = makeConfigStub(makeProxy());
    const provider = new NodeProxyFetchProvider(service, noopLog as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.handles.length).toBe(1);

    proxy$.next(makeProxy({ port: 9090 }));
    await vi.advanceTimersByTimeAsync(250);

    expect(mocks.handles.length).toBe(2);
    expect(mocks.handles[0]!.close).toHaveBeenCalledTimes(1);
    expect(mocks.handles[1]!.close).not.toHaveBeenCalled();

    provider.dispose();
  });

  it('reuses the dispatcher when the proxy config is unchanged', async () => {
    const { proxy$, service } = makeConfigStub(makeProxy());
    const provider = new NodeProxyFetchProvider(service, noopLog as never);
    await vi.advanceTimersByTimeAsync(0);

    proxy$.next(makeProxy());
    await vi.advanceTimersByTimeAsync(250);

    expect(mocks.handles.length).toBe(1);
    expect(mocks.handles[0]!.close).not.toHaveBeenCalled();

    provider.dispose();
  });

  it('closes the dispatcher when the proxy is disabled', async () => {
    const { proxy$, service } = makeConfigStub(makeProxy());
    const provider = new NodeProxyFetchProvider(service, noopLog as never);
    await vi.advanceTimersByTimeAsync(0);

    proxy$.next(makeProxy({ enabled: false }));
    await vi.advanceTimersByTimeAsync(250);

    expect(mocks.handles.length).toBe(1);
    expect(mocks.handles[0]!.close).toHaveBeenCalledTimes(1);

    provider.dispose();
  });

  it('closes the last dispatcher on dispose', async () => {
    const { service } = makeConfigStub(makeProxy());
    const provider = new NodeProxyFetchProvider(service, noopLog as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.handles.length).toBe(1);

    provider.dispose();

    expect(mocks.handles[0]!.close).toHaveBeenCalledTimes(1);
  });
});
