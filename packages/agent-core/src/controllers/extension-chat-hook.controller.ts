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

import type { IChatMessage } from '@termlnk/agent';
import type { IModelPricing } from '@termlnk/extension';
import { IAIAgentService, ILLMProviderService } from '@termlnk/agent';
import { Disposable, ILogService, Inject, Optional } from '@termlnk/core';
import { ChatRepository } from '@termlnk/database';
import { IExtensionHookService } from '@termlnk/extension';
import { distinctUntilChanged, filter } from 'rxjs';
import { getErrorFromParts, getTextFromParts } from '../services/agent/message-parts';

/** Fires the `chat.thread.*` and `chat.message.didReceive` extension hooks. */
export class ExtensionChatHookController extends Disposable {
  constructor(
    @IAIAgentService private readonly _aiAgentService: IAIAgentService,
    @ILLMProviderService private readonly _llmProviderService: ILLMProviderService,
    @Inject(ChatRepository) private readonly _chatRepository: ChatRepository,
    @ILogService private readonly _logService: ILogService,
    @Optional(IExtensionHookService) private readonly _hookService: IExtensionHookService | null
  ) {
    super();

    if (this._hookService) {
      this._initListeners(this._hookService);
    }
  }

  private _initListeners(hookService: IExtensionHookService): void {
    this.disposeWithMe(this._chatRepository.changed$.subscribe((event) => {
      if (event.type === 'add' && hookService.hasListeners('chat.thread.created')) {
        void this._withSession(event.sessionId, (title) => {
          hookService.notify('chat.thread.created', { threadId: event.sessionId, title, model: this._activeModel()?.modelId });
        });
      } else if (event.type === 'delete' && hookService.hasListeners('chat.thread.deleted')) {
        hookService.notify('chat.thread.deleted', { threadId: event.sessionId });
      }
    }));

    this.disposeWithMe(this._aiAgentService.currentSessionId$.pipe(
      distinctUntilChanged(),
      filter((sessionId): sessionId is string => sessionId !== null)
    ).subscribe((threadId) => {
      if (!hookService.hasListeners('chat.thread.activated')) {
        return;
      }
      void this._withSession(threadId, (title) => {
        const active = this._activeModel();
        hookService.notify('chat.thread.activated', { threadId, title, model: active?.modelId, providerId: active?.providerId, pricing: active?.pricing });
      });
    }));

    this.disposeWithMe(this._aiAgentService.messageCompleted$.pipe(
      filter((message) => message.role === 'assistant' && !getErrorFromParts(message.parts))
    ).subscribe((message) => {
      const threadId = this._aiAgentService.getCurrentSessionId();
      if (threadId && hookService.hasListeners('chat.message.didReceive')) {
        this._notifyReceived(hookService, threadId, message);
      }
    }));
  }

  private _notifyReceived(hookService: IExtensionHookService, threadId: string, message: IChatMessage): void {
    const active = this._activeModel();
    hookService.notify('chat.message.didReceive', {
      threadId,
      messageId: message.id,
      model: active?.modelId ?? '',
      providerId: active?.providerId ?? '',
      response: { content: getTextFromParts(message.parts), usage: message.usage },
      pricing: active?.pricing,
    });
  }

  private _activeModel(): { modelId: string; providerId: string; pricing: IModelPricing } | null {
    const model = this._llmProviderService.getActiveModel();
    if (!model) {
      return null;
    }
    return {
      modelId: model.id.slice(model.providerId.length + 1),
      providerId: model.providerId,
      pricing: { input: model.cost.input, output: model.cost.output, cacheRead: model.cost.cacheRead },
    };
  }

  private async _withSession(sessionId: string, notify: (title: string) => void): Promise<void> {
    try {
      const session = await this._chatRepository.getSession(sessionId);
      if (session) {
        notify(session.title);
      }
    } catch (err) {
      this._logService.warn('[ExtensionChatHookController]', `Failed to read chat session ${sessionId}`, err);
    }
  }
}
