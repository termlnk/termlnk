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

import type { KeyboardEvent } from 'react';
import { cn } from '@termlnk/design';
import { ChevronRight, Folder } from 'lucide-react';
import { TREE_INDENT } from './TreeItem';

export interface IInlineGroupInputProps {
  level: number;
  onConfirm: (name: string) => void;
  onCancel: () => void;
}

export function InlineGroupInput({ level, onConfirm, onCancel }: IInlineGroupInputProps) {
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const value = e.currentTarget.value.trim();
      if (value) {
        onConfirm(value);
      } else {
        onCancel();
      }
    }
    if (e.key === 'Escape') {
      onCancel();
    }
  };

  return (
    <div
      className="tm:relative tm:flex tm:h-row tm:w-full tm:shrink-0 tm:items-center tm:rounded-md tm:pr-1 tm:text-fg"
      style={{ paddingLeft: `${level * TREE_INDENT + 4}px` }}
    >
      <div className="tm:mr-1.5 tm:flex tm:h-full tm:items-center tm:text-fg-subtle">
        <ChevronRight
          strokeWidth={1.5}
          className="tm:mr-0.5 tm:size-4"
        />
        <Folder strokeWidth={1.5} className="tm:size-3.5" />
      </div>
      <input
        ref={(el) => el?.focus()}
        className={cn(`
          tm:h-5.5 tm:min-w-0 tm:flex-1 tm:rounded-sm tm:border tm:border-accent tm:bg-surface tm:px-1 tm:text-body
          tm:outline-hidden
        `)}
        onKeyDown={handleKeyDown}
        onBlur={onCancel}
      />
    </div>
  );
}
