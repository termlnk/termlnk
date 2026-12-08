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

import type { IDisposable } from '@termlnk/core';
import { createIdentifier } from '@termlnk/core';

// Keeps the display awake while any acquired handle is alive (one ref-counted OS blocker).
export interface IKeepAwakeService {
  acquire(reason: string): IDisposable;
}

export const IKeepAwakeService = createIdentifier<IKeepAwakeService>('electron.keep-awake-service');
