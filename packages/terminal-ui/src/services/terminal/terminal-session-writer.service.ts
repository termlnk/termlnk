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

import type { IDisposable, Nullable } from '@termlnk/core';
import type { Observable } from 'rxjs';
import { createIdentifier, Disposable, toDisposable } from '@termlnk/core';
import { BehaviorSubject, combineLatest, distinctUntilChanged, filter, firstValueFrom, map } from 'rxjs';
import { ITerminalUIService } from './terminal-ui.service';

/** Sends raw input to a session, exactly as if typed into its terminal. */
export type TerminalSessionWriter = (sessionId: string, data: string) => Promise<void>;

/**
 * Lets features outside the terminal views send input to a session without
 * knowing its transport: each session type registers how its input is written.
 */
export interface ITerminalSessionWriterService {
  /** Active session id while it is ready and its type has a writer; null otherwise. */
  readonly writableActiveSessionId$: Observable<Nullable<string>>;
  registerWriter(type: string, writer: TerminalSessionWriter): IDisposable;
  getWritableActiveSessionId(): Nullable<string>;
  /**
   * Resolves true once the session is ready for input, or false if it is closed
   * or its type has no writer. Failed connections keep waiting so a retry still counts.
   */
  whenWritable(sessionId: string): Promise<boolean>;
  write(sessionId: string, data: string): Promise<void>;
}
export const ITerminalSessionWriterService = createIdentifier<ITerminalSessionWriterService>('terminal-ui.terminal-session-writer-service');

export class TerminalSessionWriterService extends Disposable implements ITerminalSessionWriterService {
  private readonly _writers$ = new BehaviorSubject<ReadonlyMap<string, TerminalSessionWriter>>(new Map());

  readonly writableActiveSessionId$: Observable<Nullable<string>>;

  constructor(
    @ITerminalUIService private readonly _terminalUIService: ITerminalUIService
  ) {
    super();

    this.writableActiveSessionId$ = combineLatest([
      this._terminalUIService.sessions$,
      this._terminalUIService.activeSessionId$,
      this._writers$,
    ]).pipe(
      map(() => this.getWritableActiveSessionId()),
      distinctUntilChanged()
    );
  }

  override dispose(): void {
    super.dispose();
    this._writers$.complete();
  }

  registerWriter(type: string, writer: TerminalSessionWriter): IDisposable {
    this._writers$.next(new Map(this._writers$.getValue()).set(type, writer));
    return toDisposable(() => {
      // Identity guard: a later registration for the same type replaces ours.
      if (this._writers$.getValue().get(type) !== writer) {
        return;
      }
      const next = new Map(this._writers$.getValue());
      next.delete(type);
      this._writers$.next(next);
    });
  }

  getWritableActiveSessionId(): Nullable<string> {
    const sessionId = this._terminalUIService.getActiveSessionId();
    if (!sessionId) {
      return null;
    }
    const session = this._terminalUIService.getSession(sessionId);
    if (session?.status !== 'ready' || !this._writers$.getValue().has(session.type)) {
      return null;
    }
    return sessionId;
  }

  whenWritable(sessionId: string): Promise<boolean> {
    return firstValueFrom(
      combineLatest([this._terminalUIService.sessions$, this._writers$]).pipe(
        map(([sessions, writers]) => {
          const session = sessions.find((s) => s.id === sessionId);
          if (!session || !writers.has(session.type)) {
            return false;
          }
          return session.status === 'ready' ? true : null;
        }),
        filter((writable): writable is boolean => writable !== null)
      ),
      { defaultValue: false }
    );
  }

  async write(sessionId: string, data: string): Promise<void> {
    const session = this._terminalUIService.getSession(sessionId);
    const writer = session ? this._writers$.getValue().get(session.type) : undefined;
    if (!writer) {
      throw new Error(`Session "${sessionId}" does not accept input.`);
    }
    await writer(sessionId, data);
  }
}
