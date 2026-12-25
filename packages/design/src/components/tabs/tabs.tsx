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
import { Tabs as TabsPrimitive } from 'radix-ui';
import { cn } from '../../common/cn';
import { segmentedItemClass, segmentedListClass } from '../../common/segmented';

interface TabsProps extends ComponentProps<typeof TabsPrimitive.Root> {
  orientation?: 'horizontal' | 'vertical';
}

function Tabs({
  className,
  orientation = 'horizontal',
  ...props
}: TabsProps) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      orientation={orientation}
      className={cn(
        'tm:flex tm:gap-2',
        orientation === 'vertical' ? 'tm:flex-row' : 'tm:flex-col',
        className
      )}
      {...props}
    />
  );
}

interface TabsListProps extends ComponentProps<typeof TabsPrimitive.List> {
  orientation?: 'horizontal' | 'vertical';
}

function TabsList({
  className,
  orientation = 'horizontal',
  ...props
}: TabsListProps) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        orientation === 'vertical'
          ? 'tm:flex tm:w-fit tm:flex-col tm:items-stretch tm:gap-px tm:p-1.5'
          : segmentedListClass,
        className
      )}
      {...props}
    />
  );
}

interface TabsTriggerProps extends ComponentProps<typeof TabsPrimitive.Trigger> {
  orientation?: 'horizontal' | 'vertical';
}

function TabsTrigger({
  className,
  orientation = 'horizontal',
  onMouseDown,
  ...props
}: TabsTriggerProps) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      onMouseDown={(event) => {
        onMouseDown?.(event);
        // Radix focuses a clicked tab from script, which browsers outline like keyboard focus.
        if (!event.defaultPrevented && event.button === 0 && !event.ctrlKey) {
          event.currentTarget.focus({ focusVisible: false });
        }
      }}
      className={cn(
        orientation === 'vertical'
          ? `
            tm:flex tm:h-field tm:shrink-0 tm:items-center tm:justify-start tm:gap-2 tm:rounded-md tm:px-2 tm:text-body
            tm:whitespace-nowrap tm:text-fg-muted tm:transition-colors
            tm:hover:bg-hover tm:hover:text-fg
            tm:disabled:pointer-events-none tm:disabled:opacity-50
            tm:data-[state=active]:bg-selected tm:data-[state=active]:font-medium tm:data-[state=active]:text-fg
            tm:[&_svg]:pointer-events-none tm:[&_svg]:shrink-0
            tm:[&_svg:not([class*='size-'])]:size-4
          `
          : segmentedItemClass,
        className
      )}
      {...props}
    />
  );
}

function TabsContent({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('tm:flex-1 tm:outline-hidden', className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
