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

// Stable per-device id the server uses to deduplicate session rows; resetting it shows up
// as a new device in the user's device list.
export const AUTH_DEVICE_ID_STORAGE_KEY = 'device-id';

// OWASP 2024 baseline. `parallelism = 1` is forced by libsodium's `crypto_pwhash`, which the
// mobile target uses.
export const MASTER_KEY_DERIVATION = {
  memoryKiB: 65_536,
  iterations: 3,
  parallelism: 1,
  // Output length before HKDF splits it into auth/enc/index sub-keys.
  outputBytes: 32,
} as const;

// Bump whenever MASTER_KEY_DERIVATION or computeArgon2Salt change in a way that breaks
// existing derivations.
export const KDF_VERSION = 1;

// HKDF domain separation: the server-stored `auth` hash cannot be reversed into enc/index.
export const HKDF_INFO = {
  AUTH: 'termlnk.auth.v1',
  ENC: 'termlnk.enc.v1',
  INDEX: 'termlnk.index.v1',
} as const;
