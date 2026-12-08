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
import type { ISettingsState } from '../../models/settings.state';
import { Disposable } from '@termlnk/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { SettingsTab } from '../../models/settings.state';

export class SettingsService extends Disposable {
  private readonly _state$ = new BehaviorSubject<ISettingsState>({ open: false, activeTab: SettingsTab.APPEARANCE });
  readonly state$: Observable<ISettingsState> = this._state$.asObservable();

  private readonly _stateUpdate$ = new Subject<Partial<ISettingsState>>();
  readonly stateUpdate$: Observable<Partial<ISettingsState>> = this._stateUpdate$.asObservable();

  get state(): ISettingsState {
    return this._state$.getValue();
  }

  override dispose(): void {
    super.dispose();
    this._state$.complete();
    this._stateUpdate$.complete();
  }

  start(options?: Partial<ISettingsState>): void {
    this._changeState({
      open: true,
      activeTab: SettingsTab.APPEARANCE,
      ...options,
    });
  }

  setActiveTab(tabId: string): void {
    this._changeState({ activeTab: tabId });
  }

  terminate(): void {
    this._changeState({ open: false });
  }

  private _changeState(changes: Partial<ISettingsState>): void {
    const current = this.state;
    const changed: Partial<ISettingsState> = {};
    for (const key of Object.keys(changes) as Array<keyof ISettingsState>) {
      const value = changes[key];
      if (value !== undefined && value !== current[key]) {
        (changed as Record<string, unknown>)[key] = value;
      }
    }
    if (Object.keys(changed).length === 0) {
      return;
    }
    this._state$.next({ ...current, ...changed });
    this._stateUpdate$.next(changed);
  }
}
