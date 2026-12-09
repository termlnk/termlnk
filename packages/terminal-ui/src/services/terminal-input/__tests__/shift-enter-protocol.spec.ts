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

import type { ITerminalConfigService } from '@termlnk/terminal';
import { Terminal } from '@xterm/xterm';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeShiftEnter } from '../key-utils';
import { KeyboardProtocolState } from '../keyboard-protocol-state';
import { TerminalInputService } from '../terminal-input.service';

function write(term: Terminal, data: string): Promise<void> {
  return new Promise((resolve) => term.write(data, resolve));
}

describe('shift+enter in protocol mode', () => {
  describe('keyboardProtocolState', () => {
    let term: Terminal;
    let state: KeyboardProtocolState;

    beforeEach(() => {
      term = new Terminal({ allowProposedApi: true, vtExtensions: { kittyKeyboard: true } });
      state = new KeyboardProtocolState(term);
    });

    afterEach(() => {
      state.dispose();
      term.dispose();
    });

    it('falls back to LF while no keyboard protocol is enabled', () => {
      expect(encodeShiftEnter('protocol', state)).toBe('\n');
    });

    it('defers to xterm once kitty flags are pushed, and falls back after pop', async () => {
      await write(term, '\x1B[>1u');
      expect(state.kittyFlags).toBe(1);
      expect(encodeShiftEnter('protocol', state)).toBeNull();

      await write(term, '\x1B[<u');
      expect(state.kittyFlags).toBe(0);
      expect(encodeShiftEnter('protocol', state)).toBe('\n');
    });

    it('keeps kitty flags per screen and clears them on RIS', async () => {
      await write(term, '\x1B[?1049h\x1B[>1u');
      expect(state.kittyFlags).toBe(1);
      await write(term, '\x1B[?1049l');
      expect(state.kittyFlags).toBe(0);
      await write(term, '\x1B[?1049h');
      expect(state.kittyFlags).toBe(1);
      await write(term, '\x1Bc');
      expect(state.kittyFlags).toBe(0);
    });

    it('encodes modifyOtherKeys level 2 as CSI 27;2;13~', async () => {
      await write(term, '\x1B[>4;2m');
      expect(encodeShiftEnter('protocol', state)).toBe('\x1B[27;2;13~');
      await write(term, '\x1B[>4m');
      expect(encodeShiftEnter('protocol', state)).toBe('\n');
    });
  });

  it('ignores protocol state for the fixed behaviors', () => {
    const active = { kittyFlags: 1, modifyOtherKeys: 2 };
    expect(encodeShiftEnter('lf', active)).toBe('\n');
    expect(encodeShiftEnter('crlf', active)).toBe('\r\n');
  });

  describe('terminal binding', () => {
    beforeEach(() => {
      // happy-dom has no canvas; xterm only needs it for glyph width measurement.
      vi.stubGlobal('OffscreenCanvas', undefined);
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(new Proxy({}, { get: () => () => ({ width: 1 }) }) as never);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it('sends LF, then xterm CSI 13;2u once the program pushes kitty flags', async () => {
      const config = { watch: () => of({ shiftEnter: 'protocol' }) };
      const service = new TerminalInputService(config as unknown as ITerminalConfigService);
      const term = new Terminal({ allowProposedApi: true });
      term.open(document.body.appendChild(document.createElement('div')));
      const sent: string[] = [];
      term.onData((data) => sent.push(data));
      const binding = service.createTerminalBinding(term, (data) => sent.push(data));
      const pressShiftEnter = () => term.textarea!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, shiftKey: true, bubbles: true }));

      pressShiftEnter();
      await write(term, '\x1B[>1u');
      pressShiftEnter();

      expect(sent).toEqual(['\n', '\x1B[13;2u']);
      binding.dispose();
      term.dispose();
      service.dispose();
    });
  });
});
