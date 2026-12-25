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
export type RightClickBehavior = 'menu' | 'copy-paste';

export interface ITerminalInputConfig {
  shiftEnter: ShiftEnterBehavior;
  /** `copy-paste` copies the selection, or pastes when there is none; Shift+right-click still opens the menu. */
  rightClick: RightClickBehavior;
  copyOnSelect: boolean;
}

export const DEFAULT_TERMINAL_INPUT_CONFIG: ITerminalInputConfig = {
  shiftEnter: 'lf',
  rightClick: 'menu',
  copyOnSelect: false,
};

const SHIFT_ENTER_BEHAVIORS: ReadonlySet<ShiftEnterBehavior> = new Set(['lf', 'crlf', 'protocol']);
const RIGHT_CLICK_BEHAVIORS: ReadonlySet<RightClickBehavior> = new Set(['menu', 'copy-paste']);

export function normalizeTerminalInputConfig(value: Partial<ITerminalInputConfig> | null | undefined): ITerminalInputConfig {
  const defaults = DEFAULT_TERMINAL_INPUT_CONFIG;
  const shiftEnter = value?.shiftEnter;
  const rightClick = value?.rightClick;
  return {
    shiftEnter: shiftEnter && SHIFT_ENTER_BEHAVIORS.has(shiftEnter) ? shiftEnter : defaults.shiftEnter,
    rightClick: rightClick && RIGHT_CLICK_BEHAVIORS.has(rightClick) ? rightClick : defaults.rightClick,
    copyOnSelect: typeof value?.copyOnSelect === 'boolean' ? value.copyOnSelect : defaults.copyOnSelect,
  };
}
