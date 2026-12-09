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

import { Button, cn, Tooltip, TooltipContent, TooltipTrigger, useDependency, useObservable } from '@termlnk/design';
import { BuiltInUIPart, ComponentContainer, NotificationPopover, ResizableService, SIDE_TAB_BAR_WIDTH_REM, SideTabBarService, useComponentsOfPart } from '@termlnk/ui';
import { LogOut, Maximize2, Minus, X } from 'lucide-react';

function isDemoMode(): boolean {
  return (window as unknown as { __TERMLNK_DEMO?: boolean }).__TERMLNK_DEMO === true;
}

function DecorativeTrafficLights() {
  return (
    <div className="tm:flex tm:shrink-0 tm:items-center tm:pl-3">
      <div
        className="tm:group tm:flex tm:items-center tm:gap-2"
      >
        <div
          className={cn(`
            tm:flex tm:size-3.5 tm:items-center tm:justify-center tm:rounded-full tm:bg-[#ec6765] tm:text-[#353535]
            tm:outline-1 tm:-outline-offset-1 tm:outline-[#e73e3b]
          `)}
        >
          <X
            className="
              tm:hidden tm:size-2.5
              tm:group-hover:block
            "
          />
        </div>
        <div
          className={cn(`
            tm:flex tm:size-3.5 tm:items-center tm:justify-center tm:rounded-full tm:bg-[#f2ca44] tm:text-[#353535]
            tm:outline-1 tm:-outline-offset-1 tm:outline-[#eebb0d]
          `)}
        >
          <Minus
            className="
              tm:hidden tm:size-2.5
              tm:group-hover:block
            "
          />
        </div>
        <div
          className={cn(`
            tm:flex tm:size-3.5 tm:items-center tm:justify-center tm:rounded-full tm:bg-[#65c466] tm:text-[#353535]
            tm:outline-1 tm:-outline-offset-1 tm:outline-[#49ba4b]
          `)}
        >
          <Maximize2
            className="
              tm:hidden tm:size-2
              tm:group-hover:block
            "
          />
        </div>
      </div>
    </div>
  );
}

export function WebHeader() {
  const resizableService = useDependency(ResizableService);
  const sideTabBarService = useDependency(SideTabBarService);

  const layout = useObservable(resizableService.layout$, resizableService.layout);
  const isSidebarVisible = useObservable(sideTabBarService.visible$, sideTabBarService.visible);
  const tabBarComponents = useComponentsOfPart(BuiltInUIPart.TAB_BAR);
  const headerActionComponents = useComponentsOfPart(BuiltInUIPart.HEADER_ACTION);
  const headerTrailingComponents = useComponentsOfPart(BuiltInUIPart.HEADER_TRAILING);

  const leftPercent = layout.left;
  const hasHeaderActions = headerActionComponents.length > 0;
  const sideTabBarWidth = isSidebarVisible ? SIDE_TAB_BAR_WIDTH_REM : 0;
  const demo = isDemoMode();

  const handleLogout = () => {
    (window as unknown as { __termlnkWebLogout?: () => void }).__termlnkWebLogout?.();
  };

  const signOutLabel = 'Sign out';

  return (
    <div
      className={`
        tm:flex tm:h-8.75 tm:min-h-8.75 tm:w-full tm:border-b tm:border-divider tm:bg-darker-black tm:select-none
      `}
    >
      <div
        className="tm:relative tm:flex tm:shrink-0 tm:items-stretch"
        style={{
          width: `calc(${sideTabBarWidth}rem + (100% - ${sideTabBarWidth}rem) * ${leftPercent / 100})`,
          minWidth: 'max-content',
        }}
      >
        {demo && <DecorativeTrafficLights />}
        {hasHeaderActions && (
          <div
            className="tm:flex tm:h-full tm:items-center tm:justify-center tm:gap-0.5 tm:px-2"
          >
            <ComponentContainer components={headerActionComponents} />
          </div>
        )}
        <div className="tm:absolute tm:top-[25%] tm:right-0 tm:h-[50%] tm:w-px tm:bg-divider" />
      </div>

      <div className="tm:flex tm:h-full tm:min-w-0 tm:flex-1 tm:overflow-hidden">
        <div className="tm:min-w-0 tm:flex-1">
          <ComponentContainer components={tabBarComponents} />
        </div>
        <div className="tm:flex tm:shrink-0 tm:items-center tm:gap-0.5 tm:px-1.5">
          <NotificationPopover />
          {headerTrailingComponents.length > 0 && (
            <ComponentContainer components={headerTrailingComponents} />
          )}
          {!demo && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={handleLogout}
                  aria-label={signOutLabel}
                >
                  <LogOut size={14} strokeWidth={1.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{signOutLabel}</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>
    </div>
  );
}
