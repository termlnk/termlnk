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

import { createIdentifier } from '@termlnk/core';

// `srpSalt` is independent from the Argon2id salt.
export interface ISrpEnrollment {
  readonly srpSalt: string;
  readonly srpVerifier: string;
}

// `secret` stays in-process; only `public` is sent to the server.
export interface ISrpEphemeral {
  readonly secret: string;
  readonly public: string;
}

// Field names mirror the secure-remote-password library. `proof` is the client M1 proof.
export interface ISrpClientSession {
  readonly key: string;
  readonly proof: string;
}

// Main-process only. Group/hash follow the secure-remote-password defaults (RFC 5054 / SHA-1);
// a server-side change to either must be mirrored here. The SRP password input is the
// hex-encoded `IMasterKey.authKey`, never the plaintext password.
export interface ISrpClientService {
  enroll(username: string, authKeyHex: string): ISrpEnrollment;

  generateEphemeral(): ISrpEphemeral;

  // Throws when the server's ephemeral is malformed (e.g. `B mod N === 0`).
  deriveSession(
    clientSecretEphemeral: string,
    serverPublicEphemeral: string,
    srpSalt: string,
    username: string,
    authKeyHex: string,
  ): ISrpClientSession;

  // Throws on mismatch — callers must treat the entire login as failed and discard the
  // session key, even if deriveSession succeeded.
  verifySession(
    clientPublicEphemeral: string,
    clientSession: ISrpClientSession,
    serverProof: string,
  ): void;
}

export const ISrpClientService = createIdentifier<ISrpClientService>('auth.srp-client-service');
