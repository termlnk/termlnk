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
import type { IRevealInSFTPCommandParams } from '@termlnk/ui';
import { IContentRouterService, REVEAL_IN_SFTP_COMMAND_ID } from '@termlnk/ui';
import { ISFTPRevealService } from '../services/reveal/sftp-reveal.service';
import { SFTP_PAGE_ID } from './navigate-sftp.command';

export const RevealInSFTPCommand: ICommand<IRevealInSFTPCommandParams> = {
  id: REVEAL_IN_SFTP_COMMAND_ID,
  handler: (accessor: IAccessor, params?: IRevealInSFTPCommandParams) => {
    if (!params?.hostId || !params.path) {
      return false;
    }
    accessor.get(ISFTPRevealService).request(params);
    accessor.get(IContentRouterService).navigate(SFTP_PAGE_ID);
    return true;
  },
};
