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

import { observableToAsyncGenerator } from '@termlnk/rpc';
import { ISyncService } from '@termlnk/sync';
import { syncEnabledSchema, syncEncryptionSchema, syncPassphraseSchema, syncSettingsInputSchema } from '../schema/sync.schema';
import { publicProcedure, router } from '../trpc';

export type SyncRouter = typeof syncRouter;

export const syncRouter = router({
  getSettings: publicProcedure.query(async ({ ctx }) => {
    return ctx.injector.get(ISyncService).getSettings();
  }),

  saveSettings: publicProcedure
    .input(syncSettingsInputSchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.injector.get(ISyncService).saveSettings(input);
    }),

  testConnection: publicProcedure
    .input(syncSettingsInputSchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.injector.get(ISyncService).testConnection(input);
    }),

  setEnabled: publicProcedure
    .input(syncEnabledSchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.injector.get(ISyncService).setEnabled(input.enabled);
    }),

  syncNow: publicProcedure.mutation(async ({ ctx }) => {
    return ctx.injector.get(ISyncService).syncNow();
  }),

  unlock: publicProcedure
    .input(syncPassphraseSchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.injector.get(ISyncService).unlock(input.passphrase);
    }),

  setEncryption: publicProcedure
    .input(syncEncryptionSchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.injector.get(ISyncService).setEncryption(input.passphrase);
    }),

  state$: publicProcedure.subscription(async function* ({ ctx }) {
    yield* observableToAsyncGenerator(ctx.injector.get(ISyncService).state$);
  }),
});
