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

import type { IAgentToolPermissionRequest, IAgentToolPermissionService } from '@termlnk/agent';
import type { ITerminalSessionNotifyService } from '@termlnk/rpc';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { TerminalApprovalController } from './terminal-approval.controller';

function createHarness() {
  const sessionStatusChanged$ = new Subject<{ sessionId: string; status: string }>();
  const sessionClosed$ = new Subject<{ sessionId: string }>();
  const revoke = vi.fn<IAgentToolPermissionService['revoke']>();
  const controller = new TerminalApprovalController(
    { sessionStatusChanged$, sessionClosed$ } as unknown as ITerminalSessionNotifyService,
    { revoke } as unknown as IAgentToolPermissionService
  );
  return { controller, sessionStatusChanged$, sessionClosed$, revoke };
}

const request = (sessionId: string, toolCategory = 'terminal') => ({ toolCategory, input: { sessionId } }) as unknown as IAgentToolPermissionRequest;

describe('TerminalApprovalController', () => {
  it('revokes only the approvals of the session that lost its shell', () => {
    const { controller, sessionStatusChanged$, revoke } = createHarness();
    sessionStatusChanged$.next({ sessionId: 's-1', status: 'ready' });
    sessionStatusChanged$.next({ sessionId: 's-1', status: 'error' });

    expect(revoke).toHaveBeenCalledTimes(1);
    const matches = revoke.mock.calls[0][0];
    expect(matches(request('s-1'))).toBe(true);
    expect(matches(request('s-2'))).toBe(false);
    expect(matches(request('s-1', 'file'))).toBe(false);
    controller.dispose();
  });

  it('keeps requests made while reconnecting', () => {
    const { controller, sessionStatusChanged$, revoke } = createHarness();
    for (const status of ['ready', 'error', 'connecting', 'error', 'connecting']) {
      sessionStatusChanged$.next({ sessionId: 's-1', status });
    }
    expect(revoke).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('revokes when a connected session is closed', () => {
    const { controller, sessionStatusChanged$, sessionClosed$, revoke } = createHarness();
    sessionStatusChanged$.next({ sessionId: 's-1', status: 'ready' });
    sessionClosed$.next({ sessionId: 's-1' });
    expect(revoke).toHaveBeenCalledTimes(1);
    controller.dispose();
  });
});
