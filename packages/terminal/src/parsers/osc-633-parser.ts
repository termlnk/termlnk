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

import type { ITerminalCommand } from '../models/shell-integration';

/**
 * A/B/C/D/E/P are defined by VS Code's shell integration spec.
 * Q and R are Termlnk-private extensions:
 * - Q carries natural-language queries intercepted by the shell before
 *   execution (e.g. zsh `accept-line` widget captures `# <query>` and emits
 *   OSC 633;Q;<base64>).
 * - R marks the end of a command the agent wrapped itself
 *   (`<cmd>; printf '\033]633;R;<runId>;%d\007' $?`). It works in shells
 *   without our hooks and never touches the A–E block of an outer shell.
 */
export type Osc633EventType = 'A' | 'B' | 'C' | 'D' | 'E' | 'P' | 'Q' | 'R';

export interface IOsc633Event {
  type: Osc633EventType;
}

export interface IPromptStartEvent extends IOsc633Event {
  type: 'A';
}

export interface IPromptEndEvent extends IOsc633Event {
  type: 'B';
}

export interface ICommandStartEvent extends IOsc633Event {
  type: 'C';
}

export interface ICommandEndEvent extends IOsc633Event {
  type: 'D';
  exitCode: number;
  command: ITerminalCommand | null;
}

export interface ICommandLineEvent extends IOsc633Event {
  type: 'E';
  commandLine: string;
}

export interface IPropertyEvent extends IOsc633Event {
  type: 'P';
  key: string;
  value: string;
}

/** Payload format: `Q;<base64>`, decoded as a UTF-8 query string. */
export interface INaturalLanguageQueryEvent extends IOsc633Event {
  type: 'Q';
  query: string;
}

/** Payload format: `R;<runId>;<exitCode>`. */
export interface IRunEndEvent extends IOsc633Event {
  type: 'R';
  runId: string;
  exitCode: number;
}

export type Osc633Event =
  | IPromptStartEvent
  | IPromptEndEvent
  | ICommandStartEvent
  | ICommandEndEvent
  | ICommandLineEvent
  | IPropertyEvent
  | INaturalLanguageQueryEvent
  | IRunEndEvent;

export function parseOsc633(data: string): Osc633Event | null {
  const [type, ...args] = data.split(';');

  switch (type as Osc633EventType) {
    case 'A': {
      return { type: 'A' };
    }

    case 'B': {
      return { type: 'B' };
    }

    case 'C': {
      return { type: 'C' };
    }

    case 'D': {
      const exitCode = Number.parseInt(args[0] || '0', 10);
      return { type: 'D', exitCode, command: null };
    }

    case 'E': {
      const commandLine = args.join(';');
      return { type: 'E', commandLine };
    }

    case 'P': {
      const propData = args.join(';');
      const eqIndex = propData.indexOf('=');
      if (eqIndex <= 0) {
        return null;
      }
      const key = propData.slice(0, eqIndex);
      const value = propData.slice(eqIndex + 1);
      return { type: 'P', key, value };
    }

    case 'Q': {
      const encoded = args.join(';');
      if (!encoded) {
        return null;
      }
      const query = decodeBase64Utf8(encoded);
      if (query === null) {
        return null;
      }
      return { type: 'Q', query };
    }

    case 'R': {
      const [runId, code] = args;
      const exitCode = Number.parseInt(code ?? '', 10);
      if (!runId || !Number.isFinite(exitCode)) {
        return null;
      }
      return { type: 'R', runId, exitCode };
    }

    default: {
      return null;
    }
  }
}

/**
 * OSC 633 `E` payloads escape `\` as `\\` and any other byte as `\xNN`
 * (VS Code spec). Reverse that so consumers see the command as typed.
 */
export function decodeOsc633CommandLine(encoded: string): string {
  return encoded.replace(/\\(?:\\|x([0-9a-f]{2}))/gi, (_match, hex: string | undefined) =>
    hex ? String.fromCharCode(Number.parseInt(hex, 16)) : '\\');
}

/** Avoids Buffer so it works in both Node and browser environments. */
function decodeBase64Utf8(encoded: string): string | null {
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return null;
  }
}
