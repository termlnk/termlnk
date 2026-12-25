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

export interface IExplorerHeaderProps extends Omit<ComponentProps<'div'>, 'title'> {
  title: ReactNode;
}

/** Title bar of a sidebar panel; children are its icon buttons. */
export function ExplorerHeader({ title, className, children, ...props }: IExplorerHeaderProps) {
  return (
    <div
      className={cn(`
        tm:flex tm:h-subbar tm:w-full tm:shrink-0 tm:items-center tm:border-b tm:border-divider tm:pr-1.5 tm:pl-gutter
        tm:text-fg-muted tm:select-none
      `, className)}
      {...props}
    >
      <div className="tm:min-w-0 tm:flex-1 tm:truncate tm:text-small tm:font-medium">{title}</div>
      {children}
    </div>
  );
}
