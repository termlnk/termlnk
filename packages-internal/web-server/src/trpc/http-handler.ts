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

import type { Injector } from '@termlnk/core';
import type { IRPCContext } from '@termlnk/rpc';
import type { AnyRouter } from '@trpc/server';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { TRPCError } from '@trpc/server';
import { createHTTPHandler } from '@trpc/server/adapters/standalone';

export interface ICreateTRPCStandaloneHandlerOptions {
  readonly router: AnyRouter;
  readonly injector: Injector;
  /** A trailing slash, which tRPC requires, is added when missing. */
  readonly basePath: string;
  /**
   * Returning `false` yields a 401. Kept at the transport layer so web-only
   * `sessionId` never leaks into the shared `IRPCContext`.
   */
  readonly authenticate?: (req: IncomingMessage) => boolean;
}

export function createTRPCStandaloneHandler(opts: ICreateTRPCStandaloneHandlerOptions): (req: IncomingMessage, res: ServerResponse) => void {
  const basePath = opts.basePath.endsWith('/') ? opts.basePath : `${opts.basePath}/`;

  return createHTTPHandler({
    router: opts.router,
    basePath,
    createContext: async ({ req }): Promise<IRPCContext> => {
      if (opts.authenticate && !opts.authenticate(req)) {
        throw new TRPCError({ code: 'UNAUTHORIZED' });
      }
      return {
        injector: opts.injector,
      };
    },
  });
}
