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

import type { Buffer } from 'node:buffer';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { Server as HttpsServer } from 'node:https';
import type { Observable } from 'rxjs';
import type { IWebServerConfig } from '../controllers/config.schema';
import type { ITerminalOutputWSHandlerHandle } from '../terminal-output/terminal-output-ws-handler';
import type { AnyRouter } from '../trpc/types';
import type { ITRPCWSHandlerHandle } from '../trpc/ws-handler';
import type { IRouteHandler } from './static-file.service';
import { readFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { createIdentifier, Disposable, IConfigService, ILogService, Inject, Injector } from '@termlnk/core';
import { ITerminalOutputStreamService } from '@termlnk/rpc-server';
import { TERMINAL_OUTPUT_WEB_SOCKET_PATH } from '@termlnk/terminal';
import { BehaviorSubject } from 'rxjs';
import { TRPC_WS_PATH, WEB_SERVER_PLUGIN_CONFIG_KEY } from '../controllers/config.schema';
import { createTerminalOutputWSHandler } from '../terminal-output/terminal-output-ws-handler';
import { createTRPCStandaloneHandler } from '../trpc/http-handler';
import { createTRPCWSHandler } from '../trpc/ws-handler';
import { IStaticFileService } from './static-file.service';
import { IWebSessionService } from './web-session.service';

export type WebServerStatus = 'stopped' | 'starting' | 'running' | 'error';

export interface IWebServerStateSnapshot {
  readonly status: WebServerStatus;
  /** `<protocol>://<host>:<port>` while running. */
  readonly origin: string | null;
  readonly errorMessage: string | null;
}

const INITIAL_STATE: IWebServerStateSnapshot = {
  status: 'stopped',
  origin: null,
  errorMessage: null,
};

export interface IWebServerService {
  readonly state$: Observable<IWebServerStateSnapshot>;

  getState(): IWebServerStateSnapshot;

  /**
   * Throws without changing state if `setRouter` was not called. No-op while
   * `running` or `starting`.
   */
  start(): Promise<void>;

  stop(): Promise<void>;

  setRouter(router: AnyRouter): void;

  /** Handlers run in registration order before tRPC / static SPA; returning `true` short-circuits. */
  mountRouteHandler(prefix: string, handler: IRouteHandler): void;

  broadcastReconnect(): void;
}

export const IWebServerService = createIdentifier<IWebServerService>('web-server.service');

// HTTP priority: custom handlers → /trpc/* → IStaticFileService → 404.
// Upgrade priority: /trpc-ws → tRPC WS handler; anything else → socket.destroy().
export class WebServerService extends Disposable implements IWebServerService {
  private readonly _state$ = new BehaviorSubject<IWebServerStateSnapshot>(INITIAL_STATE);
  readonly state$: Observable<IWebServerStateSnapshot> = this._state$.asObservable();

  private _server: Server | HttpsServer | null = null;
  private _router: AnyRouter | null = null;
  private _trpcHandler: ((req: IncomingMessage, res: ServerResponse) => Promise<void> | void) | null = null;
  private _wsHandle: ITRPCWSHandlerHandle | null = null;
  private _terminalOutputWSHandle: ITerminalOutputWSHandlerHandle | null = null;
  private _upgradeListener: ((req: IncomingMessage, socket: import('node:net').Socket, head: Buffer) => void) | null = null;
  private readonly _customRoutes: Array<{ prefix: string; handler: IRouteHandler }> = [];

  constructor(
    @IConfigService private readonly _configService: IConfigService,
    @IStaticFileService private readonly _staticFileService: IStaticFileService,
    @IWebSessionService private readonly _sessionService: IWebSessionService,
    @ITerminalOutputStreamService private readonly _terminalOutputStreamService: ITerminalOutputStreamService,
    @Inject(Injector) private readonly _injector: Injector,
    @ILogService private readonly _logService: ILogService
  ) {
    super();
  }

  override dispose(): void {
    super.dispose();
    void this.stop();
    this._state$.complete();
  }

  getState(): IWebServerStateSnapshot {
    return this._state$.getValue();
  }

  setRouter(router: AnyRouter): void {
    this._router = router;
    const demo = this._isDemoMode();
    this._trpcHandler = createTRPCStandaloneHandler({
      router,
      injector: this._injector,
      basePath: '/trpc',
      authenticate: demo
        ? () => true
        : (req) => this._sessionService.resolveFromRequest(req) !== null,
    });
  }

  mountRouteHandler(prefix: string, handler: IRouteHandler): void {
    this._customRoutes.push({ prefix, handler });
  }

  broadcastReconnect(): void {
    this._wsHandle?.broadcastReconnect();
  }

  async start(): Promise<void> {
    const current = this._state$.getValue();
    if (current.status === 'running' || current.status === 'starting') {
      return;
    }

    if (!this._router || !this._trpcHandler) {
      throw new Error('[WebServerService] start() called before setRouter() — tRPC router not injected');
    }

    this._state$.next({ ...INITIAL_STATE, status: 'starting' });

    const config = this._resolveConfig();
    const demo = this._isDemoMode();
    const requestListener = this._buildRequestListener();

    try {
      this._server = await this._listen(config, requestListener);

      this._wsHandle = createTRPCWSHandler({
        router: this._router!,
        injector: this._injector,
        authenticate: demo
          ? () => true
          : (req) => this._sessionService.resolveFromRequest(req) !== null,
      });
      this._terminalOutputWSHandle = createTerminalOutputWSHandler(this._terminalOutputStreamService);

      // Unmatched upgrades are destroyed immediately so they cannot hang the socket.
      this._upgradeListener = (req, socket, head) => {
        const pathname = (req.url ?? '').split('?')[0];
        if (pathname === TRPC_WS_PATH) {
          this._wsHandle?.handleUpgrade(req, socket, head);
          return;
        }
        if (pathname === TERMINAL_OUTPUT_WEB_SOCKET_PATH) {
          if (!demo && this._sessionService.resolveFromRequest(req) === null) {
            socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
            socket.destroy();
            return;
          }
          this._terminalOutputWSHandle?.handleUpgrade(req, socket, head);
          return;
        }
        socket.destroy();
      };
      this._server.on('upgrade', this._upgradeListener);

      const protocol = config.tlsCert && config.tlsKey ? 'https' : 'http';
      const origin = `${protocol}://${config.host}:${config.port}`;
      this._state$.next({ status: 'running', origin, errorMessage: null });
      this._logService.log(`[WebServerService] listening on ${origin} (HTTP /trpc, WS ${TRPC_WS_PATH})`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this._state$.next({ status: 'error', origin: null, errorMessage: message });
      this._logService.error(`[WebServerService] failed to start: ${message}`);
      throw err;
    }
  }

  async stop(): Promise<void> {
    const server = this._server;
    const wsHandle = this._wsHandle;
    const terminalOutputWSHandle = this._terminalOutputWSHandle;
    const upgradeListener = this._upgradeListener;
    if (!server) {
      return;
    }
    this._server = null;
    this._wsHandle = null;
    this._terminalOutputWSHandle = null;
    this._upgradeListener = null;

    // Order matters: `server.close()` does not touch upgraded WebSocket
    // connections, so detach the upgrade listener and close WS clients first.
    if (upgradeListener) {
      server.removeListener('upgrade', upgradeListener);
    }
    if (wsHandle) {
      await wsHandle.close();
    }
    if (terminalOutputWSHandle) {
      await terminalOutputWSHandle.close();
    }
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    this._state$.next({ ...INITIAL_STATE, status: 'stopped' });
    this._logService.log('[WebServerService] stopped');
  }

  private _resolveConfig(): Required<Pick<IWebServerConfig, 'port' | 'host'>> & Pick<IWebServerConfig, 'staticRoot' | 'tlsCert' | 'tlsKey'> {
    const cfg = this._configService.getConfig<IWebServerConfig>(WEB_SERVER_PLUGIN_CONFIG_KEY) ?? {};
    return {
      port: cfg.port ?? 3000,
      host: cfg.host ?? '127.0.0.1',
      staticRoot: cfg.staticRoot,
      tlsCert: cfg.tlsCert,
      tlsKey: cfg.tlsKey,
    };
  }

  private _isDemoMode(): boolean {
    const cfg = this._configService.getConfig<IWebServerConfig>(WEB_SERVER_PLUGIN_CONFIG_KEY);
    return cfg?.demo ?? false;
  }

  private _buildRequestListener() {
    return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      try {
        const pathname = this._extractPathname(req.url ?? '/');

        for (const route of this._customRoutes) {
          if (this._pathMatchesPrefix(pathname, route.prefix)) {
            const handled = await route.handler(req, res);
            if (handled) {
              return;
            }
          }
        }

        if (this._pathMatchesPrefix(pathname, '/trpc')) {
          await this._trpcHandler!(req, res);
          return;
        }

        const staticHandled = await this._staticFileService.handle(req, res);
        if (staticHandled) {
          return;
        }

        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Not Found');
      } catch (err) {
        this._logService.error(`[WebServerService] request handler error: ${err instanceof Error ? err.stack : String(err)}`);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('Internal Server Error');
        } else {
          res.end();
        }
      }
    };
  }

  private _extractPathname(url: string): string {
    const qIdx = url.indexOf('?');
    return qIdx === -1 ? url : url.slice(0, qIdx);
  }

  private _pathMatchesPrefix(pathname: string, prefix: string): boolean {
    if (pathname === prefix) {
      return true;
    }
    return pathname.startsWith(`${prefix}/`);
  }

  private async _listen(
    config: Required<Pick<IWebServerConfig, 'port' | 'host'>> & Pick<IWebServerConfig, 'tlsCert' | 'tlsKey'>,
    listener: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void
  ): Promise<Server | HttpsServer> {
    const useHttps = Boolean(config.tlsCert && config.tlsKey);
    let server: Server | HttpsServer;

    if (useHttps) {
      const [cert, key] = await Promise.all([
        readFile(config.tlsCert!),
        readFile(config.tlsKey!),
      ]);
      server = createHttpsServer({ cert, key }, listener);
    } else {
      server = createHttpServer(listener);
    }

    return new Promise<Server | HttpsServer>((resolve, reject) => {
      function onListening(this: Server | HttpsServer): void {
        server.removeListener('error', onError);
        resolve(server);
      }
      function onError(this: Server | HttpsServer, err: Error): void {
        server.removeListener('listening', onListening);
        reject(err);
      }
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(config.port, config.host);
    });
  }
}
