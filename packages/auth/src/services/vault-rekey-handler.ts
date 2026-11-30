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

// `reason` is a machine-readable hint for logs (e.g. 'outbox_not_drained', 'cipher_mismatch').
export interface IVaultRekeyPreparation {
  ok: boolean;
  reason?: string;
}

// The app is too old to re-encrypt every resource the server stores; auth-core maps this to
// 'client_upgrade_required' instead of 'sync_not_ready'.
export const VAULT_REKEY_REASON_CLIENT_OUTDATED = 'client_outdated';

// Lets the auth-core password-change saga drive the sync engine without depending on it;
// injected with @Optional, so prepare/rekey are skipped when no sync stack is present.
export interface IVaultRekeyHandler {
  // Runs before the server credential swap. Must never throw; report failures via `ok: false`
  // so the saga can abort with zero side effects.
  prepareForRekey(): Promise<IVaultRekeyPreparation>;

  // Must be idempotent so a crashed run can be resumed from the password-change journal.
  rekey(): Promise<void>;
}

export const IVaultRekeyHandler = createIdentifier<IVaultRekeyHandler>('auth.vault-rekey-handler');
