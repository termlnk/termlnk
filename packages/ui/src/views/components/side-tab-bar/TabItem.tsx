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

import type { IDisplayMenuItem, IMenuItem } from '../../../services/menu/menu';
import { ICommandService, LocaleService } from '@termlnk/core';
import { Tooltip, TooltipContent, TooltipTrigger, useDependency, useObservable } from '@termlnk/design';
import { useMemo } from 'react';
import { isObservable, Observable } from 'rxjs';
import { ComponentManagerService } from '../../../services/component/component-manager.service';
import { ResizableService } from '../../../services/resizable/resizable.service';
import { RailButton } from './RailButton';

export function TabItem(props: IDisplayMenuItem<IMenuItem>) {
  const { id, commandId, activated$, tooltip, icon, shortcut } = props;

  const commandService = useDependency(ICommandService);
  const resizableService = useDependency(ResizableService);
  const componentManagerService = useDependency(ComponentManagerService);
  const localeService = useDependency(LocaleService);

  const tooltipTitle = localeService.t(tooltip ?? '') + (shortcut ? ` (${shortcut})` : '');
  const activated = useObservable(activated$, false);
  const expand = useObservable(resizableService.getExpand$('left'), false);

  const icon$ = useMemo(() => {
    if (isObservable(icon)) {
      return icon;
    }
    return new Observable<typeof icon>((subscribe) => {
      subscribe.next(icon);
    });
  }, [icon]);
  const iconReal = useObservable(icon$, undefined, true);
  const Icon = componentManagerService.get(iconReal ?? '');

  const executeCommand = (commandId: string, params?: Record<string, unknown>) => {
    commandService.executeCommand(commandId, params);
  };

  const isActive = activated && expand;

  const renderButtonItem = () => (
    <RailButton
      active={isActive}
      aria-label={tooltipTitle}
      aria-pressed={isActive}
      onClick={() => executeCommand(commandId ?? id)}
    >
      {iconReal && <Icon />}
    </RailButton>
  );
  if (!tooltip) {
    return renderButtonItem();
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {renderButtonItem()}
      </TooltipTrigger>
      <TooltipContent side="right">
        {tooltipTitle}
      </TooltipContent>
    </Tooltip>
  );
}
