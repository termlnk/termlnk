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

import type { IDisposable, Terminal } from '@xterm/xterm';

interface IXtermInternals {
  _core: {
    coreService: {
      /** Fires right before `onData` when the data comes from the user. */
      onUserInput: (listener: () => void) => IDisposable;
    };
  };
}

/** `Terminal.onData` with the origin of the data, which xterm tracks but does not expose. */
export function listenTerminalInput(terminal: Terminal, listener: (data: string, isUserInput: boolean) => void): IDisposable {
  let isUserInput = false;
  const userInputSub = (terminal as unknown as IXtermInternals)._core.coreService.onUserInput(() => {
    isUserInput = true;
  });
  const dataSub = terminal.onData((data) => {
    const wasUserInput = isUserInput;
    isUserInput = false;
    listener(data, wasUserInput);
  });
  return {
    dispose: () => {
      userInputSub.dispose();
      dataSub.dispose();
    },
  };
}
