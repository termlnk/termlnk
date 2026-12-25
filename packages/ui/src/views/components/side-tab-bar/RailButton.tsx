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

import type { ComponentProps } from 'react';
import { cn } from '@termlnk/design';

export interface IRailButtonProps extends ComponentProps<'button'> {
  active?: boolean;
}

export function RailButton({ active = false, className, ...props }: IRailButtonProps) {
  return (
    <button
      type="button"
      className={cn(`
        tm:flex tm:size-field tm:items-center tm:justify-center tm:rounded-md tm:text-fg-muted tm:transition-colors
        tm:hover:bg-hover tm:hover:text-fg
        tm:[&_svg]:size-[1.2143rem] tm:[&_svg]:stroke-[1.75]
      `, {
        'tm:bg-selected tm:text-fg tm:hover:bg-selected': active,
      }, className)}
      {...props}
    />
  );
}
