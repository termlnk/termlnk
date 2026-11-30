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

export enum AuthState {
  // Startup default; auth-gated UIs must show a loading state, not treat this as signed-out.
  Restoring = 'restoring',
  Unauthenticated = 'unauthenticated',
  Authenticating = 'authenticating',
  Authenticated = 'authenticated',
  Error = 'error',
}

// Orthogonal to AuthState: an OAuth account is Authenticated immediately but its vault stays
// Locked/NeedsSetup until the user supplies the encryption password.
export enum VaultState {
  // No vault context — logged out, or cloud not configured.
  Empty = 'empty',
  // Encryption password was set before, but the key is not in memory here.
  Locked = 'locked',
  // Authenticated but no encryption password has ever been set (first OAuth sign-in).
  NeedsSetup = 'needs_setup',
  Unlocked = 'unlocked',
}

// Held by the main process only; never crosses IPC.
export interface ITokenPair {
  accessToken: string;
  refreshToken: string;
  // ms-since-epoch.
  accessTokenExpiresAt: number;
  refreshTokenExpiresAt: number;
}

export type AuthErrorCode =
  | 'invalid_credentials'
  | 'email_already_registered'
  | 'email_not_verified'
  | 'registration_closed' // server has open registration disabled
  | 'session_expired' // refresh token revoked / replayed — must sign in again
  | 'invalid_request' // server-side validation rejected the request (zod)
  | 'rate_limited'
  | 'network'
  | 'server_error'
  | 'token_expired' // access token expired but refresh may still succeed
  | 'wrong_encryption_password' // vault unlock: entered password does not match the stored key-check value
  | 'wrong_current_password' // changePassword: the supplied current password failed SRP verification
  | 'sync_not_ready' // changePassword: sync could not drain/decrypt; aborted before the server was touched
  | 'client_upgrade_required' // changePassword: this app version syncs fewer resources than the server holds; upgrade first
  | 'rekey_pending' // changePassword: credential swap succeeded; data re-encryption pending, retried automatically
  | 'unknown';

export interface IAuthError {
  code: AuthErrorCode;
  message: string;
}

// `message` is user-facing; `code` is for callers that localize or branch on the reason.
export class AuthError extends Error implements IAuthError {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

// Optional sign-in methods the configured cloud server actually mounted.
export interface IAuthCapabilities {
  googleOAuth: boolean;
}
