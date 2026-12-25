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

import type { ClassValue } from 'clsx';
import { clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Custom token names from internal/shared/tailwind/theme.css; tailwind-merge only knows the defaults.
const twMerge = extendTailwindMerge({
  prefix: 'tm',
  override: {
    theme: {
      text: ['badge', 'caption', 'small', 'body', 'title', 'heading'],
      shadow: ['popover', 'dialog'],
      radius: ['xs', 'sm', 'md', 'lg'],
    },
  },
  extend: {
    theme: {
      spacing: ['gutter', 'control', 'segment', 'row', 'field', 'subbar', 'bar', 'footer', 'item'],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
