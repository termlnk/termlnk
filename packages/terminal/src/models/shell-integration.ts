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

/** Uses line numbers instead of xterm.js IMarker for cross-environment compatibility. */

export interface ITerminalCommand {
  id: string;
  command: string;
  /** ANSI-stripped when produced by the main-process CommandBlockTracker. */
  output: string;
  exitCode: number;
  cwd: string;
  startLine: number | null;
  endLine: number | null;
  timestamp: {
    start: number;
    end: number;
  };
  duration: number;
  sessionId: string;
  /** Monotonically increasing sequence number within the session (main-process tracker) */
  seq?: number;
  /** ANSI preserved; disabled by default to save memory. */
  outputRaw?: string;
  /** Before any truncation. */
  outputTotalBytes?: number;
  outputTruncated?: boolean;
  /**
   * How completion was detected: true = the shell's own OSC 633 C/D hooks;
   * false = the OSC 633;R marker of an agent-wrapped command (hooks were not
   * active in the foreground shell).
   */
  shellIntegrated?: boolean;
}

/** OSC 633 event types (includes Termlnk-private Q and R) */
export type OscEventType = 'A' | 'B' | 'C' | 'D' | 'E' | 'P' | 'Q' | 'R';

export interface IOscEvent {
  /**
   * Event type: A=PromptStart, B=PromptEnd, C=CommandStart, D=CommandEnd,
   * E=CommandLine, P=Property, Q=NaturalLanguageQuery, R=RunEnd (Termlnk private).
   */
  type: OscEventType;
  args: string[];
}
