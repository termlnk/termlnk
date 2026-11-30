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

import { describe, expect, it } from 'vitest';
import { estimateProjectedFontSize } from '../grid-projection';

describe('estimateProjectedFontSize', () => {
  it.each([
    ['scales down when the grid overflows the container', 400, 300, 800, 600, 14, 7],
    ['uses the tighter axis as the limiting factor', 800, 300, 800, 600, 14, 7],
    ['scales up when the container is larger than the grid', 1600, 1200, 800, 600, 12, 24],
    ['floors to the half-pixel step so the estimate errs toward fitting', 720, 10_000, 800, 600, 14, 12.5],
    ['returns the current size when the grid already fits exactly', 800, 600, 800, 600, 14, 14],
    ['clamps to the minimum font size', 100, 80, 2000, 1500, 14, 6],
    ['clamps to the maximum font size', 10_000, 8000, 400, 300, 14, 40],
    ['returns the current size for a zero grid width', 800, 600, 0, 600, 14, 14],
    ['returns the current size for a zero grid height', 800, 600, 800, 0, 14, 14],
    ['returns the current size for a zero font size', 800, 600, 800, 600, 0, 0],
  ])('%s', (_name, availableWidth, availableHeight, gridWidth, gridHeight, currentFontSize, expected) => {
    expect(estimateProjectedFontSize({ availableWidth, availableHeight, gridWidth, gridHeight, currentFontSize })).toBe(expected);
  });
});
