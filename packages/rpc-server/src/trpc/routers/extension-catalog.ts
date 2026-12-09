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

import { IExtensionCatalogService } from '@termlnk/extension';
import { observableToAsyncGenerator } from '@termlnk/rpc';
import { z } from 'zod';
import { publicProcedure, router } from '../trpc';

const extensionIdSchema = z.string().min(1);

export type ExtensionCatalogRouter = typeof extensionCatalogRouter;

export const extensionCatalogRouter = router({
  catalog$: publicProcedure.subscription(async function* ({ ctx }) {
    yield* observableToAsyncGenerator(ctx.injector.get(IExtensionCatalogService).catalog$);
  }),

  install: publicProcedure
    .input(z.object({ extensionId: extensionIdSchema, npmPackage: z.string().min(1), version: z.string().min(1) }))
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionCatalogService).install(input)),

  uninstall: publicProcedure
    .input(extensionIdSchema)
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionCatalogService).uninstall(input)),

  addDevExtension: publicProcedure
    .input(z.string().min(1))
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionCatalogService).addDevExtension(input)),

  removeDevExtension: publicProcedure
    .input(extensionIdSchema)
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionCatalogService).removeDevExtension(input)),

  enable: publicProcedure
    .input(extensionIdSchema)
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionCatalogService).enable(input)),

  disable: publicProcedure
    .input(extensionIdSchema)
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionCatalogService).disable(input)),

  rescan: publicProcedure
    .input(extensionIdSchema)
    .mutation(({ ctx, input }) => ctx.injector.get(IExtensionCatalogService).rescan(input)),
});
