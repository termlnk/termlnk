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

import type { HostRepository } from '@termlnk/database';
import type { ISSHConnectionLoss, ISSHSessionService, SSHSessionEvent } from '@termlnk/rpc';
import { SSHSessionStatus } from '@termlnk/rpc';
import { BehaviorSubject, ReplaySubject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SSHToolService } from './ssh-tool.service';

const SCHEDULED: ISSHConnectionLoss = { cause: 'network', reconnect: { attempt: 1, maxAttempts: 6, startsAt: 0 } };

function createHarness(status: SSHSessionStatus, loss: ISSHConnectionLoss | null = null) {
  const status$ = new BehaviorSubject(status);
  const event$ = new ReplaySubject<SSHSessionEvent>();
  const session = {
    status$,
    event$,
    error$: new BehaviorSubject('refused'),
    connectionLoss: loss,
    get status() {
      return status$.getValue();
    },
  };
  const retrySession = vi.fn(async () => status$.next(SSHSessionStatus.CONNECTING));
  const service = new SSHToolService(
    {} as HostRepository,
    { getSession: () => session, retrySession } as unknown as ISSHSessionService
  );
  return { service, session, status$, event$, retrySession };
}

describe('SSHToolService reconnectSession', () => {
  it('returns immediately when the session is connected', async () => {
    const { service, retrySession } = createHarness(SSHSessionStatus.READY);
    expect(await service.reconnectSession('s-1', 1000)).toEqual({ status: 'ready' });
    expect(retrySession).not.toHaveBeenCalled();
  });

  it('waits through failed attempts while an automatic reconnect is scheduled', async () => {
    const { service, status$ } = createHarness(SSHSessionStatus.ERROR, SCHEDULED);
    const result = service.reconnectSession('s-1', 5000);
    status$.next(SSHSessionStatus.ERROR);
    status$.next(SSHSessionStatus.CONNECTING);
    status$.next(SSHSessionStatus.READY);
    expect(await result).toMatchObject({ status: 'ready' });
  });

  it('reports why a single attempt failed', async () => {
    const { service, status$ } = createHarness(SSHSessionStatus.ERROR);
    const result = service.reconnectSession('s-1', 5000);
    status$.next(SSHSessionStatus.ERROR);
    expect(await result).toEqual({ status: 'error', needsUser: false, error: 'refused' });
  });

  it('hands over to the user on a new prompt but ignores replayed ones', async () => {
    const { service, event$ } = createHarness(SSHSessionStatus.ERROR);
    const prompt: SSHSessionEvent = { type: 'host_key_verify', algorithm: 'a', fingerprint: 'f', changed: false };
    event$.next(prompt);
    let isSettled = false;
    const result = service.reconnectSession('s-1', 5000).finally(() => {
      isSettled = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(isSettled).toBe(false);

    event$.next(prompt);
    expect(await result).toMatchObject({ status: 'connecting', needsUser: true });
  });
});
