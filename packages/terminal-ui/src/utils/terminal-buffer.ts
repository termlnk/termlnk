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

import type { IBuffer, Terminal } from '@xterm/xterm';

export interface IBufferCell {
  /** Zero-based column. */
  column: number;
  /** Zero-based line in the whole buffer, scrollback included. */
  line: number;
}

export interface ILogicalLine {
  text: string;
  startLine: number;
  /** Exclusive. */
  endLine: number;
  /** Index into `text` of the character drawn at a cell; -1 past the end of the text. */
  offsetAt(cell: IBufferCell): number;
}

/** Joins the wrapped rows that `line` belongs to. */
export function readLogicalLine(buffer: IBuffer, line: number): ILogicalLine {
  let startLine = line;
  while (startLine > 0 && buffer.getLine(startLine)?.isWrapped) {
    startLine--;
  }

  let text = '';
  const offsets: number[][] = [];
  let endLine = startLine;
  do {
    const row = buffer.getLine(endLine);
    const rowOffsets: number[] = [];
    for (let column = 0; column < (row?.length ?? 0); column++) {
      const cell = row!.getCell(column)!;
      // The second half of a wide character has width 0 and belongs to the character before it.
      if (cell.getWidth() === 0) {
        rowOffsets.push(rowOffsets.at(-1) ?? -1);
        continue;
      }
      rowOffsets.push(text.length);
      text += cell.getChars() || ' ';
    }
    offsets.push(rowOffsets);
    endLine++;
  } while (buffer.getLine(endLine)?.isWrapped);

  return {
    text,
    startLine,
    endLine,
    offsetAt: (cell) => offsets[cell.line - startLine]?.[cell.column] ?? -1,
  };
}

export function cellFromMouseEvent(terminal: Terminal, event: MouseEvent): IBufferCell | null {
  const rect = terminal.element?.querySelector('.xterm-screen')?.getBoundingClientRect();
  if (!rect || rect.width === 0 || rect.height === 0) {
    return null;
  }
  const column = Math.floor((event.clientX - rect.left) / (rect.width / terminal.cols));
  const row = Math.floor((event.clientY - rect.top) / (rect.height / terminal.rows));
  if (column < 0 || column >= terminal.cols || row < 0 || row >= terminal.rows) {
    return null;
  }
  return { column, line: terminal.buffer.active.viewportY + row };
}

export function isCellSelected(terminal: Terminal, cell: IBufferCell): boolean {
  const selection = terminal.getSelectionPosition();
  if (!selection) {
    return false;
  }
  const { start, end } = selection;
  const isAfterStart = cell.line > start.y || (cell.line === start.y && cell.column >= start.x);
  const isBeforeEnd = cell.line < end.y || (cell.line === end.y && cell.column < end.x);
  return isAfterStart && isBeforeEnd;
}
