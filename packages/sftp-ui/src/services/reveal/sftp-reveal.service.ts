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
import type { IRevealInSFTPCommandParams } from '@termlnk/ui';
import type { Observable } from 'rxjs';
import { createIdentifier, Disposable } from '@termlnk/core';
import { BehaviorSubject } from 'rxjs';

/** A remote file to show, kept until a pane connected to its host picks it up. */
export interface ISFTPRevealService {
  readonly request$: Observable<Nullable<IRevealInSFTPCommandParams>>;
  request(target: IRevealInSFTPCommandParams): void;
  clear(): void;
}
export const ISFTPRevealService = createIdentifier<ISFTPRevealService>('sftp-ui.sftp-reveal-service');

export class SFTPRevealService extends Disposable implements ISFTPRevealService {
  private readonly _request$ = new BehaviorSubject<Nullable<IRevealInSFTPCommandParams>>(null);
  readonly request$: Observable<Nullable<IRevealInSFTPCommandParams>> = this._request$.asObservable();

  request(target: IRevealInSFTPCommandParams): void {
    this._request$.next(target);
  }

  clear(): void {
    this._request$.next(null);
  }

  override dispose(): void {
    super.dispose();
    this._request$.complete();
  }
}
