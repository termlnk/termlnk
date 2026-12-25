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

import { IUpdaterService, LocaleService, UpdateStatus } from '@termlnk/core';
import { cn, Tooltip, TooltipContent, TooltipTrigger, useDependency, useObservable, useUpdateBinder } from '@termlnk/design';
import { CircleFadingArrowUp } from 'lucide-react';
import { IDialogService } from '../../services/dialog/dialog.service';
import { RailButton } from '../components/side-tab-bar/RailButton';
import { UPDATE_DIALOG_COMPONENT_NAME, UPDATE_DIALOG_ID } from './updater-constants';

const VISIBLE_STATUSES = new Set([
  UpdateStatus.AVAILABLE,
  UpdateStatus.DOWNLOADING,
  UpdateStatus.DOWNLOADED,
]);

export function UpdateButton() {
  const updaterService = useDependency(IUpdaterService);
  const dialogService = useDependency(IDialogService);
  const localeService = useDependency(LocaleService);
  const status = useObservable(updaterService.status$, UpdateStatus.IDLE);
  useUpdateBinder(localeService.localeChanged$);

  if (!VISIBLE_STATUSES.has(status)) {
    return null;
  }

  const tooltip = localeService.t(status === UpdateStatus.DOWNLOADED ? 'ui.updater.update-ready' : 'ui.updater.new-version-available');

  const openDialog = () => {
    dialogService.open({
      id: UPDATE_DIALOG_ID,
      draggable: true,
      width: 480,
      disableAutoFocus: true,
      title: { title: 'ui.updater.dialog-title' },
      children: { componentId: UPDATE_DIALOG_COMPONENT_NAME },
      onClose: () => dialogService.close(UPDATE_DIALOG_ID),
    });
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <RailButton
          aria-label={tooltip}
          className={cn({ 'tm:animate-bounce': status === UpdateStatus.DOWNLOADING })}
          onClick={openDialog}
        >
          <CircleFadingArrowUp />
        </RailButton>
      </TooltipTrigger>
      <TooltipContent side="right">
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}
