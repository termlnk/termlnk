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

import type { ILogService, LogLevel } from '@termlnk/core';
import type { ITerminalOutputSink, ITerminalOutputStreamHandle } from '@termlnk/rpc-server';
import type { TerminalOutputSourceType } from '@termlnk/terminal';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { IWebServerConfig } from '../controllers/config.schema';
import type { IWebSession } from '../services/web-session.service';
import { ConfigService, IConfigService, ILogService as ILogServiceId, Injector } from '@termlnk/core';
import { ITerminalOutputStreamService } from '@termlnk/rpc-server';
import { WEB_SERVER_PLUGIN_CONFIG_KEY } from '../controllers/config.schema';
import { IStaticFileService, StaticFileService } from '../services/static-file.service';
import { IWebServerService, WebServerService } from '../services/web-server.service';
import { IWebSessionService } from '../services/web-session.service';

export class NoopLogService implements ILogService {
  debug(): void {}
  log(): void {}
  warn(): void {}
  error(): void {}
  deprecate(): void {}
  setLogLevel(_level: LogLevel): void {}
}

export function pickPort(): number {
  return 41000 + Math.floor(Math.random() * 5000);
}

export class FakeTerminalOutputStreamService implements ITerminalOutputStreamService {
  async open(_source: TerminalOutputSourceType, _sessionId: string, _sink: ITerminalOutputSink): Promise<ITerminalOutputStreamHandle> {
    return {
      acknowledge: () => {},
      dispose: () => {},
    };
  }

  dispose(): void {}
}

/**
 * `allow-all` makes the auth gate a pass-through; `cookie-required` accepts only
 * the cookie `termlnk-web-sid=test-session`.
 */
export class FakeWebSessionService implements IWebSessionService {
  constructor(private readonly _mode: 'allow-all' | 'cookie-required' = 'allow-all') {}

  create(): IWebSession {
    const now = Date.now();
    return { id: 'test-session', createdAt: now, lastActivityAt: now };
  }

  destroy(): void {}

  resolveFromRequest(req: IncomingMessage): IWebSession | null {
    if (this._mode === 'allow-all') {
      return this.create();
    }
    const cookieHeader = req.headers.cookie ?? '';
    if (cookieHeader.includes('termlnk-web-sid=test-session')) {
      return this.create();
    }
    return null;
  }

  setCookie(res: ServerResponse, session: IWebSession): void {
    res.setHeader('Set-Cookie', `termlnk-web-sid=${session.id}; Path=/; HttpOnly; SameSite=Strict`);
  }

  clearCookie(res: ServerResponse): void {
    res.setHeader('Set-Cookie', 'termlnk-web-sid=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
  }
}

export interface IWebServerTestBed {
  webServerService: IWebServerService;
  port: number;
  origin: string;
}

export function createWebServerTestBed(
  sessionMode: 'allow-all' | 'cookie-required',
  config: Omit<IWebServerConfig, 'host' | 'port'> = {}
): IWebServerTestBed {
  const port = pickPort();
  const injector = new Injector();
  injector.add([ILogServiceId, { useClass: NoopLogService }]);
  injector.add([IConfigService, { useClass: ConfigService }]);
  injector.add([IStaticFileService, { useClass: StaticFileService }]);
  injector.add([IWebSessionService, { useValue: new FakeWebSessionService(sessionMode) }]);
  injector.add([ITerminalOutputStreamService, { useClass: FakeTerminalOutputStreamService }]);
  injector.add([IWebServerService, { useClass: WebServerService }]);
  injector.get(IConfigService).setConfig(WEB_SERVER_PLUGIN_CONFIG_KEY, { ...config, host: '127.0.0.1', port });

  return {
    webServerService: injector.get(IWebServerService),
    port,
    origin: `http://127.0.0.1:${port}`,
  };
}
