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

/** A finished command, read back from the terminal buffer. */
export interface ITerminalCommandBlock {
  command: string;
  output: string;
  exitCode: number;
  cwd: string;
}

/** What the pointer was on when the menu opened. */
export type TerminalMenuTarget
  = | { kind: 'selection'; text: string }
    | { kind: 'link'; url: string }
    | { kind: 'path'; path: string; label: string }
    | { kind: 'command'; block: ITerminalCommandBlock };

export interface ITerminalMenuHandle {
  /** Goes through xterm so bracketed paste applies. */
  paste(text: string): void;
  /** Pastes the command and presses Enter. */
  run(command: string): void;
  clear(): void;
  /** Only set for sessions that can be re-established in place. */
  reconnect?(): void;
}

export interface ITerminalMenuContext {
  sessionId: string;
  sessionType: string;
  hostId: string;
  selection: string;
  target: TerminalMenuTarget | null;
  /** The shell is waiting at its prompt, so a pasted command would run. */
  isAtPrompt: boolean;
  terminal: ITerminalMenuHandle;
}
