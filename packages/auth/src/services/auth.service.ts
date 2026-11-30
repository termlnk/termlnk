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

import type { Observable } from 'rxjs';
import type { IDevice } from '../models/device';
import type { AuthState, IAuthCapabilities, IAuthError, VaultState } from '../models/session';
import type { ILoginInput, IRegisterInput, IUserAccount } from '../models/user';
import { createIdentifier } from '@termlnk/core';

// The correlating device code stays server-side so it never appears in a browser-visible URL.
export interface IGoogleWebSignInBegin {
  authorizeUrl: string;
}

// 'error' is surfaced via authState$/lastError$; 'expired' means no sign-in is in flight.
export type GoogleWebSignInStatus = 'pending' | 'complete' | 'error' | 'expired';

// Implemented in the main process (HttpAuthService) and forwarded from the renderer over tRPC.
// Trust boundary: the plaintext password lives only inside register/login call stacks, and the
// master key and tokens never cross IPC, so main-process-only methods throw in the renderer.
export interface IAuthService {
  readonly currentUser$: Observable<IUserAccount | null>;
  readonly authState$: Observable<AuthState>;
  // Last error; meaningful only while authState === Error.
  readonly lastError$: Observable<IAuthError | null>;

  // Orthogonal to authState$: SRP sign-in reaches Unlocked directly; OAuth sign-in lands on
  // NeedsSetup or Locked until setupEncryptionPassword/unlockVault runs.
  readonly vaultState$: Observable<VaultState>;

  // The server stores only the SRP6a verifier and never sees the password. Auto-logs in.
  register(input: IRegisterInput): Promise<void>;

  login(input: ILoginInput): Promise<void>;

  // Local logout completes even when the network call fails.
  logout(): Promise<void>;

  // Main-process only. Null when the session cannot currently produce a valid token.
  getAccessToken(): Promise<string | null>;

  // Main-process only.
  getCurrentUser(): IUserAccount | null;

  // Main-process only.
  restore(): Promise<void>;

  // Ordered by lastSeenAt desc.
  listDevices(): Promise<readonly IDevice[]>;

  // The server returns 204 unconditionally, so a non-existent id leaks nothing.
  revokeDevice(deviceId: string): Promise<void>;

  getGoogleAuthorizeUrl(): Promise<string>;

  // Fail-soft: all-false when the server is unreachable or cloud is unconfigured.
  getServerCapabilities(): Promise<IAuthCapabilities>;

  // Main-process only; invoked by the `termlnk://auth/callback` deep-link handler.
  loginWithGoogle(relayCode: string): Promise<void>;

  // For the browser shell, which can't receive a `termlnk://` deep link; the relay code is
  // held server-side and retrieved via pollGoogleWebSignIn.
  beginGoogleWebSignIn(): Promise<IGoogleWebSignInBegin>;

  // Claims the session in place on the first poll that finds the relay code.
  pollGoogleWebSignIn(): Promise<GoogleWebSignInStatus>;

  // OAuth accounts have no login password to derive from, so they set one here first.
  setupEncryptionPassword(password: string): Promise<void>;

  // Throws AuthError('wrong_encryption_password') on mismatch.
  unlockVault(password: string): Promise<void>;

  // Journaled saga; other devices are revoked. Throws 'wrong_current_password',
  // 'sync_not_ready' (before the server is touched), or 'rekey_pending' when the credential
  // swap succeeded but re-encryption must be retried (resumed automatically).
  changePassword(oldPassword: string, newPassword: string): Promise<void>;

  // Main-process only. Uses the server's argon2 salt as the commit probe; idempotent and
  // fail-soft (keeps the journal when the server is unreachable).
  resumePendingPasswordChange(): Promise<void>;
}

export const IAuthService = createIdentifier<IAuthService>('auth.auth-service');
