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
import type { IAskAICommandParams } from '@termlnk/ui';
import { IAIAgentMessagingService } from '@termlnk/rpc-client';
import { ASK_AI_COMMAND_ID, ResizableService } from '@termlnk/ui';
import { IChatDraftService } from '../services/chat-draft/chat-draft.service';

export const AskAICommand: ICommand<IAskAICommandParams> = {
  id: ASK_AI_COMMAND_ID,
  handler: async (accessor: IAccessor, params?: IAskAICommandParams) => {
    if (!params?.text) {
      return false;
    }

    const messagingService = accessor.get(IAIAgentMessagingService);
    accessor.get(ResizableService).expand('right');
    if (params.submit) {
      await messagingService.sendMessage(params.text);
    } else {
      accessor.get(IChatDraftService).push(params.text);
    }
    return true;
  },
};
