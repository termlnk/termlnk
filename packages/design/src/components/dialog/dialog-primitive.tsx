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

import { XIcon } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import * as React from 'react';
import { cn } from '../../common/cn';

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        `
          tm:fixed tm:inset-0 tm:z-50 tm:bg-scrim tm:duration-200 tm:fill-mode-both
          tm:data-[state=closed]:animate-out tm:data-[state=closed]:fade-out-0
          tm:data-[state=open]:animate-in tm:data-[state=open]:fade-in-0
        `,
        className
      )}
      {...props}
    />
  );
}

interface IDialogContentProps {
  closable?: boolean;
  onClickClose?: () => void;
}

function DialogContent({
  className,
  children,
  closable = true,
  onClickClose,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & IDialogContentProps) {
  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          `
            tm:pointer-events-auto tm:fixed tm:top-[50%] tm:left-[50%] tm:z-50 tm:flex tm:max-h-[calc(100vh-2rem)]
            tm:w-full tm:max-w-[calc(100%-2rem)] tm:translate-[-50%] tm:flex-col tm:overflow-hidden tm:rounded-lg
            tm:bg-surface tm:text-fg tm:shadow-dialog tm:outline-hidden tm:duration-200 tm:fill-mode-both
            tm:data-[state=closed]:animate-out tm:data-[state=closed]:fade-out-0 tm:data-[state=closed]:zoom-out-95
            tm:data-[state=open]:animate-in tm:data-[state=open]:fade-in-0 tm:data-[state=open]:zoom-in-95
            tm:sm:max-w-lg
          `,
          className
        )}
        {...props}
      >
        {children}
        {closable && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className={`
              tm:absolute tm:top-1.5 tm:right-1.5 tm:z-10 tm:flex tm:size-control tm:items-center tm:justify-center
              tm:rounded-md tm:text-fg-muted
              tm:hover:bg-hover tm:hover:text-fg
              tm:disabled:pointer-events-none
            `}
            onClick={onClickClose}
          >
            <XIcon className="tm:size-4" />
            <span className="tm:sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(`
        tm:flex tm:h-bar tm:shrink-0 tm:items-center tm:gap-2 tm:border-b tm:border-divider tm:pr-10 tm:pl-gutter
        tm:select-none
      `, className)}
      {...props}
    />
  );
}

function DialogBody({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-body"
      className={cn('tm:min-h-0 tm:flex-1 tm:overflow-y-auto tm:p-gutter', className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        `
          tm:flex tm:h-footer tm:shrink-0 tm:items-center tm:justify-end tm:gap-1.5 tm:border-t tm:border-divider
          tm:px-gutter
          tm:**:data-[slot=button]:h-segment tm:**:data-[slot=button]:text-small
        `,
        className
      )}
      {...props}
    />
  );
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn('tm:shrink-0 tm:text-body tm:font-semibold', className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('tm:min-w-0 tm:truncate tm:text-small tm:text-fg-muted', className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
