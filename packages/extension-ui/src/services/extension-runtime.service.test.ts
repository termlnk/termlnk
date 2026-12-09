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

import type { ExtensionContribution } from '@termlnk/extension';
import { ExtensionInvocationError, PermissionService } from '@termlnk/extension';
import { firstValueFrom, NEVER, toArray } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExtensionRuntimeService } from './extension-runtime.service';

const TOOL: ExtensionContribution = {
  kind: 'tool',
  extensionId: 'acme.tools',
  id: 'echo',
  descriptor: { description: 'Echo', inputSchema: { type: 'object' } },
};

describe('ExtensionRuntimeService', () => {
  let permissions: PermissionService;
  let runtime: ExtensionRuntimeService;

  beforeEach(() => {
    permissions = new PermissionService();
    permissions.declare('acme.tools', ['tools:register']);
    runtime = new ExtensionRuntimeService(permissions);
  });

  afterEach(() => {
    runtime.dispose();
    permissions.dispose();
    vi.useRealTimers();
  });

  it('runs handlers locally, including streamed results', async () => {
    runtime.register(TOOL, async function* () {
      yield 'a';
      yield 'b';
    });

    expect(await firstValueFrom(runtime.invoke(TOOL, {}).pipe(toArray()))).toEqual(['a', 'b']);
  });

  it('hides and refuses a contribution as soon as its permission is revoked', async () => {
    runtime.register(TOOL, async () => 'ok');
    expect(runtime.getContributions()).toEqual([TOOL]);

    permissions.setDecision('acme.tools', 'tools:register', 'denied');

    expect(runtime.getContributions()).toEqual([]);
    await expect(firstValueFrom(runtime.invoke(TOOL, {}))).rejects.toMatchObject({ code: 'denied' });

    permissions.setDecision('acme.tools', 'tools:register', 'granted');
    expect(runtime.getContributions()).toEqual([TOOL]);
  });

  it('aborts the handler when the invocation times out or is unsubscribed', async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    runtime.register(TOOL, (_payload, signal) => {
      signals.push(signal);
      return NEVER;
    });

    const timedOut = firstValueFrom(runtime.invoke(TOOL, {}, { timeoutMs: 100 }));
    const assertion = expect(timedOut).rejects.toBeInstanceOf(ExtensionInvocationError);
    await vi.advanceTimersByTimeAsync(100);
    await assertion;
    expect(signals[0].aborted).toBe(true);

    runtime.invoke(TOOL, {}).subscribe().unsubscribe();
    expect(signals[1].aborted).toBe(true);
  });

  it('keeps a newer registration when a stale disposable runs', () => {
    const first = runtime.register(TOOL, async () => 'first');
    runtime.register(TOOL, async () => 'second');
    first.dispose();
    expect(runtime.getContributions()).toEqual([TOOL]);
  });
});
