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
import type { ITerminalMenuContext } from '../../models/terminal-menu-context.model';
import { createIdentifier, Disposable } from '@termlnk/core';
import { IContextMenuService } from '@termlnk/ui';
import { BehaviorSubject } from 'rxjs';
import { TERMINAL_MENU } from './contextmenu-positions';

/** Holds what was right-clicked so menu items and their commands can act on it. */
export interface ITerminalContextMenuService {
  readonly context$: Observable<Nullable<ITerminalMenuContext>>;
  readonly context: Nullable<ITerminalMenuContext>;
  open(event: MouseEvent, context: ITerminalMenuContext): void;
  /** Drops the context of a session whose terminal is going away. */
  release(sessionId: string): void;
}
export const ITerminalContextMenuService = createIdentifier<ITerminalContextMenuService>('terminal-ui.terminal-context-menu-service');

export class TerminalContextMenuService extends Disposable implements ITerminalContextMenuService {
  private readonly _context$ = new BehaviorSubject<Nullable<ITerminalMenuContext>>(null);
  readonly context$: Observable<Nullable<ITerminalMenuContext>> = this._context$.asObservable();
  get context(): Nullable<ITerminalMenuContext> { return this._context$.getValue(); }

  constructor(
    @IContextMenuService private readonly _contextMenuService: IContextMenuService
  ) {
    super();
  }

  open(event: MouseEvent, context: ITerminalMenuContext): void {
    this._context$.next(context);
    this._contextMenuService.triggerContextMenu(event, TERMINAL_MENU);
  }

  release(sessionId: string): void {
    if (this.context?.sessionId === sessionId) {
      this._context$.next(null);
    }
  }

  override dispose(): void {
    super.dispose();
    this._context$.complete();
  }
}
