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

import type { Rectangle } from 'electron';

export const MAIN_WINDOW_STATE_FIELD = 'mainWindowState';

const DEFAULT_MAIN_WINDOW_WIDTH = 1080;
const DEFAULT_MAIN_WINDOW_HEIGHT = 760;

export interface IMainWindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
}

export interface IMainWindowState {
  bounds: IMainWindowBounds;
  isMaximized: boolean;
  isFullScreen: boolean;
}

function positiveOr(value: number | undefined, fallback: number): number {
  return Number.isFinite(value) && value! > 0 ? Math.round(value!) : fallback;
}

function normalizeBounds(value: Partial<Rectangle> | null | undefined): IMainWindowBounds {
  if (!value || typeof value !== 'object') {
    return { width: DEFAULT_MAIN_WINDOW_WIDTH, height: DEFAULT_MAIN_WINDOW_HEIGHT };
  }

  const bounds: IMainWindowBounds = {
    width: positiveOr(value.width, DEFAULT_MAIN_WINDOW_WIDTH),
    height: positiveOr(value.height, DEFAULT_MAIN_WINDOW_HEIGHT),
  };
  if (Number.isFinite(value.x)) {
    bounds.x = Math.round(value.x!);
  }
  if (Number.isFinite(value.y)) {
    bounds.y = Math.round(value.y!);
  }
  return bounds;
}

export function normalizeMainWindowState(value: Partial<IMainWindowState> | null | undefined): IMainWindowState {
  const isObject = !!value && typeof value === 'object';
  return {
    bounds: normalizeBounds(isObject ? value.bounds : null),
    isMaximized: isObject && value.isMaximized === true,
    isFullScreen: isObject && value.isFullScreen === true,
  };
}
