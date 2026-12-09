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

import { IExtensionBridgeService } from '@termlnk/extension';
import { observableToAsyncGenerator } from '@termlnk/rpc';
import { fromEvent, takeUntil } from 'rxjs';
import { z } from 'zod';
import { publicProcedure, router } from '../trpc';

const refSchema = z.object({
  kind: z.enum(['tool', 'provider', 'hook']),
  extensionId: z.string(),
  id: z.string(),
});

const contributionSchema = z.discriminatedUnion('kind', [
  refSchema.extend({
    kind: z.literal('tool'),
    descriptor: z.object({
      displayName: z.string().optional(),
      description: z.string(),
      inputSchema: z.record(z.string(), z.unknown()),
    }),
  }),
  refSchema.extend({
    kind: z.literal('provider'),
    descriptor: z.object({
      name: z.string(),
      icon: z.string().optional(),
      models: z.array(z.object({
        id: z.string(),
        name: z.string(),
        contextWindow: z.number().optional(),
        maxTokens: z.number().optional(),
      })).readonly(),
    }),
  }),
  refSchema.extend({
    kind: z.literal('hook'),
    descriptor: z.object({ priority: z.number() }),
  }),
]);

const responseSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('next'), requestId: z.string(), value: z.unknown() }),
  z.object({ type: z.literal('complete'), requestId: z.string() }),
  z.object({
    type: z.literal('error'),
    requestId: z.string(),
    code: z.enum(['not-found', 'denied', 'timeout', 'disconnected', 'cancelled', 'failed']),
    message: z.string(),
  }),
]);

export type ExtensionBridgeRouter = typeof extensionBridgeRouter;

export const extensionBridgeRouter = router({
  connect: publicProcedure
    .input(z.object({ clientId: z.string().min(1) }))
    .subscription(async function* ({ ctx, input, signal }) {
      const requests$ = ctx.injector.get(IExtensionBridgeService).connect(input.clientId);
      // Ends the stream (and so the client session) as soon as the transport drops the subscription.
      yield* observableToAsyncGenerator(signal ? requests$.pipe(takeUntil(fromEvent(signal, 'abort'))) : requests$);
    }),

  setContributions: publicProcedure
    .input(z.object({ clientId: z.string(), contributions: z.array(contributionSchema).readonly() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.injector.get(IExtensionBridgeService).setContributions(input.clientId, input.contributions);
    }),

  respond: publicProcedure
    .input(z.object({ clientId: z.string(), responses: z.array(responseSchema).readonly() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.injector.get(IExtensionBridgeService).respond(input.clientId, input.responses);
    }),
});
