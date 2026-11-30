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

import type { ITokenManager } from '@termlnk/auth';
import type { ILogService } from '@termlnk/core';
import type { ICollabInviteTransportService } from '@termlnk/shared-terminal';
import { HttpRequestError } from '@termlnk/auth';
import { ConfigService } from '@termlnk/core';
import { SHARED_TERMINAL_ANONYMOUS_JOIN_UNAVAILABLE_ERROR_CODE, SHARED_TERMINAL_INVITE_NOT_ACTIVE_ERROR_CODE, SharedTerminalRole } from '@termlnk/shared-terminal';
import { firstValueFrom, toArray } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SharedTerminalCryptoService } from '../services/crypto.service';
import { FrameCodecService } from '../services/frame-codec.service';
import { RemoteSessionService } from '../services/remote-session.service';

class FakeLogService implements ILogService {
  debug = vi.fn();
  info = vi.fn();
  warn = vi.fn();
  error = vi.fn();
  log = vi.fn();
  deprecate = vi.fn();
  setLogLevel = vi.fn();
}

function makeService(inviteTransport?: ICollabInviteTransportService, accessToken: string | null = 'token'): RemoteSessionService {
  const crypto = new SharedTerminalCryptoService();
  const codec = new FrameCodecService(crypto);
  const log = new FakeLogService();
  const config = new ConfigService();
  config.setConfig('shared-terminal.config', { relayBaseUrl: 'wss://relay.example.test' });
  const tokenManager: ITokenManager = {
    getAccessToken: async () => accessToken,
    setTokens: vi.fn(),
    clear: vi.fn(),
    peekCached: vi.fn(() => null),
  };
  return new RemoteSessionService(log, config, crypto, codec, tokenManager, inviteTransport);
}

function makeInviteUrl(): string {
  const crypto = new SharedTerminalCryptoService();
  const daemon = crypto.generateKeypair();
  const eph = crypto.generateKeypair();
  const capability = {
    v: 1,
    sid: 'shared-session-1',
    role: SharedTerminalRole.CoPilot,
    exp: Date.now() + 60_000,
    nonce: 'nonce',
    daemonPub: bytesToBase64Url(daemon.publicKey),
  };
  const fragment = encodeURIComponent(JSON.stringify({
    ephPriv: bytesToBase64Url(eph.secretKey),
    capability,
  }));
  return `termlnk://invite/invite-1#${fragment}`;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeInviteTransport(claim: ICollabInviteTransportService['claim']): ICollabInviteTransportService {
  return {
    pushCreate: vi.fn(),
    pushRevoke: vi.fn(),
    list: vi.fn(async () => []),
    claim,
  };
}

function claimRejectingWith(status: number, statusText: string, body: string): ICollabInviteTransportService['claim'] {
  return vi.fn(async () => {
    throw new HttpRequestError('POST /collab/invite/invite-1/claim', status, statusText, body);
  });
}

const INVITE_NOT_ACTIVE_BODY = '{"error":{"code":"invite_not_active","message":"invite is consumed"}}';

describe('RemoteSessionService (multi-session contract)', () => {
  it('data$/status$/event$/error$/connectionId$/driverId$ return EMPTY for unknown sessionIds', async () => {
    const svc = makeService();
    // EMPTY completes immediately so toArray resolves; a still-open subject would hang.
    expect(await firstValueFrom(svc.data$('unknown').pipe(toArray()))).toEqual([]);
    expect(await firstValueFrom(svc.status$('unknown').pipe(toArray()))).toEqual([]);
    expect(await firstValueFrom(svc.event$('unknown').pipe(toArray()))).toEqual([]);
    expect(await firstValueFrom(svc.error$('unknown').pipe(toArray()))).toEqual([]);
    expect(await firstValueFrom(svc.connectionId$('unknown').pipe(toArray()))).toEqual([]);
    expect(await firstValueFrom(svc.driverId$('unknown').pipe(toArray()))).toEqual([]);
    svc.dispose();
  });

  it('write/sendControl/closeSession on unknown sessionIds is a silent no-op', async () => {
    const svc = makeService();
    await expect(svc.write('unknown', new Uint8Array([1, 2, 3]))).resolves.toBeUndefined();
    await expect(svc.sendControl('unknown', { type: 'heartbeat' })).resolves.toBeUndefined();
    await expect(svc.closeSession('unknown')).resolves.toBeUndefined();
    svc.dispose();
  });

  it.each([
    {
      name: 'inactive invite claim (signed in)',
      accessToken: 'token',
      claim: () => claimRejectingWith(410, 'Gone', INVITE_NOT_ACTIVE_BODY),
      expected: SHARED_TERMINAL_INVITE_NOT_ACTIVE_ERROR_CODE,
    },
    {
      name: 'anonymous join refused as policy (503 anonymous_join_unavailable)',
      accessToken: null,
      claim: () => claimRejectingWith(
        503,
        'Service Unavailable',
        '{"error":{"code":"anonymous_join_unavailable","message":"relay-claim token secret is not configured"}}'
      ),
      expected: SHARED_TERMINAL_ANONYMOUS_JOIN_UNAVAILABLE_ERROR_CODE,
    },
    {
      name: 'anonymous join against an older server that requires auth on claim (401)',
      accessToken: null,
      claim: () => claimRejectingWith(401, 'Unauthorized', '{}'),
      expected: SHARED_TERMINAL_ANONYMOUS_JOIN_UNAVAILABLE_ERROR_CODE,
    },
    {
      name: 'anonymous join with invite-not-active taking priority over the anonymous code',
      accessToken: null,
      claim: () => claimRejectingWith(410, 'Gone', INVITE_NOT_ACTIVE_BODY),
      expected: SHARED_TERMINAL_INVITE_NOT_ACTIVE_ERROR_CODE,
    },
    {
      // No token minted means the anonymous joiner has no relay credential at all.
      name: 'anonymous join whose claim succeeds without a relayClaimToken',
      accessToken: null,
      claim: () => vi.fn(async () => ({
        sessionId: 'shared-session-1',
        ephPubB64: 'pub',
        role: SharedTerminalRole.CoPilot,
        connectionId: 'conn-1',
        consumedAt: new Date().toISOString(),
      })),
      expected: SHARED_TERMINAL_ANONYMOUS_JOIN_UNAVAILABLE_ERROR_CODE,
    },
  ])('rejects $name before opening a relay session', async ({ accessToken, claim, expected }) => {
    const svc = makeService(makeInviteTransport(claim()), accessToken);

    await expect(svc.createSession({ inviteUrl: makeInviteUrl() }))
      .rejects
      .toThrow(expected);
    expect(svc.getSessions()).toEqual([]);

    svc.dispose();
  });

  it('rejects anonymous join with no inviteTransport wired', async () => {
    // Anonymous callers have no JWT to fall back to, so this must fail fast
    // instead of attempting a token-less connect.
    const svc = makeService(undefined, null);

    await expect(svc.createSession({ inviteUrl: makeInviteUrl() }))
      .rejects
      .toThrow(SHARED_TERMINAL_ANONYMOUS_JOIN_UNAVAILABLE_ERROR_CODE);
    expect(svc.getSessions()).toEqual([]);

    svc.dispose();
  });

  it('surfaces a transient anonymous claim failure as the original error, not the anonymous code', async () => {
    // A 5xx/network failure is not a policy statement; telling the user to
    // sign in would be a wrong diagnosis.
    const claim = claimRejectingWith(500, 'Internal Server Error', '{}');
    const svc = makeService(makeInviteTransport(claim), null);

    await expect(svc.createSession({ inviteUrl: makeInviteUrl() }))
      .rejects
      .toThrow(/500 Internal Server Error/);
    expect(claim).toHaveBeenCalledTimes(1);
    expect(svc.getSessions()).toEqual([]);

    svc.dispose();
  });

  it('passes the anonymous-join guards when claim succeeds with a relayClaimToken', async () => {
    // The subsequent WebSocket connect has no server and fails; only assert the
    // failure is not the anonymous-join guard.
    const svc = makeService(makeInviteTransport(vi.fn(async () => ({
      sessionId: 'shared-session-1',
      ephPubB64: 'pub',
      role: SharedTerminalRole.CoPilot,
      connectionId: 'conn-1',
      consumedAt: new Date().toISOString(),
      relayClaimToken: 'relay-claim-token',
    }))), null);

    const err = await svc.createSession({ inviteUrl: makeInviteUrl() }).catch((error: unknown) => error);
    if (err instanceof Error) {
      expect(err.message).not.toBe(SHARED_TERMINAL_ANONYMOUS_JOIN_UNAVAILABLE_ERROR_CODE);
    }
    expect(svc.getSessions()).toEqual([]);

    svc.dispose();
  });
});
