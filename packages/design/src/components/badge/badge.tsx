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

const badgeVariants = cva(
  `
    tm:inline-flex tm:w-fit tm:shrink-0 tm:items-center tm:justify-center tm:gap-1 tm:overflow-hidden tm:rounded-full
    tm:border tm:px-2 tm:py-0.5 tm:text-small tm:font-medium tm:whitespace-nowrap tm:text-fg
    tm:transition-[color,box-shadow]
    tm:aria-invalid:border-red
    tm:[&>svg]:pointer-events-none tm:[&>svg]:size-3
  `,
  {
    variants: {
      variant: {
        default:
          `
            tm:border-transparent tm:bg-primary tm:text-on-primary
            tm:[a&]:hover:bg-primary/90
          `,
        primary:
          `
            tm:border-transparent tm:bg-primary tm:text-on-primary
            tm:[a&]:hover:bg-primary/90
          `,
        secondary:
          `
            tm:border-transparent tm:bg-fill tm:text-fg-muted
            tm:[a&]:hover:bg-hover
          `,
        destructive:
          `
            tm:border-transparent tm:bg-red tm:text-on-red
            tm:[a&]:hover:bg-red/90
          `,
        outline:
          `
            tm:border-border tm:text-fg-muted
            tm:[a&]:hover:bg-hover tm:[a&]:hover:text-fg
          `,
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'span';

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
