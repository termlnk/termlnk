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
import { Disposable } from '@termlnk/core';

/**
 * A disposable bag owned by a single extension activation. Disposal order of
 * tracked disposables is not guaranteed.
 */
export class ExtensionDisposableScope extends Disposable {
  constructor(public readonly extensionId: string) {
    super();
  }

  /** Returns the same disposable so the call can be inlined. */
  track<T extends IDisposable>(disposable: T): T {
    this.disposeWithMe(disposable);
    return disposable;
  }
}
