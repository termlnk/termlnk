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

import type { VariantProps } from 'class-variance-authority';
import { cva } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import * as React from 'react';
import { cn } from '../../common/cn';

const buttonVariants = cva(
  `
    tm:group/button tm:inline-flex tm:shrink-0 tm:items-center tm:justify-center tm:rounded-md tm:border
    tm:border-transparent tm:bg-transparent tm:text-body tm:font-medium tm:whitespace-nowrap
    tm:transition-[color,box-shadow,background-color,border-color] tm:select-none
    tm:disabled:pointer-events-none tm:disabled:opacity-50
    tm:aria-invalid:border-red
    tm:[&_svg]:pointer-events-none tm:[&_svg]:shrink-0
    tm:[&_svg:not([class*='size-'])]:size-4
  `,
  {
    variants: {
      variant: {
        default: 'tm:text-fg',
        primary: `
          tm:bg-primary tm:text-on-primary
          tm:hover:bg-primary/90
        `,
        outline: `
          tm:border-border tm:text-fg
          tm:hover:bg-hover tm:hover:text-fg
          tm:aria-expanded:bg-selected
        `,
        secondary: `
          tm:bg-fill tm:text-fg
          tm:hover:bg-hover
          tm:aria-expanded:bg-selected
        `,
        ghost: `
          tm:bg-transparent tm:text-fg
          tm:hover:bg-hover tm:hover:text-fg
          tm:aria-expanded:bg-selected
        `,
        destructive: `
          tm:bg-red tm:text-on-red
          tm:hover:bg-red/90
          tm:active:bg-red/80
        `,
        link: `
          tm:text-accent tm:underline-offset-4
          tm:hover:underline
        `,
      },
      size: {
        default: `
          tm:h-row tm:gap-1.5 tm:px-2.5
          tm:data-[icon=inline-end]:pr-2
          tm:data-[icon=inline-start]:pl-2
        `,
        xs: `
          tm:h-6 tm:gap-1 tm:px-2 tm:text-small
          tm:data-[icon=inline-end]:pr-1.5
          tm:data-[icon=inline-start]:pl-1.5
          tm:[&_svg:not([class*='size-'])]:size-3
        `,
        sm: `
          tm:h-control tm:gap-1 tm:px-2.5 tm:text-small
          tm:data-[icon=inline-end]:pr-1.5
          tm:data-[icon=inline-start]:pl-1.5
          tm:[&_svg:not([class*='size-'])]:size-3.5
        `,
        lg: `
          tm:h-subbar tm:gap-1.5 tm:px-2.5
          tm:data-[icon=inline-end]:pr-3
          tm:data-[icon=inline-start]:pl-3
        `,
        icon: 'tm:size-row tm:p-0',
        'icon-xs': 'tm:size-6 tm:p-0',
        'icon-sm': 'tm:size-control tm:p-0',
        'icon-lg': 'tm:size-subbar tm:p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
