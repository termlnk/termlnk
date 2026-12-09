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
import type { ShiftEnterBehavior } from '@termlnk/terminal';
import type { IIMEState } from '@termlnk/ui';
import type { Terminal } from '@xterm/xterm';
import type { Observable } from 'rxjs';
import { createIdentifier, EventSubject, toDisposable } from '@termlnk/core';
import { DEFAULT_TERMINAL_CONFIG, ITerminalConfigService } from '@termlnk/terminal';
import { DOMEventObserver, fromEvent } from '@termlnk/ui';
import { encodeShiftEnter, isAsciiPunctuationKey, isShiftEnterKey } from './key-utils';
import { KeyboardProtocolState } from './keyboard-protocol-state';

export enum TerminalKeyIntent {
  /** Normal text input — let xterm handle encoding. */
  SendText = 'SendText',
  /** Ctrl / Meta / Alt combo — let xterm handle encoding. */
  SendControlSequence = 'SendControlSequence',
  /** Bypass xterm so the browser / IME can emit the actual character. */
  BypassToIME = 'BypassToIME',
}

export interface ITerminalInputEvent {
  intent: TerminalKeyIntent;
  data?: string;
  originalEvent: KeyboardEvent;
}

export interface ITerminalInputService extends IDisposable {
  readonly onKeyDown$: EventSubject<KeyboardEvent>;
  readonly onKeyUp$: EventSubject<KeyboardEvent>;
  readonly onCompositionStart$: EventSubject<CompositionEvent>;
  readonly onCompositionUpdate$: EventSubject<CompositionEvent>;
  readonly onCompositionEnd$: EventSubject<CompositionEvent>;
  readonly onFocus$: EventSubject<FocusEvent>;
  readonly onBlur$: EventSubject<FocusEvent>;
  readonly imeState$: Observable<IIMEState>;
  readonly isComposing: boolean;
  readonly preeditText: string;

  readonly onInput$: EventSubject<ITerminalInputEvent>;
  resolveKeyIntent(event: KeyboardEvent): TerminalKeyIntent;
  createTerminalBinding(terminal: Terminal, onData: (data: string) => void): IDisposable;
}
export const ITerminalInputService = createIdentifier<ITerminalInputService>('terminal-ui.terminal-input-service');

export class TerminalInputService extends DOMEventObserver implements ITerminalInputService {
  readonly onInput$ = new EventSubject<ITerminalInputEvent>();

  private _shiftEnter: ShiftEnterBehavior = DEFAULT_TERMINAL_CONFIG.input.shiftEnter;

  constructor(
    @ITerminalConfigService private readonly _terminalConfigService: ITerminalConfigService
  ) {
    super();
    this.disposeWithMe(this._terminalConfigService.watch('input').subscribe((config) => {
      this._shiftEnter = config.shiftEnter;
    }));
  }

  resolveKeyIntent(event: KeyboardEvent): TerminalKeyIntent {
    if (isShiftEnterKey(event) && !event.isComposing) {
      return TerminalKeyIntent.SendText;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) {
      return TerminalKeyIntent.SendControlSequence;
    }

    if (isAsciiPunctuationKey(event.key)) {
      return TerminalKeyIntent.BypassToIME;
    }

    return TerminalKeyIntent.SendText;
  }

  createTerminalBinding(terminal: Terminal, onData: (data: string) => void): IDisposable {
    const shiftEnter = this._shiftEnter;
    const protocolState = shiftEnter === 'protocol' ? this._enableKeyboardProtocol(terminal) : null;

    terminal.attachCustomKeyEventHandler((event: KeyboardEvent): boolean => {
      if (event.type !== 'keydown') {
        return true;
      }

      const intent = this.resolveKeyIntent(event);

      const inputEvent: ITerminalInputEvent = {
        intent,
        originalEvent: event,
      };

      if (intent === TerminalKeyIntent.SendText && isShiftEnterKey(event)) {
        const encoded = encodeShiftEnter(shiftEnter, protocolState);
        if (encoded === null) {
          this.onInput$.emitEvent(inputEvent);
          return true;
        }
        inputEvent.data = encoded;
        onData(encoded);
        event.preventDefault();
        this.onInput$.emitEvent(inputEvent);
        return false;
      }

      if (intent === TerminalKeyIntent.SendControlSequence) {
        this.onInput$.emitEvent(inputEvent);
        return true;
      }

      if (intent === TerminalKeyIntent.BypassToIME) {
        this.onInput$.emitEvent(inputEvent);
        return false;
      }

      this.onInput$.emitEvent(inputEvent);
      return true;
    });

    const textarea = terminal.textarea;
    const compositionDisposable = textarea
      ? this._bindCompositionEvents(textarea)
      : toDisposable(() => {});

    return toDisposable(() => {
      compositionDisposable.dispose();
      protocolState?.dispose();
    });
  }

  private _enableKeyboardProtocol(terminal: Terminal): KeyboardProtocolState {
    // xterm only answers kitty queries and encodes CSI u once this is on.
    terminal.options.vtExtensions = { ...terminal.options.vtExtensions, kittyKeyboard: true };
    return new KeyboardProtocolState(terminal);
  }

  override dispose(): void {
    this.onInput$.complete();
    super.dispose();
  }

  private _bindCompositionEvents(element: HTMLTextAreaElement): IDisposable {
    const d1 = fromEvent(element as unknown as HTMLElement, 'compositionstart', (e) => this.triggerCompositionStart(e as CompositionEvent));
    const d2 = fromEvent(element as unknown as HTMLElement, 'compositionupdate', (e) => this.triggerCompositionUpdate(e as CompositionEvent));
    const d3 = fromEvent(element as unknown as HTMLElement, 'compositionend', (e) => this.triggerCompositionEnd(e as CompositionEvent));

    return toDisposable(() => {
      d1.dispose();
      d2.dispose();
      d3.dispose();
    });
  }
}
