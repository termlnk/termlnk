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

import type { AssistantMessage, Message, ToolResultMessage, UserMessage } from '@earendil-works/pi-ai';
import type { IChatMessage, IChatUsage, ICompactMetadata, IMessagePart } from '@termlnk/agent';
import type { ILogService } from '@termlnk/core';
import type { ChatRepository, IChatMessageEntity, IChatMessageEntityInsert } from '@termlnk/database';
import { estimateContextTokens } from '@earendil-works/pi-ai/utils/estimate';

/** One chat message together with the model-facing messages it stands for. */
export interface ITranscriptEntry {
  readonly message: IChatMessage;
  readonly agentMessages: readonly Message[];
}

function toRow(entry: ITranscriptEntry, sessionId: string, sortOrder: number): IChatMessageEntityInsert {
  const { message, agentMessages } = entry;
  return {
    id: message.id,
    sessionId,
    role: message.role,
    parts: message.parts,
    agentMessages: [...agentMessages],
    usage: message.usage ?? null,
    compactMetadata: message.compactMetadata ?? null,
    sortOrder,
    createdAt: new Date(message.createdAt).toISOString(),
  };
}

function fromRow(row: IChatMessageEntity): ITranscriptEntry {
  return {
    message: {
      id: row.id,
      role: row.role as IChatMessage['role'],
      parts: row.parts as IMessagePart[],
      usage: (row.usage as IChatUsage | null) ?? undefined,
      compactMetadata: (row.compactMetadata as ICompactMetadata | null) ?? undefined,
      createdAt: new Date(row.createdAt).getTime(),
    },
    agentMessages: row.agentMessages as Message[],
  };
}

function isForeignKeyError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const { code, message } = error as { code?: string; message?: unknown };
  return code === 'SQLITE_CONSTRAINT_FOREIGNKEY'
    || (typeof message === 'string' && /FOREIGN KEY constraint failed/i.test(message));
}

/**
 * Failed and aborted responses are never replayed, so they contribute nothing to the context. Tool `details` only
 * serve hooks; dropping them keeps persisted rows small and serializable.
 */
export function toAssistantEntry(
  message: IChatMessage,
  assistant: AssistantMessage,
  toolResults: readonly ToolResultMessage[]
): ITranscriptEntry {
  if (assistant.stopReason === 'error' || assistant.stopReason === 'aborted') {
    return { message, agentMessages: [] };
  }
  return {
    message,
    agentMessages: [assistant, ...toolResults.map(({ details: _details, ...result }) => result as ToolResultMessage)],
  };
}

export function toUserEntry(message: IChatMessage, agentMessage: UserMessage): ITranscriptEntry {
  return { message, agentMessages: [agentMessage] };
}

/**
 * The conversation of the open session. The chat view, the model context and the database rows are all
 * derived from these entries, so they cannot drift apart. Writes are applied in call order.
 */
export class ChatTranscript {
  private _sessionId: string | null = null;
  private _entries: readonly ITranscriptEntry[] = [];
  private _messages: IChatMessage[] = [];
  private _contextTokens = 0;
  private _writes: Promise<void> = Promise.resolve();

  constructor(
    private readonly _repository: ChatRepository,
    private readonly _logService: ILogService,
    private readonly _onSessionMissing: (sessionId: string) => void
  ) {}

  get entries(): readonly ITranscriptEntry[] {
    return this._entries;
  }

  get messages(): IChatMessage[] {
    return this._messages;
  }

  get context(): Message[] {
    return this._entries.flatMap((entry) => entry.agentMessages);
  }

  get contextTokens(): number {
    return this._contextTokens;
  }

  open(sessionId: string, rows: readonly IChatMessageEntity[] = []): void {
    this._sessionId = sessionId;
    this._setEntries(rows.map(fromRow));
  }

  close(): void {
    this._sessionId = null;
    this._setEntries([]);
  }

  append(entry: ITranscriptEntry): void {
    const sortOrder = this._entries.length;
    this._setEntries([...this._entries, entry]);
    this._write((sessionId) => this._repository.addMessage(toRow(entry, sessionId, sortOrder)));
  }

  truncate(length: number): void {
    if (length < this._entries.length) {
      this.replace(this._entries.slice(0, length));
    }
  }

  replace(entries: readonly ITranscriptEntry[]): void {
    this._setEntries(entries);
    this._write((sessionId) => this._repository.replaceSessionMessages(
      sessionId,
      entries.map((entry, index) => toRow(entry, sessionId, index))
    ));
  }

  /** Resolves once every write issued so far has settled. */
  flush(): Promise<void> {
    return this._writes;
  }

  private _setEntries(entries: readonly ITranscriptEntry[]): void {
    this._entries = entries;
    this._messages = entries.map((entry) => entry.message);
    this._contextTokens = estimateContextTokens(this.context).tokens;
  }

  private _write(operation: (sessionId: string) => Promise<unknown>): void {
    const sessionId = this._sessionId;
    if (!sessionId) {
      return;
    }
    this._writes = this._writes.then(async () => {
      try {
        await operation(sessionId);
      } catch (error) {
        if (isForeignKeyError(error)) {
          this._onSessionMissing(sessionId);
          return;
        }
        this._logService.error('[ChatTranscript] Failed to persist messages:', error);
      }
    });
  }
}
