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

import type { ITokenPair } from '../models/session';
import { createIdentifier } from '@termlnk/core';

// In-memory token cache with proactive renewal. Fail-soft: when refresh fails,
// getAccessToken returns null instead of throwing.
export interface ITokenManager {
  getAccessToken(): Promise<string | null>;
  setTokens(tokens: ITokenPair): Promise<void>;
  clear(): Promise<void>;
  peekCached(): ITokenPair | null;
}

export const ITokenManager = createIdentifier<ITokenManager>('auth.token-manager');
