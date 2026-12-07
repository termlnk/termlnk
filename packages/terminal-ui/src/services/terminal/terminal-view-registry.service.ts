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
import type { IXtermTheme } from '@termlnk/themes';
import type { ComponentType } from 'react';
import type { Observable } from 'rxjs';
import { createIdentifier, Disposable, toDisposable } from '@termlnk/core';
import { Subject } from 'rxjs';

export interface ITerminalViewProps {
  sessionId: string;
  hostId: string;
  hostName: string;
  theme?: IXtermTheme;
  allowTransparency?: boolean;
}

export interface ITerminalViewRegistry {
  registerView(type: string, component: ComponentType<ITerminalViewProps>): IDisposable;
  getView(type: string): ComponentType<ITerminalViewProps> | undefined;
  viewsChanged$: Observable<void>;
}
export const ITerminalViewRegistry = createIdentifier<ITerminalViewRegistry>('terminal-ui.terminal-view-registry');

export class TerminalViewRegistry extends Disposable implements ITerminalViewRegistry {
  private readonly _views = new Map<string, ComponentType<ITerminalViewProps>>();

  private readonly _viewsChanged$ = new Subject<void>();
  readonly viewsChanged$ = this._viewsChanged$.asObservable();

  override dispose(): void {
    super.dispose();
    this._viewsChanged$.complete();
  }

  registerView(type: string, component: ComponentType<ITerminalViewProps>): IDisposable {
    this._views.set(type, component);
    this._viewsChanged$.next();
    return toDisposable(() => {
      // Identity guard: a later registerView(type, other) silently replaces
      // ours; we must NOT delete that replacement on our own dispose.
      if (this._views.get(type) !== component) {
        return;
      }
      this._views.delete(type);
      this._viewsChanged$.next();
    });
  }

  getView(type: string): ComponentType<ITerminalViewProps> | undefined {
    return this._views.get(type);
  }
}
