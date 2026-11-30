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

import type { IAuthService } from '@termlnk/auth';
import type { Injector } from '@termlnk/core';
import { IAuthService as IAuthServiceId } from '@termlnk/auth';
import { Quantity } from '@termlnk/core';
import { observableToAsyncGenerator } from '@termlnk/rpc';
import { z } from 'zod';
import { publicProcedure, router } from '../trpc';

/** Throws when `cloudBaseUrl` is unset so tRPC callers get an explicit "cloud not configured" error. */
function requireAuthService(injector: Injector): IAuthService {
  const service = injector.get(IAuthServiceId, Quantity.OPTIONAL);
  if (!service) {
    throw new Error('cloud auth service is not configured (set cloudBaseUrl in AuthCorePlugin)');
  }
  return service;
}

const registerInputSchema = z.object({
  email: z.string().min(1),
  password: z.string().min(1),
  displayName: z.string().optional(),
});

const loginInputSchema = z.object({
  email: z.string().min(1),
  password: z.string().min(1),
  rememberMe: z.boolean().optional(),
});

/**
 * Access and refresh tokens must never cross IPC; `password` is the only secret
 * allowed upstream, and the main process drops the plaintext after deriving keys.
 */
export const authRouter = router({
  register: publicProcedure
    .input(registerInputSchema)
    .mutation(async ({ input, ctx }) => {
      const authService = requireAuthService(ctx.injector);
      await authService.register(input);
    }),

  login: publicProcedure
    .input(loginInputSchema)
    .mutation(async ({ input, ctx }) => {
      const authService = requireAuthService(ctx.injector);
      await authService.login(input);
    }),

  logout: publicProcedure
    .mutation(async ({ ctx }) => {
      const authService = requireAuthService(ctx.injector);
      await authService.logout();
    }),

  /** One-shot fetch the renderer uses on startup so it doesn't wait for the first subscription push. */
  getCurrentUser: publicProcedure
    .query(({ ctx }) => {
      const service = ctx.injector.get(IAuthServiceId, Quantity.OPTIONAL);
      return service?.getCurrentUser() ?? null;
    }),

  currentUser$: publicProcedure.subscription(async function* ({ ctx }) {
    const authService = requireAuthService(ctx.injector);
    yield* observableToAsyncGenerator(authService.currentUser$);
  }),

  authState$: publicProcedure.subscription(async function* ({ ctx }) {
    const authService = requireAuthService(ctx.injector);
    yield* observableToAsyncGenerator(authService.authState$);
  }),

  lastError$: publicProcedure.subscription(async function* ({ ctx }) {
    const authService = requireAuthService(ctx.injector);
    yield* observableToAsyncGenerator(authService.lastError$);
  }),

  listDevices: publicProcedure
    .query(async ({ ctx }) => {
      const authService = requireAuthService(ctx.injector);
      return [...await authService.listDevices()];
    }),

  /** `deviceId` is `IDevice.id`, the refresh-token jti. */
  revokeDevice: publicProcedure
    .input(z.object({ deviceId: z.string().min(1) }))
    .mutation(async ({ input, ctx }) => {
      const authService = requireAuthService(ctx.injector);
      await authService.revokeDevice(input.deviceId);
    }),

  getGoogleAuthorizeUrl: publicProcedure
    .query(({ ctx }) => {
      const authService = requireAuthService(ctx.injector);
      return authService.getGoogleAuthorizeUrl();
    }),

  /**
   * The web shell has no `termlnk://` deep link, so the relay code is held
   * server-side against a device code and pulled via pollGoogleWebSignIn.
   */
  beginGoogleWebSignIn: publicProcedure
    .mutation(({ ctx }) => {
      const authService = requireAuthService(ctx.injector);
      return authService.beginGoogleWebSignIn();
    }),

  pollGoogleWebSignIn: publicProcedure
    .mutation(({ ctx }) => {
      const authService = requireAuthService(ctx.injector);
      return authService.pollGoogleWebSignIn();
    }),

  getServerCapabilities: publicProcedure
    .query(({ ctx }) => {
      const authService = requireAuthService(ctx.injector);
      return authService.getServerCapabilities();
    }),

  setupEncryptionPassword: publicProcedure
    .input(z.object({ password: z.string().min(1) }))
    .mutation(async ({ input, ctx }) => {
      const authService = requireAuthService(ctx.injector);
      await authService.setupEncryptionPassword(input.password);
    }),

  unlockVault: publicProcedure
    .input(z.object({ password: z.string().min(1) }))
    .mutation(async ({ input, ctx }) => {
      const authService = requireAuthService(ctx.injector);
      await authService.unlockVault(input.password);
    }),

  changePassword: publicProcedure
    .input(z.object({ oldPassword: z.string().min(1), newPassword: z.string().min(1) }))
    .mutation(async ({ input, ctx }) => {
      const authService = requireAuthService(ctx.injector);
      await authService.changePassword(input.oldPassword, input.newPassword);
    }),

  vaultState$: publicProcedure.subscription(async function* ({ ctx }) {
    const authService = requireAuthService(ctx.injector);
    yield* observableToAsyncGenerator(authService.vaultState$);
  }),
});

export type AuthRouter = typeof authRouter;
