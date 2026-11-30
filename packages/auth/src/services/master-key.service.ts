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
import type { IDerivationMaterial, IMasterKey, MasterKeyState } from '../models/master-key';
import { createIdentifier } from '@termlnk/core';

// Main-process only. derive()/activate() are split so credential flows are transactional: a
// failed server round-trip leaves both the in-memory key and the persisted wrap untouched.
// The wrap is encrypted with an OS-keystore-wrapped data key and is never written in clear.
// lock() keeps the wrap so restart can auto-recover; clearPersistedKey() drops it on logout.
export interface IMasterKeyService {
  readonly state$: Observable<MasterKeyState>;

  // Pure: no state change, no persistence. The caller owns the returned key (activate or
  // zeroize it).
  derive(password: string, material: IDerivationMaterial): Promise<IMasterKey>;

  // Zeroizes the previous key and rewrites the persisted wrap. Ownership of `key` transfers
  // to the service; callers must not zeroize it afterwards.
  activate(key: IMasterKey): Promise<void>;

  lock(): void;

  getCurrent(): IMasterKey | null;

  getState(): MasterKeyState;

  // False when no wrap exists or it is unreadable; a corrupt blob is removed.
  tryRestoreFromStorage(): Promise<boolean>;

  // Idempotent.
  clearPersistedKey(): Promise<void>;
}

export const IMasterKeyService = createIdentifier<IMasterKeyService>('auth.master-key-service');
