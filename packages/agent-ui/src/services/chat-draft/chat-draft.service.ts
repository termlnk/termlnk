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

import type { Nullable } from '@termlnk/core';
import type { Observable } from 'rxjs';
import { createIdentifier, Disposable } from '@termlnk/core';
import { BehaviorSubject } from 'rxjs';

/** Text waiting to be put into the chat input, which may not be mounted yet. */
export interface IChatDraftService {
  readonly pending$: Observable<Nullable<string>>;
  push(text: string): void;
  clear(): void;
}
export const IChatDraftService = createIdentifier<IChatDraftService>('agent-ui.chat-draft-service');

export class ChatDraftService extends Disposable implements IChatDraftService {
  private readonly _pending$ = new BehaviorSubject<Nullable<string>>(null);
  readonly pending$: Observable<Nullable<string>> = this._pending$.asObservable();

  push(text: string): void {
    this._pending$.next(text);
  }

  clear(): void {
    this._pending$.next(null);
  }

  override dispose(): void {
    super.dispose();
    this._pending$.complete();
  }
}
