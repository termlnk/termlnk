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

import type { SessionUpdate } from '@agentclientprotocol/sdk';
import type { IACPStreamEvent } from '@termlnk/acp';
import type { IPlanEntry } from '@termlnk/agent';
import type { IMessageStreamState } from './message-stream';
import { ensureAssistantMessage, ensureUserMessage, newStreamId } from './message-stream';
import { translateToolCall, translateToolCallUpdate } from './tool-call';

/**
 * Translate one ACP SessionUpdate into zero or more IACPStreamEvent values.
 * Pure with respect to I/O; mutates `state` for streaming continuity.
 */
export function translateSessionUpdate(
  update: SessionUpdate,
  state: IMessageStreamState,
  options: { now?: number; newId?: () => string } = {}
): IACPStreamEvent[] {
  const now = options.now ?? Date.now();
  const newId = options.newId ?? newStreamId;
  const events: IACPStreamEvent[] = [];

  switch (update.sessionUpdate) {
    case 'agent_message_chunk': {
      const text = contentBlockToText(update.content);
      if (text === null) {
        break;
      }
      const messageId = ensureAssistantMessage(state, events, now, newId);
      events.push({
        type: 'part_append',
        messageId,
        part: { type: 'text', text },
        merge: true,
      });
      break;
    }
    case 'agent_thought_chunk': {
      const text = contentBlockToText(update.content);
      if (text === null) {
        break;
      }
      const messageId = ensureAssistantMessage(state, events, now, newId);
      events.push({
        type: 'part_append',
        messageId,
        part: { type: 'thinking', thinking: text },
        merge: true,
      });
      break;
    }
    case 'user_message_chunk': {
      const text = contentBlockToText(update.content);
      if (text === null) {
        break;
      }
      const messageId = ensureUserMessage(state, events, now, newId);
      events.push({
        type: 'part_append',
        messageId,
        part: { type: 'text', text },
        merge: true,
      });
      break;
    }
    case 'tool_call': {
      const messageId = ensureAssistantMessage(state, events, now, newId);
      state.toolMessageIds.set(update.toolCallId, messageId);
      const part = translateToolCall(update);
      events.push({ type: 'tool_update', messageId, part });
      break;
    }
    case 'tool_call_update': {
      const messageId =
        state.toolMessageIds.get(update.toolCallId)
        ?? ensureAssistantMessage(state, events, now, newId);
      state.toolMessageIds.set(update.toolCallId, messageId);
      const part = translateToolCallUpdate(update);
      events.push({ type: 'tool_update', messageId, part });
      break;
    }
    case 'plan': {
      const messageId = ensureAssistantMessage(state, events, now, newId);
      events.push({
        type: 'plan',
        messageId,
        entries: (update.entries ?? []).map(mapPlanEntry),
      });
      break;
    }
    case 'current_mode_update': {
      events.push({
        type: 'mode_update',
        currentModeId: update.currentModeId,
      });
      break;
    }
    case 'available_commands_update': {
      events.push({
        type: 'commands_update',
        commands: (update.availableCommands ?? []).map((c) => ({
          name: c.name,
          description: c.description || undefined,
          inputHint: c.input?.hint ?? undefined,
        })),
      });
      break;
    }
    case 'session_info_update': {
      if (typeof update.title === 'string' && update.title.length > 0) {
        events.push({ type: 'title_update', title: update.title });
      }
      break;
    }
    case 'config_option_update': {
      // Model/mode options often arrive here; surface title-level changes only for now.
      break;
    }
    case 'usage_update':
    default:
      break;
  }

  return events;
}

function mapPlanEntry(entry: { content: string; priority: IPlanEntry['priority']; status: IPlanEntry['status'] }): IPlanEntry {
  return {
    content: entry.content,
    priority: entry.priority,
    status: entry.status,
  };
}

function contentBlockToText(content: { type: string; text?: string } | undefined): string | null {
  if (!content) {
    return null;
  }
  if (content.type === 'text' && typeof content.text === 'string') {
    return content.text;
  }
  // Non-text blocks (image/resource) are ignored for streaming text.
  return null;
}
