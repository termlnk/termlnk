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

import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@termlnk/design';

export interface IExplorerItemProps extends Omit<ComponentProps<'div'>, 'title'> {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  selected?: boolean;
}

/** Full-width two-line row of a sidebar list; children are pinned to the right edge. */
export function ExplorerItem({ icon, title, subtitle, selected = false, className, children, ...props }: IExplorerItemProps) {
  return (
    <div
      className={cn(`
        tm:group tm:flex tm:h-item tm:w-full tm:shrink-0 tm:items-center tm:gap-2.5 tm:border-b tm:border-divider
        tm:pr-1.5 tm:pl-gutter tm:text-left tm:outline-hidden tm:select-none
        tm:hover:bg-hover
      `, { 'tm:bg-selected tm:hover:bg-selected': selected }, className)}
      {...props}
    >
      {icon !== undefined && (
        <span
          className="
            tm:flex tm:size-row tm:shrink-0 tm:items-center tm:justify-center tm:rounded-md tm:bg-fill tm:text-small
            tm:font-medium tm:text-fg-muted
          "
        >
          {icon}
        </span>
      )}
      <div className="tm:min-w-0 tm:flex-1">
        <div className="tm:truncate tm:text-body/4.5 tm:font-medium tm:text-fg">{title}</div>
        {subtitle !== undefined && (
          <div className="tm:mt-px tm:truncate tm:text-caption tm:text-fg-subtle">{subtitle}</div>
        )}
      </div>
      {children}
    </div>
  );
}
