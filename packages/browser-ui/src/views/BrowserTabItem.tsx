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

import type { IBrowserTab } from '../services/browser.service';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button, cn } from '@termlnk/design';
import { X } from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';
import { BrowserFavicon } from './BrowserFavicon';

export interface IBrowserTabItemProps {
  tab: IBrowserTab;
  label: string;
  closeTitle: string;
  isActive: boolean;
  onSelect: () => void;
  onClose: () => void;
}

export function BrowserTabItem({ tab, label, closeTitle, isActive, onSelect, onClose }: IBrowserTabItemProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tab.id });

  const setRefs = useCallback((node: HTMLDivElement | null) => {
    ref.current = node;
    setNodeRef(node);
  }, [setNodeRef]);

  useEffect(() => {
    if (isActive) {
      ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [isActive]);

  // Middle click closes; suppressing mousedown stops Chromium's autoscroll.
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 1) {
      e.preventDefault();
    }
  };

  const handleAuxClick = (e: React.MouseEvent) => {
    if (e.button === 1) {
      e.preventDefault();
      onClose();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onSelect();
    }
  };

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    onClose();
  };

  return (
    <div
      ref={setRefs}
      {...attributes}
      {...listeners}
      role="tab"
      aria-selected={isActive}
      title={label}
      tabIndex={0}
      onClick={onSelect}
      onMouseDown={handleMouseDown}
      onAuxClick={handleAuxClick}
      onKeyDown={handleKeyDown}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(`
        tm:group tm:relative tm:flex tm:h-full tm:w-40 tm:min-w-24 tm:cursor-default tm:items-center tm:px-0.5
        tm:outline-none tm:select-none
        tm:[&+&]:before:absolute tm:[&+&]:before:top-1/4 tm:[&+&]:before:left-0 tm:[&+&]:before:h-1/2
        tm:[&+&]:before:w-px tm:[&+&]:before:bg-line tm:[&+&]:before:opacity-40 tm:[&+&]:before:content-['']
      `, {
        'tm:z-10': isDragging,
      })}
    >
      <div
        className={cn(
          `
            tm:flex tm:h-[calc(100%-6px)] tm:w-full tm:items-center tm:gap-1.5 tm:rounded-lg tm:pr-1 tm:pl-2
            tm:transition-colors tm:duration-150
            tm:group-focus-visible:ring-1 tm:group-focus-visible:ring-blue/60
          `,
          {
            'tm:bg-blue/20': isActive,
            'tm:hover:bg-one-bg': !isActive,
          }
        )}
      >
        <BrowserFavicon favicon={tab.favicon} loading={tab.loading} />
        <span
          className={cn('tm:flex-1 tm:truncate tm:text-[12px]/4 tm:font-medium', {
            'tm:text-white': isActive,
            'tm:text-light-grey': !isActive,
          })}
        >
          {label}
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          title={closeTitle}
          aria-label={closeTitle}
          className={cn('tm:size-4.5 tm:shrink-0 tm:transition-all', {
            'tm:text-light-grey tm:opacity-100': isActive,
            'tm:scale-90 tm:text-grey-fg tm:opacity-0 tm:group-hover:scale-100 tm:group-hover:opacity-100': !isActive,
          })}
          onClick={handleClose}
        >
          <X size={12} strokeWidth={1.5} />
        </Button>
      </div>
    </div>
  );
}
