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

import type { ExtensionPermission } from '@termlnk/extension';
import { IExtensionDataService } from '@termlnk/extension';
import { observableToAsyncGenerator } from '@termlnk/rpc';
import { z } from 'zod';
import { publicProcedure, router } from '../trpc';

const extensionIdSchema = z.object({ extensionId: z.string().min(1) });
const keySchema = extensionIdSchema.extend({ key: z.string().min(1) });

export type ExtensionDataRouter = typeof extensionDataRouter;

export const extensionDataRouter = router({
  getGlobalState: publicProcedure
    .input(extensionIdSchema)
    .query(({ ctx, input }) => ctx.injector.get(IExtensionDataService).getGlobalState(input.extensionId)),

  setGlobalState: publicProcedure
    .input(keySchema.extend({ value: z.unknown() }))
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionDataService).setGlobalState(input.extensionId, input.key, input.value)),

  getSecret: publicProcedure
    .input(keySchema)
    .query(({ ctx, input }) => ctx.injector.get(IExtensionDataService).getSecret(input.extensionId, input.key)),

  storeSecret: publicProcedure
    .input(keySchema.extend({ value: z.string() }))
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionDataService).storeSecret(input.extensionId, input.key, input.value)),

  deleteSecret: publicProcedure
    .input(keySchema)
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionDataService).deleteSecret(input.extensionId, input.key)),

  getPermissionDecisions: publicProcedure
    .input(extensionIdSchema)
    .query(({ ctx, input }) => ctx.injector.get(IExtensionDataService).getPermissionDecisions(input.extensionId)),

  setPermissionDecision: publicProcedure
    .input(extensionIdSchema.extend({ permission: z.string().min(1), decision: z.enum(['granted', 'denied']) }))
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionDataService).setPermissionDecision(input.extensionId, input.permission as ExtensionPermission, input.decision)),

  clear: publicProcedure
    .input(extensionIdSchema)
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionDataService).clear(input.extensionId)),

  permissionChanged$: publicProcedure.subscription(async function* ({ ctx }) {
    yield* observableToAsyncGenerator(ctx.injector.get(IExtensionDataService).permissionChanged$);
  }),
});
