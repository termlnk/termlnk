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

export type ShiftEnterBehavior = 'lf' | 'crlf' | 'protocol';

export interface ITerminalInputConfig {
  shiftEnter: ShiftEnterBehavior;
}

export const DEFAULT_TERMINAL_INPUT_CONFIG: ITerminalInputConfig = {
  shiftEnter: 'lf',
};

const SHIFT_ENTER_BEHAVIORS: ReadonlySet<ShiftEnterBehavior> = new Set(['lf', 'crlf', 'protocol']);

export function normalizeTerminalInputConfig(value: Partial<ITerminalInputConfig> | null | undefined): ITerminalInputConfig {
  const shiftEnter = value?.shiftEnter;
  return {
    shiftEnter: shiftEnter && SHIFT_ENTER_BEHAVIORS.has(shiftEnter) ? shiftEnter : DEFAULT_TERMINAL_INPUT_CONFIG.shiftEnter,
  };
}
