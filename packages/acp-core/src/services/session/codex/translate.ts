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

import type { IACPStreamEvent } from '@termlnk/acp';
import type { IPlanEntry, IToolPart, ToolPartState } from '@termlnk/agent';
import type { IMessageStreamState } from '../translate/message-stream';
import type { ICodexNotifications } from './app-server-client';
import type { ThreadItem } from './protocol/v2/ThreadItem';
import type { TurnPlanStepStatus } from './protocol/v2/TurnPlanStepStatus';
import { createMessageStreamState, ensureAssistantMessage, ensureUserMessage, newStreamId } from '../translate/message-stream';

export type CodexNotification = {
  [M in keyof ICodexNotifications]: { method: M; params: ICodexNotifications[M] };
}[keyof ICodexNotifications];

export interface ICodexTranslatorState extends IMessageStreamState {
  /** Items whose text arrived as deltas; their completion must not repeat it. */
  streamedItems: Set<string>;
  /** Command output so far per item: a tool update replaces the output text, it does not append. */
  commandOutput: Map<string, string>;
  /** Item the last text/thinking delta belonged to, so the next item starts a new part. */
  lastTextItemId: string | null;
}

export function createCodexTranslatorState(): ICodexTranslatorState {
  return {
    ...createMessageStreamState(),
    streamedItems: new Set(),
    commandOutput: new Map(),
    lastTextItemId: null,
  };
}

/** Live notifications of a running turn. The user message is echoed by the connection, not here. */
export function translateCodexNotification(
  notification: CodexNotification,
  state: ICodexTranslatorState,
  now = Date.now()
): IACPStreamEvent[] {
  const events: IACPStreamEvent[] = [];
  switch (notification.method) {
    case 'item/agentMessage/delta': {
      const { itemId, delta } = notification.params;
      appendText(state, events, now, itemId, { type: 'text', text: delta });
      state.streamedItems.add(itemId);
      break;
    }
    case 'item/reasoning/textDelta':
    case 'item/reasoning/summaryTextDelta': {
      const { itemId, delta } = notification.params;
      appendText(state, events, now, itemId, { type: 'thinking', thinking: delta });
      state.streamedItems.add(itemId);
      break;
    }
    case 'item/commandExecution/outputDelta': {
      const { itemId, delta } = notification.params;
      const text = (state.commandOutput.get(itemId) ?? '') + delta;
      state.commandOutput.set(itemId, text);
      pushTool(state, events, now, { toolCallId: itemId, toolName: 'Shell', state: 'input-available', output: { text } });
      break;
    }
    case 'item/started':
      translateItem(notification.params.item, state, events, now, false);
      break;
    case 'item/completed':
      translateItem(notification.params.item, state, events, now, true);
      break;
    case 'turn/plan/updated': {
      const messageId = ensureAssistantMessage(state, events, now, newStreamId);
      events.push({ type: 'plan', messageId, entries: notification.params.plan.map((step) => toPlanEntry(step.step, step.status)) });
      break;
    }
    case 'thread/name/updated': {
      const title = notification.params.threadName;
      if (title) {
        events.push({ type: 'title_update', title });
      }
      break;
    }
    default:
      break;
  }
  return events;
}

/** One stored item of a past turn, replayed as if it had just completed. */
export function translateCodexHistoryItem(
  item: ThreadItem,
  state: ICodexTranslatorState,
  now = Date.now()
): IACPStreamEvent[] {
  const events: IACPStreamEvent[] = [];
  if (item.type === 'userMessage') {
    const text = item.content.map((input) => (input.type === 'text' ? input.text : '')).join('');
    // Every stored user message is its own turn.
    state.userMessageId = null;
    const messageId = ensureUserMessage(state, events, now, newStreamId);
    if (text) {
      events.push({ type: 'part_append', messageId, part: { type: 'text', text } });
    }
    return events;
  }
  translateItem(item, state, events, now, true);
  return events;
}

function translateItem(
  item: ThreadItem,
  state: ICodexTranslatorState,
  events: IACPStreamEvent[],
  now: number,
  completed: boolean
): void {
  switch (item.type) {
    case 'agentMessage':
      if (completed && !state.streamedItems.delete(item.id) && item.text) {
        appendText(state, events, now, item.id, { type: 'text', text: item.text });
      }
      break;
    case 'reasoning': {
      const text = [...item.summary, ...item.content].join('\n\n');
      if (completed && !state.streamedItems.delete(item.id) && text) {
        appendText(state, events, now, item.id, { type: 'thinking', thinking: text });
      }
      break;
    }
    case 'commandExecution': {
      const streamed = state.commandOutput.get(item.id);
      if (completed) {
        state.commandOutput.delete(item.id);
      }
      const text = item.aggregatedOutput ?? streamed;
      pushTool(state, events, now, {
        toolCallId: item.id,
        toolName: 'Shell',
        state: completed ? toolState(item.status === 'completed' && (item.exitCode ?? 0) === 0) : 'input-available',
        input: { command: item.command, cwd: item.cwd },
        output: text ? { text } : undefined,
      });
      break;
    }
    case 'fileChange': {
      const diff = item.changes.map((change) => change.diff).filter(Boolean).join('\n');
      pushTool(state, events, now, {
        toolCallId: item.id,
        toolName: 'Edit',
        state: completed ? toolState(item.status === 'completed') : 'input-available',
        input: { path: item.changes.map((change) => change.path).join(', ') },
        output: diff ? { text: diff } : undefined,
      });
      break;
    }
    case 'mcpToolCall': {
      const text = item.error?.message ?? item.result?.content.map(contentText).filter(Boolean).join('\n');
      pushTool(state, events, now, {
        toolCallId: item.id,
        toolName: `${item.server}.${item.tool}`,
        state: completed ? toolState(item.status === 'completed' && !item.error) : 'input-available',
        input: toInput(item.arguments),
        output: text ? { text } : undefined,
      });
      break;
    }
    case 'dynamicToolCall': {
      const text = item.contentItems?.map((c) => (c.type === 'inputText' ? c.text : '')).filter(Boolean).join('\n');
      pushTool(state, events, now, {
        toolCallId: item.id,
        toolName: item.tool,
        state: completed ? toolState(item.success !== false) : 'input-available',
        input: toInput(item.arguments),
        output: text ? { text } : undefined,
      });
      break;
    }
    case 'webSearch':
      pushTool(state, events, now, {
        toolCallId: item.id,
        toolName: 'WebSearch',
        state: completed ? 'output-available' : 'input-available',
        input: { query: item.query },
      });
      break;
    default:
      break;
  }
}

function appendText(
  state: ICodexTranslatorState,
  events: IACPStreamEvent[],
  now: number,
  itemId: string,
  part: { type: 'text'; text: string } | { type: 'thinking'; thinking: string }
): void {
  const messageId = ensureAssistantMessage(state, events, now, newStreamId);
  events.push({ type: 'part_append', messageId, part, merge: state.lastTextItemId === itemId });
  state.lastTextItemId = itemId;
}

function pushTool(
  state: ICodexTranslatorState,
  events: IACPStreamEvent[],
  now: number,
  part: Omit<IToolPart, 'type'>
): void {
  const messageId = state.toolMessageIds.get(part.toolCallId) ?? ensureAssistantMessage(state, events, now, newStreamId);
  state.toolMessageIds.set(part.toolCallId, messageId);
  state.lastTextItemId = null;
  events.push({ type: 'tool_update', messageId, part: { type: 'tool', ...part } });
}

function toolState(succeeded: boolean): ToolPartState {
  return succeeded ? 'output-available' : 'output-error';
}

function toPlanEntry(content: string, status: TurnPlanStepStatus): IPlanEntry {
  return { content, priority: 'medium', status: status === 'inProgress' ? 'in_progress' : status };
}

function toInput(value: unknown): Record<string, unknown> | undefined {
  if (value == null) {
    return undefined;
  }
  return typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : { value };
}

/** MCP content blocks arrive untyped; only their text is shown. */
function contentText(block: unknown): string {
  if (block && typeof block === 'object' && 'text' in block && typeof block.text === 'string') {
    return block.text;
  }
  return '';
}
