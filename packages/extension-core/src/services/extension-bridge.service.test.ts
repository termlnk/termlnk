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
import type { ExtensionBridgeRequest, ExtensionContribution, IExtensionContributionRef } from '@termlnk/extension';
import type { Subscription } from 'rxjs';
import { ExtensionInvocationError } from '@termlnk/extension';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExtensionBridgeService } from './extension-bridge.service';

const log = { debug: vi.fn(), log: vi.fn(), warn: vi.fn(), error: vi.fn() } as unknown as ILogService;

const TOOL: ExtensionContribution = {
  kind: 'tool',
  extensionId: 'acme.tools',
  id: 'echo',
  descriptor: { description: 'Echo', inputSchema: { type: 'object' } },
};
const TOOL_REF: IExtensionContributionRef = { kind: 'tool', extensionId: 'acme.tools', id: 'echo' };

interface IClient {
  readonly requests: ExtensionBridgeRequest[];
  readonly subscription: Subscription;
  lastInvoke(): Extract<ExtensionBridgeRequest, { type: 'invoke' }>;
}

function connect(bridge: ExtensionBridgeService, clientId: string): IClient {
  const requests: ExtensionBridgeRequest[] = [];
  const subscription = bridge.connect(clientId).subscribe((request) => requests.push(request));
  return {
    requests,
    subscription,
    lastInvoke: () => requests.filter((r) => r.type === 'invoke').at(-1) as Extract<ExtensionBridgeRequest, { type: 'invoke' }>,
  };
}

function collect(bridge: ExtensionBridgeService, options?: { timeoutMs?: number }) {
  const values: unknown[] = [];
  const state: { completed: boolean; error: unknown } = { completed: false, error: null };
  const subscription = bridge.invoke(TOOL_REF, { args: { text: 'hi' } }, options).subscribe({
    next: (value) => values.push(value),
    error: (err) => {
      state.error = err;
    },
    complete: () => {
      state.completed = true;
    },
  });
  return { values, state, subscription };
}

describe('ExtensionBridgeService', () => {
  let bridge: ExtensionBridgeService;

  beforeEach(() => {
    bridge = new ExtensionBridgeService(log);
  });

  afterEach(() => {
    bridge.dispose();
    vi.useRealTimers();
  });

  it('greets a client with ready and publishes its contributions', async () => {
    const client = connect(bridge, 'a');
    expect(client.requests).toEqual([{ type: 'ready' }]);

    await bridge.setContributions('a', [TOOL]);
    expect(bridge.getContributions()).toEqual([TOOL]);

    await expect(bridge.setContributions('unknown', [TOOL])).rejects.toThrow('not connected');
  });

  it('routes an invocation to the client and streams its responses back', async () => {
    const client = connect(bridge, 'a');
    await bridge.setContributions('a', [TOOL]);

    const call = collect(bridge);
    const invoke = client.lastInvoke();
    expect(invoke).toMatchObject({ ref: TOOL_REF, payload: { args: { text: 'hi' } } });

    await bridge.respond('a', [
      { type: 'next', requestId: invoke.requestId, value: 'part-1' },
      { type: 'next', requestId: invoke.requestId, value: 'part-2' },
      { type: 'complete', requestId: invoke.requestId },
    ]);

    expect(call.values).toEqual(['part-1', 'part-2']);
    expect(call.state.completed).toBe(true);
  });

  it('surfaces client errors with their code and ignores responses from other clients', async () => {
    const client = connect(bridge, 'a');
    connect(bridge, 'b');
    await bridge.setContributions('a', [TOOL]);

    const call = collect(bridge);
    const { requestId } = client.lastInvoke();
    await bridge.respond('b', [{ type: 'complete', requestId }]);
    expect(call.state.completed).toBe(false);

    await bridge.respond('a', [{ type: 'error', requestId, code: 'denied', message: 'revoked' }]);
    expect(call.state.error).toBeInstanceOf(ExtensionInvocationError);
    expect((call.state.error as ExtensionInvocationError).code).toBe('denied');
  });

  it('fails with not-found when no client provides the contribution', () => {
    connect(bridge, 'a');
    const call = collect(bridge);
    expect((call.state.error as ExtensionInvocationError).code).toBe('not-found');
  });

  it('times out, cancels on the client and drops late responses', async () => {
    vi.useFakeTimers();
    const client = connect(bridge, 'a');
    await bridge.setContributions('a', [TOOL]);

    const call = collect(bridge, { timeoutMs: 1000 });
    const { requestId } = client.lastInvoke();
    vi.advanceTimersByTime(1000);

    expect((call.state.error as ExtensionInvocationError).code).toBe('timeout');
    expect(client.requests.at(-1)).toEqual({ type: 'cancel', requestId });

    await bridge.respond('a', [{ type: 'next', requestId, value: 'late' }]);
    expect(call.values).toEqual([]);
  });

  it('sends cancel when the caller unsubscribes', async () => {
    const client = connect(bridge, 'a');
    await bridge.setContributions('a', [TOOL]);

    const call = collect(bridge);
    const { requestId } = client.lastInvoke();
    call.subscription.unsubscribe();

    expect(client.requests.at(-1)).toEqual({ type: 'cancel', requestId });
  });

  it('rejects pending calls and drops contributions when the client disconnects', async () => {
    const client = connect(bridge, 'a');
    await bridge.setContributions('a', [TOOL]);

    const call = collect(bridge);
    client.subscription.unsubscribe();

    expect((call.state.error as ExtensionInvocationError).code).toBe('disconnected');
    expect(bridge.getContributions()).toEqual([]);
  });

  it('fails over to the next client that provides the extension', async () => {
    const a = connect(bridge, 'a');
    const b = connect(bridge, 'b');
    await bridge.setContributions('b', [TOOL]);
    await bridge.setContributions('a', [TOOL]);

    collect(bridge);
    expect(b.lastInvoke()).toBeDefined();
    expect(a.lastInvoke()).toBeUndefined();

    b.subscription.unsubscribe();
    expect(bridge.getContributions()).toEqual([TOOL]);

    collect(bridge);
    expect(a.lastInvoke()).toBeDefined();
  });

  it('replaces the session when a client reconnects with the same id', async () => {
    const first = connect(bridge, 'a');
    await bridge.setContributions('a', [TOOL]);
    const call = collect(bridge);

    const second = connect(bridge, 'a');
    expect(first.subscription.closed).toBe(true);
    expect((call.state.error as ExtensionInvocationError).code).toBe('disconnected');
    expect(second.requests).toEqual([{ type: 'ready' }]);
    expect(bridge.getContributions()).toEqual([]);
  });
});
