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

import { INotificationService } from '@termlnk/core';
import { Popover, PopoverAnchor, PopoverContent, useDependency, useObservable } from '@termlnk/design';
import { useRef } from 'react';
import { NotificationIcon } from './NotificationIcon';
import { NotificationPanel } from './NotificationPanel';

export function NotificationPopover() {
  const notificationService = useDependency(INotificationService);
  const isPanelOpen = useObservable(notificationService.isPanelOpen$, false);
  const anchorRef = useRef<HTMLDivElement | null>(null);

  const handleOpenChange = (open: boolean) => {
    if (open) {
      notificationService.openPanel();
    } else {
      notificationService.closePanel();
    }
  };

  return (
    <Popover open={isPanelOpen} onOpenChange={handleOpenChange}>
      <PopoverAnchor asChild>
        <div ref={anchorRef} className="tm:flex tm:items-center">
          <NotificationIcon />
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="end"
        collisionPadding={8}
        className="tm:h-80 tm:w-70 tm:overflow-hidden tm:rounded-xl tm:p-0 tm:shadow-2xl tm:shadow-black/50"
        // The panel also opens on incoming notifications; it must not steal focus from the terminal.
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          if (anchorRef.current?.contains(event.target as Node)) {
            event.preventDefault();
          }
        }}
      >
        <NotificationPanel />
      </PopoverContent>
    </Popover>
  );
}
