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
import type { Terminal } from '@xterm/xterm';

const KITTY_STACK_LIMIT = 16;
const ALT_SCREEN_MODES = new Set([47, 1047, 1049]);
const MODIFY_OTHER_KEYS_RESOURCE = 4;

/**
 * Mirrors the keyboard protocols a running program enabled, since xterm keeps
 * its kitty flags private and does not implement modifyOtherKeys at all.
 * Kitty state follows xterm's own InputHandler: per-screen stacks, flags
 * swapped on alt-screen switches, cleared by RIS and DECSTR.
 */
export class KeyboardProtocolState implements IDisposable {
  private _kittyFlags = 0;
  private _mainKittyFlags = 0;
  private _altKittyFlags = 0;
  private _mainKittyStack: number[] = [];
  private _altKittyStack: number[] = [];
  private _modifyOtherKeys = 0;
  private readonly _disposables: IDisposable[];

  constructor(private readonly _terminal: Terminal) {
    const { parser } = _terminal;
    this._disposables = [
      parser.registerCsiHandler({ prefix: '=', final: 'u' }, (params) => this._observe(() => this._kittySet(params))),
      parser.registerCsiHandler({ prefix: '>', final: 'u' }, (params) => this._observe(() => this._kittyPush(params))),
      parser.registerCsiHandler({ prefix: '<', final: 'u' }, (params) => this._observe(() => this._kittyPop(params))),
      parser.registerCsiHandler({ prefix: '?', final: 'h' }, (params) => this._observe(() => this._switchScreen(params, true))),
      parser.registerCsiHandler({ prefix: '?', final: 'l' }, (params) => this._observe(() => this._switchScreen(params, false))),
      parser.registerCsiHandler({ prefix: '>', final: 'm' }, (params) => this._observe(() => this._setModifyOtherKeys(params))),
      parser.registerCsiHandler({ prefix: '>', final: 'n' }, (params) => this._observe(() => this._disableModifyOtherKeys(params))),
      parser.registerCsiHandler({ intermediates: '!', final: 'p' }, () => this._observe(() => this._reset())),
      parser.registerEscHandler({ final: 'c' }, () => this._observe(() => this._reset())),
    ];
  }

  /** Kitty progressive enhancement flags of the active screen; 0 means legacy encoding. */
  get kittyFlags(): number {
    return this._kittyFlags;
  }

  get modifyOtherKeys(): number {
    return this._modifyOtherKeys;
  }

  dispose(): void {
    this._disposables.forEach((d) => d.dispose());
    this._disposables.length = 0;
  }

  // Returning false lets xterm run its own handler for the same sequence.
  private _observe(update: () => void): false {
    update();
    return false;
  }

  private _kittySet(params: (number | number[])[]): void {
    const flags = param(params, 0);
    const mode = params.length > 1 ? (param(params, 1) || 1) : 1;
    switch (mode) {
      case 1:
        this._kittyFlags = flags;
        break;
      case 2:
        this._kittyFlags |= flags;
        break;
      case 3:
        this._kittyFlags &= ~flags;
        break;
    }
  }

  private _kittyPush(params: (number | number[])[]): void {
    const stack = this._activeKittyStack();
    if (stack.length >= KITTY_STACK_LIMIT) {
      stack.shift();
    }
    stack.push(this._kittyFlags);
    this._kittyFlags = param(params, 0);
  }

  private _kittyPop(params: (number | number[])[]): void {
    const stack = this._activeKittyStack();
    const count = Math.max(1, param(params, 0) || 1);
    for (let i = 0; i < count && stack.length > 0; i++) {
      this._kittyFlags = stack.pop()!;
    }
    if (stack.length === 0) {
      this._kittyFlags = 0;
    }
  }

  private _activeKittyStack(): number[] {
    return this._terminal.buffer.active.type === 'alternate' ? this._altKittyStack : this._mainKittyStack;
  }

  private _switchScreen(params: (number | number[])[], toAlt: boolean): void {
    for (const p of params) {
      if (typeof p !== 'number' || !ALT_SCREEN_MODES.has(p)) {
        continue;
      }
      if (toAlt) {
        this._mainKittyFlags = this._kittyFlags;
        this._kittyFlags = this._altKittyFlags;
      } else {
        this._altKittyFlags = this._kittyFlags;
        this._kittyFlags = this._mainKittyFlags;
      }
    }
  }

  private _setModifyOtherKeys(params: (number | number[])[]): void {
    if (param(params, 0) === MODIFY_OTHER_KEYS_RESOURCE) {
      this._modifyOtherKeys = param(params, 1);
    }
  }

  private _disableModifyOtherKeys(params: (number | number[])[]): void {
    if (param(params, 0) === MODIFY_OTHER_KEYS_RESOURCE) {
      this._modifyOtherKeys = 0;
    }
  }

  private _reset(): void {
    this._kittyFlags = 0;
    this._mainKittyFlags = 0;
    this._altKittyFlags = 0;
    this._mainKittyStack = [];
    this._altKittyStack = [];
    this._modifyOtherKeys = 0;
  }
}

function param(params: (number | number[])[], index: number): number {
  const value = params[index];
  return typeof value === 'number' ? value : 0;
}
