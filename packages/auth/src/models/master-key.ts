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

export enum MasterKeyState {
  Locked = 'locked',
  Unlocked = 'unlocked',
}

// Main-process only; never crosses IPC.
// - authKey  — SRP6a input; compromise does not yield encKey.
// - encKey   — XChaCha20-Poly1305 key for sync payloads and backup archives.
// - indexKey — HMAC-SHA256 key for indexable field hashes the cloud can look up blindly.
export interface IMasterKey {
  readonly authKey: Uint8Array;
  readonly encKey: Uint8Array;
  readonly indexKey: Uint8Array;
  // Stable component of the salt.
  readonly email: string;
}

// The salt is generated at register time and replayed by the server on every login.
export interface IDerivationMaterial {
  email: string;
  saltB64: string;
}
