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

import { ICommandService, LocaleService } from '@termlnk/core';
import { Button, useDependency, useObservable } from '@termlnk/design';
import { IAIAgentMessagingService, IChatSessionService } from '@termlnk/rpc-client';
import { ToggleRightSidebarCommand, TooltipWrapper } from '@termlnk/ui';
import { ArrowLeft, History, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { IChatDraftService } from '../../services/chat-draft/chat-draft.service';
import { ChatInput } from './ChatInput';
import { ChatMessages } from './ChatMessages';
import { ChatSessionList } from './ChatSessionList';
import { PendingApprovalBar } from './PendingApprovalBar';

export function ChatPanel() {
  const chatDraftService = useDependency(IChatDraftService);
  const hasPendingDraft = useObservable(chatDraftService.pending$, null) !== null;
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    if (hasPendingDraft) {
      setShowHistory(false);
    }
  }, [hasPendingDraft]);

  return (
    <div className="tm:flex tm:h-full tm:min-w-0 tm:flex-col tm:overflow-hidden">
      <ChatHeader showHistory={showHistory} onToggleHistory={() => setShowHistory((v) => !v)} />
      {showHistory
        ? <ChatSessionList onSelectSession={() => setShowHistory(false)} />
        : (
          <>
            <ChatMessages />
            <PendingApprovalBar />
            <ChatInput />
          </>
        )}
    </div>
  );
}

interface IChatHeaderProps {
  showHistory: boolean;
  onToggleHistory: () => void;
}

function ChatHeader({ showHistory, onToggleHistory }: IChatHeaderProps) {
  const localeService = useDependency(LocaleService);
  const commandService = useDependency(ICommandService);
  const messaging = useDependency(IAIAgentMessagingService);
  const chatSessionService = useDependency(IChatSessionService);

  return (
    <div
      className="
        tm:flex tm:h-subbar tm:shrink-0 tm:items-center tm:border-b tm:border-divider tm:pr-1.5 tm:pl-gutter
        tm:text-fg-muted
      "
    >
      <span className="tm:flex-1 tm:truncate tm:text-small tm:font-medium">
        {localeService.t(showHistory ? 'agent-ui.chat.history' : 'agent-ui.menu.ai-panel')}
      </span>
      {showHistory
        ? (
          <TooltipWrapper side="bottom" labelKey="agent-ui.chat.back-to-chat">
            <Button variant="ghost" size="icon-sm" onClick={onToggleHistory}>
              <ArrowLeft />
            </Button>
          </TooltipWrapper>
        )
        : (
          <>
            <TooltipWrapper side="bottom" labelKey="agent-ui.chat.new-chat">
              <Button variant="ghost" size="icon-sm" onClick={() => chatSessionService.newSession()}>
                <Plus />
              </Button>
            </TooltipWrapper>
            <TooltipWrapper side="bottom" labelKey="agent-ui.chat.history">
              <Button variant="ghost" size="icon-sm" onClick={onToggleHistory}>
                <History />
              </Button>
            </TooltipWrapper>
            <TooltipWrapper side="bottom" labelKey="agent-ui.chat.clear">
              <Button variant="ghost" size="icon-sm" onClick={() => messaging.clearMessages()}>
                <Trash2 />
              </Button>
            </TooltipWrapper>
          </>
        )}
      <TooltipWrapper side="bottom" labelKey="ui.right-sidebar-toggle.close-title" commandId={ToggleRightSidebarCommand.id}>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => void commandService.executeCommand(ToggleRightSidebarCommand.id)}
        >
          <X />
        </Button>
      </TooltipWrapper>
    </div>
  );
}
