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

import type { ITerminalAddon } from '@xterm/headless';
import { SerializeAddon } from '@xterm/addon-serialize';
import { Terminal } from '@xterm/headless';

/**
 * Per-session xterm-headless wrapper holding the authoritative semantic
 * terminal state (cursor, SGR, alt-buffer). See cloud-sync-architecture.md §5.3.
 */
export class HeadlessSession {
  private readonly _terminal: Terminal;
  private readonly _serialize: SerializeAddon;

  constructor(opts: { cols: number; rows: number; scrollback?: number }) {
    this._terminal = new Terminal({
      cols: opts.cols,
      rows: opts.rows,
      scrollback: opts.scrollback ?? 1000,
      allowProposedApi: true,
    });
    this._serialize = new SerializeAddon();
    // SerializeAddon is typed against `@xterm/xterm`; the headless interface is
    // structurally identical at runtime but TS treats them as distinct.
    this._terminal.loadAddon(this._serialize as unknown as ITerminalAddon);
  }

  get cols(): number {
    return this._terminal.cols;
  }

  get rows(): number {
    return this._terminal.rows;
  }

  write(chunk: Uint8Array): void {
    this._terminal.write(chunk);
  }

  resize(cols: number, rows: number): void {
    this._terminal.resize(cols, rows);
  }

  /**
   * `Terminal.write` parses asynchronously, so pending writes must drain first;
   * a zero-length write provides the flush callback.
   */
  async serialize(scrollback?: number): Promise<string> {
    await new Promise<void>((resolve) => {
      this._terminal.write('', () => resolve());
    });
    return this._serialize.serialize({ scrollback });
  }

  dispose(): void {
    this._serialize.dispose();
    this._terminal.dispose();
  }
}
