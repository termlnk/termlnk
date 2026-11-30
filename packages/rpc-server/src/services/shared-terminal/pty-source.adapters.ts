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

import type { ISSHSessionHandle } from '@termlnk/rpc';
import type { IPtySource } from '@termlnk/shared-terminal';
import type { Observable } from 'rxjs';
import type { PTYSession } from '../pty/pty-session';
import { Disposable } from '@termlnk/core';
import { map, Subject, takeUntil } from 'rxjs';

/** `write` is fire-and-forget: the session logs write errors internally. */
export class SSHPtySource extends Disposable implements IPtySource {
  readonly id: string;
  readonly title: string;
  readonly output$: Observable<Uint8Array>;
  readonly resize$: Observable<{ cols: number; rows: number }>;

  private readonly _stop$ = new Subject<void>();

  constructor(private readonly _session: ISSHSessionHandle) {
    super();
    this.id = _session.sessionId;
    this.title = _session.label || `ssh:${_session.sessionId.slice(0, 8)}`;
    this.output$ = _session.data$.pipe(takeUntil(this._stop$));
    this.resize$ = _session.resize$.pipe(takeUntil(this._stop$));
  }

  get cols(): number {
    return this._session.cols;
  }

  get rows(): number {
    return this._session.rows;
  }

  write(data: Uint8Array): void {
    void this._session.write(data);
  }

  resize(cols: number, rows: number): void {
    void this._session.resize(rows, cols);
  }

  override dispose(): void {
    super.dispose();
    this._stop$.next();
    this._stop$.complete();
  }
}

/** PTYSession exposes `write(string)` only, so incoming frames are decoded as UTF-8; binary payloads are not supported. */
export class LocalPtySource extends Disposable implements IPtySource {
  readonly id: string;
  readonly title: string;
  readonly output$: Observable<Uint8Array>;
  readonly resize$: Observable<{ cols: number; rows: number }>;

  private readonly _stop$ = new Subject<void>();
  private readonly _decoder = new TextDecoder();

  constructor(private readonly _session: PTYSession, title?: string) {
    super();
    this.id = _session.sessionId;
    this.title = title ?? `pty:${_session.sessionId.slice(0, 8)}`;
    this.output$ = _session.data$.pipe(
      map((buf) => new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)),
      takeUntil(this._stop$)
    );
    this.resize$ = _session.resize$.pipe(takeUntil(this._stop$));
  }

  get cols(): number {
    return this._session.cols;
  }

  get rows(): number {
    return this._session.rows;
  }

  write(data: Uint8Array): void {
    this._session.write(this._decoder.decode(data));
  }

  resize(cols: number, rows: number): void {
    this._session.resize(rows, cols);
  }

  override dispose(): void {
    super.dispose();
    this._stop$.next();
    this._stop$.complete();
  }
}
