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
import type { IExtensionHookInvocation } from '@termlnk/extension';
import { EXTENSION_HOOK_TIMEOUT_MS, ExtensionHookService } from '@termlnk/extension';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExtensionBridgeService } from './extension-bridge.service';

const log = { debug: vi.fn(), log: vi.fn(), warn: vi.fn(), error: vi.fn() } as unknown as ILogService;

type Listener = (invocation: IExtensionHookInvocation) => Record<string, unknown> | 'hang';

/** A renderer client hosting one hook listener per extension, answering over the bridge. */
async function host(bridge: ExtensionBridgeService, clientId: string, hook: string, listeners: Record<string, { priority: number; run: Listener }>) {
  const calls: string[] = [];
  bridge.connect(clientId).subscribe((request) => {
    if (request.type !== 'invoke') {
      return;
    }
    calls.push(request.ref.extensionId);
    const result = listeners[request.ref.extensionId].run(request.payload as IExtensionHookInvocation);
    if (result !== 'hang') {
      void bridge.respond(clientId, [
        { type: 'next', requestId: request.requestId, value: result },
        { type: 'complete', requestId: request.requestId },
      ]);
    }
  });
  await bridge.setContributions(clientId, Object.entries(listeners).map(([extensionId, { priority }]) => ({
    kind: 'hook',
    extensionId,
    id: hook,
    descriptor: { priority },
  })));
  return calls;
}

describe('ExtensionHookService over the bridge', () => {
  let bridge: ExtensionBridgeService;
  let hooks: ExtensionHookService;

  beforeEach(() => {
    bridge = new ExtensionBridgeService(log);
    hooks = new ExtensionHookService(bridge, log);
  });

  afterEach(() => {
    hooks.dispose();
    bridge.dispose();
    vi.useRealTimers();
  });

  it('only reports listeners for subscribed hooks', async () => {
    expect(hooks.hasListeners('chat.message.willSend')).toBe(false);
    await host(bridge, 'a', 'chat.message.willSend', { 'a.ext': { priority: 0, run: ({ output }) => output } });
    expect(hooks.hasListeners('chat.message.willSend')).toBe(true);
    expect(hooks.hasListeners('chat.message.didSend')).toBe(false);
  });

  it('chains output modifications in priority order', async () => {
    const calls = await host(bridge, 'a', 'chat.message.willSend', {
      'low.ext': { priority: 1, run: ({ output }) => ({ ...output, content: `${output.content as string}!` }) },
      'high.ext': { priority: 10, run: ({ input }) => ({ content: (input as { content: string }).content.toUpperCase() }) },
    });

    const output = await hooks.intercept('chat.message.willSend', { threadId: 't', content: 'hi', model: 'm', providerId: 'p' }, {});

    expect(calls).toEqual(['high.ext', 'low.ext']);
    expect(output).toEqual({ content: 'HI!' });
  });

  it('stops at the first listener that cancels', async () => {
    const calls = await host(bridge, 'a', 'app.willQuit', {
      'first.ext': { priority: 2, run: () => ({ cancel: true }) },
      'second.ext': { priority: 1, run: () => ({}) },
    });

    const output = await hooks.intercept('app.willQuit', {}, {});

    expect(output).toEqual({ cancel: true });
    expect(calls).toEqual(['first.ext']);
  });

  it('skips a listener that exceeds the timeout and keeps the previous output', async () => {
    vi.useFakeTimers();
    const calls = await host(bridge, 'a', 'tool.willExecute', {
      'slow.ext': { priority: 2, run: () => 'hang' },
      'fast.ext': { priority: 1, run: ({ output }) => ({ ...output, args: { safe: true } }) },
    });

    const pending = hooks.intercept('tool.willExecute', { tool: 't', args: {}, context: {} }, {});
    await vi.advanceTimersByTimeAsync(EXTENSION_HOOK_TIMEOUT_MS);

    expect(await pending).toEqual({ args: { safe: true } });
    expect(calls).toEqual(['slow.ext', 'fast.ext']);
  });

  it('notifies every listener without awaiting them', async () => {
    const calls = await host(bridge, 'a', 'terminal.session.didOpen', {
      'a.ext': { priority: 0, run: () => 'hang' },
      'b.ext': { priority: 0, run: () => ({}) },
    });

    hooks.notify('terminal.session.didOpen', { sessionId: 's', title: 'Local', type: 'local' });

    expect(calls.sort()).toEqual(['a.ext', 'b.ext']);
  });
});
