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

import { Terminal } from '@xterm/xterm';
import { describe, expect, it } from 'vitest';
import { listenTerminalInput } from '../terminal-input';

describe('listenTerminalInput', () => {
  it('tells user input from replies to terminal queries', async () => {
    const terminal = new Terminal({ allowProposedApi: true });
    const received: Array<[string, boolean]> = [];
    const subscription = listenTerminalInput(terminal, (data, isUserInput) => received.push([data, isUserInput]));

    terminal.input('ls');
    await new Promise<void>((resolve) => terminal.write('\x1B[6n', resolve));
    terminal.input('\r');

    expect(received).toEqual([['ls', true], ['\x1B[1;1R', false], ['\r', true]]);

    subscription.dispose();
    terminal.input('x');
    expect(received).toHaveLength(3);
    terminal.dispose();
  });
});
