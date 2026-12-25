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

import type { IBuffer, IMarker, Terminal } from '@xterm/xterm';
import type { ITerminalCommandBlock } from '../../models/terminal-menu-context.model';
import { Disposable } from '@termlnk/core';
import { decodeOsc633CommandLine, parseOsc633 } from '@termlnk/terminal';
import { BehaviorSubject, Subject } from 'rxjs';
import { readLogicalLine } from '../../utils/terminal-buffer';

interface ITrackedCommand {
  prompt: IMarker;
  output: IMarker;
  end: IMarker;
  /** Length of output on the end marker's line; the next prompt may follow it on the same line. */
  tailLength: number;
  command: string;
  exitCode: number;
  cwd: string;
}

/** Marker appended by the agent's run tool; it is not part of the command the user sees. */
const AGENT_RUN_MARKER_RE = /[\s;]*printf '\\033\]633;R;tl-[0-9a-f]+;%d\\007' \$\?$/;

/** Maps buffer lines to shell commands from the OSC 633 marks the shell integration prints. */
export class TerminalCommandTracker extends Disposable {
  private _commands: ITrackedCommand[] = [];
  private _prompt: IMarker | null = null;
  private _output: IMarker | null = null;
  private _commandLine = '';
  private _commandCwd = '';

  private readonly _cwd$ = new BehaviorSubject('');
  readonly cwd$ = this._cwd$.asObservable();
  get cwd(): string { return this._cwd$.getValue(); }

  private _isAtPrompt = false;
  get isAtPrompt(): boolean { return this._isAtPrompt; }

  /** The command that is executing right now; empty at a prompt. */
  get runningCommand(): string { return this._output ? this._commandLine : ''; }

  private readonly _commandStarted$ = new Subject<void>();
  readonly commandStarted$ = this._commandStarted$.asObservable();

  constructor(private readonly _terminal: Terminal) {
    super();

    this.disposeWithMe(this._terminal.parser.registerOscHandler(633, (data) => {
      this._handleMark(data);
      return false;
    }));
  }

  override dispose(): void {
    super.dispose();
    this._commandStarted$.complete();
    this._cwd$.complete();
    this._commands = [];
    this._prompt = null;
    this._output = null;
  }

  /** Forgets the state of a shell that went away; finished commands stay addressable. */
  endShell(): void {
    this._prompt = null;
    this._output = null;
    this._commandLine = '';
    this._cwd$.next('');
    this._isAtPrompt = false;
  }

  getCommandAt(line: number): ITerminalCommandBlock | null {
    const buffer = this._terminal.buffer.active;
    if (buffer.type !== 'normal') {
      return null;
    }

    const tracked = this._commands.findLast((command) => isAlive(command) && command.prompt.line <= line && line < outputEnd(command));
    if (!tracked) {
      return null;
    }
    return {
      command: tracked.command,
      output: readOutput(buffer, tracked),
      exitCode: tracked.exitCode,
      cwd: tracked.cwd,
    };
  }

  private _handleMark(data: string): void {
    const event = parseOsc633(data);
    switch (event?.type) {
      case 'A':
        this._prompt = this._terminal.registerMarker(0);
        this._output = null;
        this._isAtPrompt = true;
        break;
      case 'C':
        // Clearing the screen disposes the marker while the prompt itself is redrawn.
        if (!this._prompt || this._prompt.isDisposed) {
          this._prompt = this._terminal.registerMarker(-1);
        }
        this._output = this._terminal.registerMarker(0);
        this._commandCwd = this.cwd;
        this._isAtPrompt = false;
        this._commandStarted$.next();
        break;
      case 'E':
        this._commandLine = decodeOsc633CommandLine(event.commandLine).replace(AGENT_RUN_MARKER_RE, '').trim();
        break;
      case 'D':
        this._finishCommand(event.exitCode);
        break;
      case 'P':
        if (event.key === 'Cwd') {
          this._cwd$.next(event.value);
        }
        break;
    }
  }

  private _finishCommand(exitCode: number): void {
    const prompt = this._prompt;
    const output = this._output;
    const command = this._commandLine;
    this._prompt = null;
    this._output = null;
    this._commandLine = '';
    if (!prompt || !output || !command) {
      return;
    }

    const buffer = this._terminal.buffer.active;
    const cursor = { line: buffer.baseY + buffer.cursorY, column: buffer.cursorX };
    const lastLine = readLogicalLine(buffer, cursor.line);
    const cursorOffset = lastLine.offsetAt(cursor);

    this._commands = this._commands.filter(isAlive);
    this._commands.push({
      prompt,
      output,
      end: this._terminal.registerMarker(0),
      tailLength: cursorOffset === -1 ? lastLine.text.length : cursorOffset,
      command,
      exitCode,
      cwd: this._commandCwd,
    });
  }
}

function isAlive(command: ITrackedCommand): boolean {
  return !command.prompt.isDisposed && !command.output.isDisposed && !command.end.isDisposed;
}

function outputEnd(command: ITrackedCommand): number {
  return command.tailLength > 0 ? command.end.line + 1 : command.end.line;
}

function readOutput(buffer: IBuffer, command: ITrackedCommand): string {
  const lines: string[] = [];
  const end = outputEnd(command);
  let line = command.output.line;
  while (line < end) {
    const logical = readLogicalLine(buffer, line);
    const isTail = command.tailLength > 0 && logical.endLine >= end;
    lines.push((isTail ? logical.text.slice(0, command.tailLength) : logical.text).trimEnd());
    line = logical.endLine;
  }

  // zsh flags output without a trailing newline by printing an inverse `%` (or `#` for root).
  const lastLine = buffer.getLine(end - 1);
  if (lastLine && lines.length > 0) {
    const width = lastLine.translateToString(true).length;
    const lastCell = lastLine.getCell(width - 1);
    if (lastCell?.isInverse() && ['%', '#'].includes(lastCell.getChars())) {
      lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1);
    }
  }
  return lines.join('\n').trimEnd();
}
