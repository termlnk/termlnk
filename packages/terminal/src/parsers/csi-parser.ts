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

import type { CursorShape, EraseDisplayMode, EraseLineMode, TabClearMode } from '../models/csi';
import type { ICsiSequence } from './csi-stream-parser';

export interface ICursorUpCommand { type: 'CUU'; count: number }
export interface ICursorDownCommand { type: 'CUD'; count: number }
export interface ICursorForwardCommand { type: 'CUF'; count: number }
export interface ICursorBackwardCommand { type: 'CUB'; count: number }
export interface ICursorNextLineCommand { type: 'CNL'; count: number }
export interface ICursorPreviousLineCommand { type: 'CPL'; count: number }
export interface ICursorPositionCommand { type: 'CUP'; row: number; col: number }
export interface IHorizontalPositionAbsoluteCommand { type: 'HPA'; column: number }
export interface IHorizontalPositionRelativeCommand { type: 'HPR'; count: number }
export interface IVerticalPositionAbsoluteCommand { type: 'VPA'; row: number }
export interface IVerticalPositionRelativeCommand { type: 'VPR'; count: number }
export interface ICursorHorizontalTabCommand { type: 'CHT'; count: number }
export interface ICursorBackwardTabCommand { type: 'CBT'; count: number }

export interface IEraseInDisplayCommand { type: 'ED'; mode: EraseDisplayMode }
export interface IEraseInLineCommand { type: 'EL'; mode: EraseLineMode }
export interface IEraseCharacterCommand { type: 'ECH'; count: number }
export interface IDeleteCharacterCommand { type: 'DCH'; count: number }
export interface IDeleteLineCommand { type: 'DL'; count: number }
export interface IInsertLineCommand { type: 'IL'; count: number }
export interface IInsertCharacterCommand { type: 'ICH'; count: number }

export interface IScrollUpCommand { type: 'SU'; count: number }
export interface IScrollDownCommand { type: 'SD'; count: number }

export interface ISetTopBottomMarginsCommand { type: 'DECSTBM'; top: number; bottom: number }
export interface ISetLeftRightMarginsCommand { type: 'DECSLRM'; left: number; right: number }

export interface ITabClearCommand { type: 'TBC'; mode: TabClearMode }

export interface ISelectGraphicRenditionCommand { type: 'SGR'; params: number[] }

export interface IRepeatCharacterCommand { type: 'REP'; count: number }

export interface ISetModeCommand { type: 'SM'; params: number[]; isPrivate: boolean }
export interface IResetModeCommand { type: 'RM'; params: number[]; isPrivate: boolean }
export interface IRequestModeCommand { type: 'DECRQM'; mode: number; isPrivate: boolean }

export interface ISetCursorStyleCommand { type: 'DECSCUSR'; shape: CursorShape }

export interface IDeviceStatusReportCommand { type: 'DSR'; param: number; isPrivate: boolean }
export interface IDeviceAttributesPrimaryCommand { type: 'DA1' }
export interface IDeviceAttributesSecondaryCommand { type: 'DA2' }
export interface IDeviceAttributesTertiaryCommand { type: 'DA3' }
export interface IXtVersionCommand { type: 'XTVERSION' }
export interface IWindowManipulationCommand { type: 'XTWINOPS'; params: number[] }

/** CSI ? u */
export interface IKittyKeyboardQueryCommand { type: 'KITTY_KEYBOARD_QUERY' }
/** CSI > u */
export interface IKittyKeyboardPushCommand { type: 'KITTY_KEYBOARD_PUSH'; flags: number }
/** CSI < u */
export interface IKittyKeyboardPopCommand { type: 'KITTY_KEYBOARD_POP'; count: number }
/** CSI = u */
export interface IKittyKeyboardSetCommand { type: 'KITTY_KEYBOARD_SET'; flags: number; action: number }

export interface ISaveCursorCommand { type: 'DECSC' }
export interface IRestoreCursorCommand { type: 'DECRC' }

export interface ISelectCharProtectionCommand { type: 'DECSCA'; mode: number }

export interface IUnknownCsiCommand { type: 'UNKNOWN'; raw: ICsiSequence }

export type CsiCommand =
  | ICursorUpCommand | ICursorDownCommand | ICursorForwardCommand | ICursorBackwardCommand
  | ICursorNextLineCommand | ICursorPreviousLineCommand | ICursorPositionCommand
  | IHorizontalPositionAbsoluteCommand | IHorizontalPositionRelativeCommand
  | IVerticalPositionAbsoluteCommand | IVerticalPositionRelativeCommand
  | ICursorHorizontalTabCommand | ICursorBackwardTabCommand
  | IEraseInDisplayCommand | IEraseInLineCommand | IEraseCharacterCommand
  | IDeleteCharacterCommand | IDeleteLineCommand | IInsertLineCommand | IInsertCharacterCommand
  | IScrollUpCommand | IScrollDownCommand
  | ISetTopBottomMarginsCommand | ISetLeftRightMarginsCommand
  | ITabClearCommand
  | ISelectGraphicRenditionCommand
  | IRepeatCharacterCommand
  | ISetModeCommand | IResetModeCommand | IRequestModeCommand
  | ISetCursorStyleCommand
  | IDeviceStatusReportCommand
  | IDeviceAttributesPrimaryCommand | IDeviceAttributesSecondaryCommand | IDeviceAttributesTertiaryCommand
  | IXtVersionCommand | IWindowManipulationCommand
  | IKittyKeyboardQueryCommand | IKittyKeyboardPushCommand | IKittyKeyboardPopCommand | IKittyKeyboardSetCommand
  | ISaveCursorCommand | IRestoreCursorCommand
  | ISelectCharProtectionCommand
  | IUnknownCsiCommand;

/** A value of -1 means the parameter was omitted. */
function paramOrDefault(params: number[], index: number, defaultValue: number): number {
  if (index >= params.length) {
    return defaultValue;
  }
  const value = params[index];
  return value === -1 ? defaultValue : value;
}

function normalizeParams(params: number[], defaultValue: number): number[] {
  return params.map((p) => (p === -1 ? defaultValue : p));
}

export function parseCsi(seq: ICsiSequence): CsiCommand {
  const { params, intermediates, prefix, final: finalByte } = seq;

  switch (finalByte) {
    case 'A':
      return { type: 'CUU', count: paramOrDefault(params, 0, 1) };

    case 'B':
      return { type: 'CUD', count: paramOrDefault(params, 0, 1) };

    case 'C':
      return { type: 'CUF', count: paramOrDefault(params, 0, 1) };

    case 'D':
      return { type: 'CUB', count: paramOrDefault(params, 0, 1) };

    case 'E':
      return { type: 'CNL', count: paramOrDefault(params, 0, 1) };

    case 'F':
      return { type: 'CPL', count: paramOrDefault(params, 0, 1) };

    case 'G':
    case '`':
      return { type: 'HPA', column: paramOrDefault(params, 0, 1) };

    case 'H':
    case 'f':
      return {
        type: 'CUP',
        row: paramOrDefault(params, 0, 1),
        col: paramOrDefault(params, 1, 1),
      };

    case 'I':
      return { type: 'CHT', count: paramOrDefault(params, 0, 1) };

    case 'J':
      return { type: 'ED', mode: paramOrDefault(params, 0, 0) as EraseDisplayMode };

    case 'K':
      return { type: 'EL', mode: paramOrDefault(params, 0, 0) as EraseLineMode };

    case 'L':
      return { type: 'IL', count: paramOrDefault(params, 0, 1) };

    case 'M':
      return { type: 'DL', count: paramOrDefault(params, 0, 1) };

    case 'P':
      return { type: 'DCH', count: paramOrDefault(params, 0, 1) };

    case '@':
      return { type: 'ICH', count: paramOrDefault(params, 0, 1) };

    case 'S':
      return { type: 'SU', count: paramOrDefault(params, 0, 1) };

    case 'T':
      return { type: 'SD', count: paramOrDefault(params, 0, 1) };

    case 'X':
      return { type: 'ECH', count: paramOrDefault(params, 0, 1) };

    case 'Z':
      return { type: 'CBT', count: paramOrDefault(params, 0, 1) };

    case 'a':
      return { type: 'HPR', count: paramOrDefault(params, 0, 1) };

    case 'b':
      return { type: 'REP', count: paramOrDefault(params, 0, 1) };

    case 'c':
      if (prefix === '>') {
        return { type: 'DA2' };
      }
      if (prefix === '=') {
        return { type: 'DA3' };
      }
      return { type: 'DA1' };

    case 'd':
      return { type: 'VPA', row: paramOrDefault(params, 0, 1) };

    case 'e':
      return { type: 'VPR', count: paramOrDefault(params, 0, 1) };

    case 'g':
      return { type: 'TBC', mode: paramOrDefault(params, 0, 0) as TabClearMode };

    case 'h':
      return {
        type: 'SM',
        params: normalizeParams(params, 0),
        isPrivate: prefix === '?',
      };

    case 'l':
      return {
        type: 'RM',
        params: normalizeParams(params, 0),
        isPrivate: prefix === '?',
      };

    case 'm':
      if (prefix === '>') {
        return { type: 'UNKNOWN', raw: seq };
      }
      return {
        type: 'SGR',
        params: params.length === 0 ? [0] : normalizeParams(params, 0),
      };

    case 'n':
      return {
        type: 'DSR',
        param: paramOrDefault(params, 0, 0),
        isPrivate: prefix === '?',
      };

    case 'p':
      if (intermediates.includes('$')) {
        return {
          type: 'DECRQM',
          mode: paramOrDefault(params, 0, 0),
          isPrivate: prefix === '?',
        };
      }
      return { type: 'UNKNOWN', raw: seq };

    case 'q':
      if (prefix === '>') {
        return { type: 'XTVERSION' };
      }
      if (intermediates.includes(' ')) {
        return {
          type: 'DECSCUSR',
          shape: paramOrDefault(params, 0, 0) as CursorShape,
        };
      }
      if (intermediates.includes('"')) {
        return {
          type: 'DECSCA',
          mode: paramOrDefault(params, 0, 0),
        };
      }
      return { type: 'UNKNOWN', raw: seq };

    case 'r':
      if (prefix === '') {
        return {
          type: 'DECSTBM',
          top: paramOrDefault(params, 0, 1),
          bottom: paramOrDefault(params, 1, 0),
        };
      }
      return { type: 'UNKNOWN', raw: seq };

    case 's':
      if (prefix === '') {
        if (params.length >= 2) {
          return {
            type: 'DECSLRM',
            left: paramOrDefault(params, 0, 1),
            right: paramOrDefault(params, 1, 0),
          };
        }
        return { type: 'DECSC' };
      }
      return { type: 'UNKNOWN', raw: seq };

    case 't':
      return {
        type: 'XTWINOPS',
        params: normalizeParams(params, 0),
      };

    case 'u':
      if (prefix === '?') {
        return { type: 'KITTY_KEYBOARD_QUERY' };
      }
      if (prefix === '>') {
        return { type: 'KITTY_KEYBOARD_PUSH', flags: paramOrDefault(params, 0, 0) };
      }
      if (prefix === '<') {
        return { type: 'KITTY_KEYBOARD_POP', count: paramOrDefault(params, 0, 1) };
      }
      if (prefix === '=') {
        return {
          type: 'KITTY_KEYBOARD_SET',
          flags: paramOrDefault(params, 0, 0),
          action: paramOrDefault(params, 1, 1),
        };
      }
      if (prefix === '' && intermediates === '') {
        return { type: 'DECRC' };
      }
      return { type: 'UNKNOWN', raw: seq };

    case 'k':
      return { type: 'VPA', row: paramOrDefault(params, 0, 1) };

    case 'j':
      return { type: 'CUB', count: paramOrDefault(params, 0, 1) };

    default:
      return { type: 'UNKNOWN', raw: seq };
  }
}
