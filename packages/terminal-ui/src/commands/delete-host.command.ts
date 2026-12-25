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

import type { IAccessor, ICommand } from '@termlnk/core';
import { IConfirmService, LocaleService } from '@termlnk/core';
import { IHostManagerService } from '@termlnk/rpc-client';
import { HostType } from '@termlnk/terminal';
import { IHostExplorerService } from '../services/hosts-explorer/hosts-explorer.service';

export const DeleteHostCommand: ICommand = {
  id: 'terminal-ui.command.delete-host',
  handler: async (accessor: IAccessor) => {
    const focused = accessor.get(IHostExplorerService).getFocusedHost();
    if (!focused) {
      return false;
    }

    const hostManagerService = accessor.get(IHostManagerService);
    const localeService = accessor.get(LocaleService);
    const confirmService = accessor.get(IConfirmService);
    const isGroup = focused.type === HostType.GROUP;
    const confirmed = await confirmService.confirm({
      id: `delete-host-${focused.id}`,
      title: { title: isGroup ? 'terminal-ui.host-dialog.delete.groupTitle' : 'terminal-ui.host-dialog.delete.title' },
      description: { title: localeService.t(isGroup ? 'terminal-ui.host-dialog.delete.groupMessage' : 'terminal-ui.host-dialog.delete.message', focused.label) },
      confirmText: localeService.t('terminal-ui.host-dialog.delete.confirm'),
      confirmVariant: 'destructive',
    });
    if (!confirmed) {
      return false;
    }

    await hostManagerService.delete(focused.id);
    return true;
  },
};
