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

import type { ILogService, LogLevel } from '@termlnk/core';
import type { ICreateWindowOptions, IWindowManagerService, IWindowState, WindowEvent } from '@termlnk/electron';
import type { Observable } from 'rxjs';
import { EMPTY, Subject } from 'rxjs';
import { vi } from 'vitest';

export class NoopLogService implements ILogService {
  debug(): void {}
  log(): void {}
  warn(): void {}
  error(): void {}
  deprecate(): void {}
  setLogLevel(_level: LogLevel): void {}
}

export class FakeWindowManagerService implements IWindowManagerService {
  readonly windowEventSubject = new Subject<Map<number, WindowEvent>>();
  readonly windowEvent$ = this.windowEventSubject.asObservable();
  readonly windowCreatedSubject = new Subject<number>();
  readonly windowCreated$ = this.windowCreatedSubject.asObservable();
  readonly windowState$: Observable<Map<number, IWindowState>> = EMPTY;
  readonly windowClosed$: Observable<number> = EMPTY;

  focusWindow = vi.fn(async (_id: number): Promise<void> => {});

  emit(id: number, event: WindowEvent): void {
    this.windowEventSubject.next(new Map([[id, event]]));
  }

  async getCurrentWindowId(): Promise<number> { return 1; }
  async createWindow(_url: string, _options?: ICreateWindowOptions): Promise<number> { return 1; }
  async hasWindow(_id: number): Promise<boolean> { return true; }
  async showWindow(_id: number): Promise<void> {}
  async hideWindow(_id: number): Promise<void> {}
  async maximizeWindow(_id: number): Promise<void> {}
  async minimizeWindow(_id: number): Promise<void> {}
  async closeWindow(_id: number): Promise<void> {}
  async destroyWindow(_id: number): Promise<void> {}
  async setAlwaysOnTop(_id: number, _flag: boolean): Promise<void> {}
  async toggleMaximizeWindow(_id: number): Promise<void> {}
  async toggleFullScreen(_id: number): Promise<void> {}
  async setOpacity(_id: number, _opacity: number): Promise<void> {}
  async setVibrancy(_id: number, _type: string | null): Promise<void> {}
  async setBackgroundMaterial(_id: number, _material: string): Promise<void> {}
  async getWindowState(_id: number): Promise<IWindowState> {
    throw new Error('not used');
  }

  getWindowState$(_id: number): Observable<IWindowState> { return EMPTY; }
  onWindowEvent$(_id: number, _event?: WindowEvent): Observable<WindowEvent> { return EMPTY; }
}
