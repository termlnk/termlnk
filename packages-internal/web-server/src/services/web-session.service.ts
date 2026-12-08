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

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { IWebServerConfig } from '../controllers/config.schema';
import { randomBytes } from 'node:crypto';
import { createIdentifier, Disposable, IConfigService, ILogService } from '@termlnk/core';
import { DEFAULT_SESSION_IDLE_TIMEOUT_MS, WEB_SERVER_PLUGIN_CONFIG_KEY } from '../controllers/config.schema';

export const SESSION_COOKIE_NAME = 'termlnk-web-sid';

/** In-memory only; never persisted. */
export interface IWebSession {
  readonly id: string;
  lastActivityAt: number;
  readonly createdAt: number;
}

export interface IWebSessionService {
  create(): IWebSession;

  destroy(sessionId: string): void;

  /** Bumps `lastActivityAt` on hit; returns null on miss or expiry. */
  resolveFromRequest(req: IncomingMessage): IWebSession | null;

  /** No Max-Age: idle eviction is server-side so a stolen cookie value still expires. */
  setCookie(res: ServerResponse, session: IWebSession, opts: { secure: boolean }): void;

  clearCookie(res: ServerResponse, opts: { secure: boolean }): void;
}

export const IWebSessionService = createIdentifier<IWebSessionService>('web-server.web-session.service');

const SESSION_ID_LEN_BYTES = 32;

export class WebSessionService extends Disposable implements IWebSessionService {
  private readonly _sessions = new Map<string, IWebSession>();
  private readonly _sweepTimer = setInterval(() => this._sweepIdle(), 60_000);

  constructor(
    @IConfigService private readonly _configService: IConfigService,
    @ILogService private readonly _logService: ILogService
  ) {
    super();
    this._sweepTimer.unref();
  }

  override dispose(): void {
    super.dispose();
    clearInterval(this._sweepTimer);
    this._sessions.clear();
  }

  create(): IWebSession {
    const id = randomBytes(SESSION_ID_LEN_BYTES).toString('base64url');
    const now = Date.now();
    const session: IWebSession = { id, createdAt: now, lastActivityAt: now };
    this._sessions.set(id, session);
    return session;
  }

  destroy(sessionId: string): void {
    this._sessions.delete(sessionId);
  }

  resolveFromRequest(req: IncomingMessage): IWebSession | null {
    const cookieHeader = req.headers.cookie;
    if (!cookieHeader) {
      return null;
    }
    const sessionId = parseCookieValue(cookieHeader, SESSION_COOKIE_NAME);
    if (!sessionId) {
      return null;
    }
    return this._touch(sessionId);
  }

  setCookie(res: ServerResponse, session: IWebSession, opts: { secure: boolean }): void {
    appendSetCookie(res, buildSessionCookie(session.id, [], opts.secure));
  }

  clearCookie(res: ServerResponse, opts: { secure: boolean }): void {
    appendSetCookie(res, buildSessionCookie('', ['Max-Age=0'], opts.secure));
  }

  private _touch(sessionId: string): IWebSession | null {
    const session = this._sessions.get(sessionId);
    if (!session) {
      return null;
    }
    const now = Date.now();
    if (now - session.lastActivityAt > this._idleTimeoutMs()) {
      this._sessions.delete(sessionId);
      return null;
    }
    session.lastActivityAt = now;
    return session;
  }

  private _idleTimeoutMs(): number {
    const cfg = this._configService.getConfig<IWebServerConfig>(WEB_SERVER_PLUGIN_CONFIG_KEY);
    return cfg?.sessionIdleTimeoutMs ?? DEFAULT_SESSION_IDLE_TIMEOUT_MS;
  }

  private _sweepIdle(): void {
    const cutoff = Date.now() - this._idleTimeoutMs();
    let dropped = 0;
    for (const [id, session] of this._sessions) {
      if (session.lastActivityAt < cutoff) {
        this._sessions.delete(id);
        dropped += 1;
      }
    }
    if (dropped > 0) {
      this._logService.log(`[WebSessionService] swept ${dropped} idle session(s)`);
    }
  }
}

function parseCookieValue(header: string, name: string): string | null {
  const target = `${name}=`;
  for (const seg of header.split(';')) {
    const trimmed = seg.trim();
    if (trimmed.startsWith(target)) {
      return trimmed.slice(target.length);
    }
  }
  return null;
}

function buildSessionCookie(value: string, extra: string[], secure: boolean): string {
  const parts = [`${SESSION_COOKIE_NAME}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', ...extra];
  if (secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function appendSetCookie(res: ServerResponse, value: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, value]);
  } else if (typeof existing === 'string') {
    res.setHeader('Set-Cookie', [existing, value]);
  } else {
    res.setHeader('Set-Cookie', value);
  }
}
