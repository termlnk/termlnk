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
import type { Observable } from 'rxjs';
import type { KeyCode } from './keycode';
import { createIdentifier, Disposable, ICommandService, IContextService, isEqual, Optional, toDisposable } from '@termlnk/core';
import { Subject } from 'rxjs';
import { fromGlobalEvent } from '../../common/event';
import { ILayoutService } from '../layout/layout.service';
import { IPlatformService } from '../platform/platform.service';
import { KeyCodeToChar, MetaKeys } from './keycode';

export interface IShortcutItem<P extends object = object> {
  /** Should reuse the corresponding {@link ICommand}'s id. */
  id: string;

  description?: string;

  /** If two shortcuts have the same binding, the one with higher priority would be check first. */
  priority?: number;

  preconditions?: (contextService: IContextService) => boolean;

  /**
   * @example { binding: KeyCode.ENTER | MetaKeys.ALT }
   */
  binding?: KeyCode | number;
  mac?: number;
  win?: number;
  linux?: number;

  /**
   * The shortcut item is rendered in the panel only if this is set.
   * @example { group: '10_global-shortcut' }
   */
  group?: string;

  /** Sent to {@link ICommandService.executeCommand} as the second parameter. */
  staticParameters?: P;
}

export const IShortcutService = createIdentifier<IShortcutService>('ui.shortcut.service');

export interface IShortcutService {
  shortcutChanged$: Observable<void>;

  /** Ignore all keyboard events until the returned disposable is disposed. */
  forceEscape(): IDisposable;

  forceDisable(): IDisposable;

  dispatch(e: KeyboardEvent): IShortcutItem<object> | undefined;

  registerShortcut(shortcut: IShortcutItem): IDisposable;

  /** For example `Ctrl+Enter`. */
  getShortcutDisplay(shortcut: IShortcutItem): string | null;

  /** With `params`, a shortcut bound to different static parameters is not a match. */
  getShortcutDisplayOfCommand(id: string, params?: object): string | null;

  getAllShortcuts(): IShortcutItem[];
}

export class ShortcutService extends Disposable implements IShortcutService {
  private readonly _shortCutMapping = new Map<number, Set<IShortcutItem>>();
  private readonly _commandIDMapping = new Map<string, Set<IShortcutItem>>();

  private readonly _shortcutChanged$ = new Subject<void>();
  readonly shortcutChanged$ = this._shortcutChanged$.asObservable();

  private _forceEscaped = false;

  private _forceDisabled = false;

  constructor(
    @ICommandService private readonly _commandService: ICommandService,
    @IPlatformService private readonly _platformService: IPlatformService,
    @IContextService private readonly _contextService: IContextService,
    @Optional(ILayoutService) private readonly _layoutService?: ILayoutService
  ) {
    super();

    this.disposeWithMe(
      fromGlobalEvent('keydown', (e: KeyboardEvent) => {
        this._resolveKeyboardEvent(e);
      }, {
        capture: true,
      })
    );
  }

  getAllShortcuts(): IShortcutItem[] {
    return Array.from(this._shortCutMapping.values(), (v) => [...v.values()])
      .flat();
  }

  registerShortcut(shortcut: IShortcutItem): IDisposable {
    const binding = this._getBindingFromItem(shortcut);
    if (!binding) {
      return toDisposable(() => {});
    }

    const bindingSet = this._shortCutMapping.get(binding);
    if (bindingSet) {
      bindingSet.add(shortcut);
    } else {
      this._shortCutMapping.set(binding, new Set([shortcut]));
    }

    const commandID = shortcut.id;
    const commandIDSet = this._commandIDMapping.get(commandID);
    if (commandIDSet) {
      commandIDSet.add(shortcut);
    } else {
      this._commandIDMapping.set(commandID, new Set([shortcut]));
    }

    this._emitShortcutChanged();
    return toDisposable(() => {
      this._shortCutMapping.get(binding)?.delete(shortcut);
      if (this._shortCutMapping.get(binding)?.size === 0) {
        this._shortCutMapping.delete(binding);
      }

      this._commandIDMapping.get(commandID)?.delete(shortcut);
      if (this._commandIDMapping.get(commandID)?.size === 0) {
        this._commandIDMapping.delete(commandID);
      }

      this._emitShortcutChanged();
    });
  }

  getShortcutDisplayOfCommand(id: string, params?: object): string | null {
    const shortcut = [...this._commandIDMapping.get(id) ?? []]
      .find((item) => !params || !item.staticParameters || isEqual(item.staticParameters, params));
    return shortcut ? this.getShortcutDisplay(shortcut) : null;
  }

  getShortcutDisplay(shortcut: IShortcutItem): string | null {
    const binding = this._getBindingFromItem(shortcut);
    if (!binding) {
      return null;
    }

    const ctrlKey = binding & MetaKeys.CTRL_COMMAND;
    const shiftKey = binding & MetaKeys.SHIFT;
    const altKey = binding & MetaKeys.ALT;
    const macCtrl = binding & MetaKeys.MAC_CTRL;

    const body = KeyCodeToChar[binding & 0xFF] ?? '<->';

    if (this._platformService.isMac) {
      return `${ctrlKey ? '⌘+' : ''}${shiftKey ? '⇧+' : ''}${altKey ? '⌥+' : ''}${macCtrl ? '⌃+' : ''}${body}`;
    }
    return `${ctrlKey ? 'Ctrl+' : ''}${shiftKey ? 'Shift+' : ''}${altKey ? 'Alt+' : ''}${body}`;
  }

  private _emitShortcutChanged(): void {
    this._shortcutChanged$.next();
  }

  forceEscape(): IDisposable {
    this._forceEscaped = true;
    return toDisposable(() => (this._forceEscaped = false));
  }

  forceDisable(): IDisposable {
    this._forceDisabled = true;
    return toDisposable(() => {
      this._forceDisabled = false;
    });
  }

  private _resolveKeyboardEvent(e: KeyboardEvent): void {
    const candidate = this.dispatch(e);
    if (candidate) {
      this._commandService.executeCommand(candidate.id, candidate.staticParameters);
      e.preventDefault();
      e.stopPropagation();
    }
  }

  dispatch(e: KeyboardEvent): IShortcutItem<object> | undefined {
    if (isIMEKeyboardEvent(e)) {
      return;
    }

    if (this._forceEscaped || this._forceDisabled) {
      return;
    }

    const target = e.target as HTMLElement;
    if (
      this._layoutService
      && target !== document.body
      && target !== document.documentElement
      && !this._layoutService.checkElementInCurrentContainers(target)
    ) {
      return;
    }
    const binding = this._deriveBindingFromEvent(e);
    if (binding === null) {
      return undefined;
    }

    const shortcuts = this._shortCutMapping.get(binding);
    if (shortcuts === undefined) {
      return undefined;
    }

    const candidateShortcut = [...shortcuts]
      .sort((s1, s2) => (s2.priority ?? 0) - (s1.priority ?? 0))
      .find((s) => s.preconditions?.(this._contextService) ?? true);

    return candidateShortcut;
  }

  private _getBindingFromItem(item: IShortcutItem): number | undefined {
    if (this._platformService.isMac && item.mac) {
      return item.mac;
    }

    if (this._platformService.isWindows && item.win) {
      return item.win;
    }

    if (this._platformService.isLinux && item.linux) {
      return item.linux;
    }

    return item.binding;
  }

  private _deriveBindingFromEvent(e: KeyboardEvent): number | null {
    const { shiftKey, metaKey, altKey, keyCode } = e;

    let binding = keyCode;

    if (shiftKey) {
      binding |= MetaKeys.SHIFT;
    }

    if (altKey) {
      binding |= MetaKeys.ALT;
    }

    const ctrlKey = this._platformService.isMac ? metaKey : e.ctrlKey;
    if (ctrlKey) {
      binding |= MetaKeys.CTRL_COMMAND;
    }

    if (this._platformService.isMac && e.ctrlKey) {
      binding |= MetaKeys.MAC_CTRL;
    }

    return binding;
  }
}

function isIMEKeyboardEvent(e: KeyboardEvent): boolean {
  return e.isComposing
    || e.key === 'Process'
    || e.key === 'Dead'
    || e.key === 'AltGraph'
    || e.keyCode === 229;
}
