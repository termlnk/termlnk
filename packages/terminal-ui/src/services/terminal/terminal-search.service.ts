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
import { createIdentifier, Disposable } from '@termlnk/core';
import { Subject } from 'rxjs';

/**
 * Bridges commands to per-session terminal search UIs.
 * Views subscribe and only react when they are the active session.
 */
export interface ITerminalSearchService {
  readonly toggle$: Observable<void>;
  readonly find$: Observable<string>;
  toggle(): void;
  /** Opens the search with this text filled in. */
  find(text: string): void;
}

export const ITerminalSearchService = createIdentifier<ITerminalSearchService>(
  'terminal-ui.terminal-search-service'
);

export class TerminalSearchService extends Disposable implements ITerminalSearchService {
  private readonly _toggle$ = new Subject<void>();
  readonly toggle$: Observable<void> = this._toggle$.asObservable();

  private readonly _find$ = new Subject<string>();
  readonly find$: Observable<string> = this._find$.asObservable();

  toggle(): void {
    this._toggle$.next();
  }

  find(text: string): void {
    this._find$.next(text);
  }

  override dispose(): void {
    this._toggle$.complete();
    this._find$.complete();
    super.dispose();
  }
}
