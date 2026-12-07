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

import type { ISyncError, SyncErrorCode } from '@termlnk/sync';

export class SyncError extends Error {
  constructor(
    readonly code: SyncErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'SyncError';
  }
}

export function toSyncError(err: unknown): ISyncError {
  if (err instanceof SyncError) {
    return { code: err.code, message: err.message };
  }
  return { code: 'unknown', message: err instanceof Error ? err.message : String(err) };
}
