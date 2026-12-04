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

import type { SDKMessage, SDKPartialAssistantMessage, SessionMessage, SlashCommand } from '@anthropic-ai/claude-agent-sdk';
import type { IACPAvailableCommand, IACPStreamEvent } from '@termlnk/acp';
import type { IPlanEntry, IToolDiff, IToolOutput } from '@termlnk/agent';
import type { IMessageStreamState } from '../translate/message-stream';
import { createMessageStreamState, ensureAssistantMessage, ensureUserMessage, newStreamId } from '../translate/message-stream';

export interface IClaudeTranslatorState extends IMessageStreamState {
  /** API message ids whose text arrived as stream events; the full message must not repeat it. */
  streamedMessageIds: Set<string>;
  /** A content block just started, so the next delta opens a new part. */
  blockBoundary: boolean;
}

export function createClaudeTranslatorState(): IClaudeTranslatorState {
  return { ...createMessageStreamState(), streamedMessageIds: new Set(), blockBoundary: true };
}

/** Content blocks are read loosely: stored history is untyped, and live messages are a subtype of this. */
interface IBlock {
  type: string;
  [key: string]: unknown;
}

/**
 * A live SDK message. User prompts are echoed by the connection, and messages
 * of sub-agents (parent_tool_use_id set) stay inside their Task tool call.
 */
export function translateClaudeMessage(
  message: SDKMessage,
  state: IClaudeTranslatorState,
  now = Date.now()
): IACPStreamEvent[] {
  const events: IACPStreamEvent[] = [];
  switch (message.type) {
    case 'stream_event':
      if (message.parent_tool_use_id === null) {
        translateStreamEvent(message.event, state, events, now);
      }
      break;
    case 'assistant':
      if (message.parent_tool_use_id === null) {
        translateAssistantMessage(message.message.id, message.message.content as unknown[], state, events, now);
      }
      break;
    case 'user':
      if (message.parent_tool_use_id === null) {
        translateToolResults(message.message.content, state, events, now);
      }
      break;
    case 'system':
      if (message.subtype === 'init') {
        events.push({ type: 'mode_update', currentModeId: message.permissionMode });
      } else if (message.subtype === 'commands_changed') {
        events.push({ type: 'commands_update', commands: message.commands.map(toCommand) });
      }
      break;
    default:
      break;
  }
  return events;
}

/** One stored message of a past conversation. */
export function translateClaudeHistoryMessage(
  message: SessionMessage,
  state: IClaudeTranslatorState,
  now = Date.now()
): IACPStreamEvent[] {
  const events: IACPStreamEvent[] = [];
  if (message.parent_tool_use_id !== null || !isRecord(message.message)) {
    return events;
  }
  const { id, content } = message.message;
  if (message.type === 'assistant' && Array.isArray(content)) {
    translateAssistantMessage(typeof id === 'string' ? id : undefined, content, state, events, now);
  } else if (message.type === 'user') {
    const text = typeof content === 'string'
      ? content
      : Array.isArray(content) ? content.filter(isBlock).map((b) => (b.type === 'text' ? String(b.text ?? '') : '')).join('') : '';
    if (text) {
      state.userMessageId = null;
      const messageId = ensureUserMessage(state, events, now, newStreamId);
      events.push({ type: 'part_append', messageId, part: { type: 'text', text } });
    }
    translateToolResults(content, state, events, now);
  }
  return events;
}

function translateStreamEvent(
  event: SDKPartialAssistantMessage['event'],
  state: IClaudeTranslatorState,
  events: IACPStreamEvent[],
  now: number
): void {
  switch (event.type) {
    case 'message_start':
      state.streamedMessageIds.add(event.message.id);
      state.blockBoundary = true;
      break;
    case 'content_block_start':
      state.blockBoundary = true;
      break;
    case 'content_block_delta': {
      const { delta } = event;
      if (delta.type === 'text_delta') {
        appendText(state, events, now, { type: 'text', text: delta.text });
      } else if (delta.type === 'thinking_delta') {
        appendText(state, events, now, { type: 'thinking', thinking: delta.thinking });
      }
      break;
    }
    default:
      break;
  }
}

function translateAssistantMessage(
  apiMessageId: string | undefined,
  content: unknown[],
  state: IClaudeTranslatorState,
  events: IACPStreamEvent[],
  now: number
): void {
  const streamed = apiMessageId !== undefined && state.streamedMessageIds.delete(apiMessageId);
  for (const block of content.filter(isBlock)) {
    switch (block.type) {
      case 'text':
        if (!streamed && typeof block.text === 'string' && block.text) {
          state.blockBoundary = true;
          appendText(state, events, now, { type: 'text', text: block.text });
        }
        break;
      case 'thinking':
        if (!streamed && typeof block.thinking === 'string' && block.thinking) {
          state.blockBoundary = true;
          appendText(state, events, now, { type: 'thinking', thinking: block.thinking });
        }
        break;
      case 'tool_use':
      case 'server_tool_use':
      case 'mcp_tool_use':
        translateToolUse(block, state, events, now);
        break;
      default:
        break;
    }
  }
}

function translateToolUse(block: IBlock, state: IClaudeTranslatorState, events: IACPStreamEvent[], now: number): void {
  if (typeof block.id !== 'string' || typeof block.name !== 'string') {
    return;
  }
  const input = isRecord(block.input) ? block.input : undefined;
  const messageId = ensureAssistantMessage(state, events, now, newStreamId);
  state.toolMessageIds.set(block.id, messageId);
  state.blockBoundary = true;
  const diff = input ? toolDiff(block.name, input) : undefined;
  events.push({
    type: 'tool_update',
    messageId,
    part: {
      type: 'tool',
      toolCallId: block.id,
      toolName: block.name,
      state: 'input-available',
      input,
      output: diff ? { diff } : undefined,
    },
  });
  const plan = block.name === 'TodoWrite' && input ? toPlan(input.todos) : undefined;
  if (plan) {
    events.push({ type: 'plan', messageId, entries: plan });
  }
}

function translateToolResults(content: unknown, state: IClaudeTranslatorState, events: IACPStreamEvent[], now: number): void {
  if (!Array.isArray(content)) {
    return;
  }
  for (const block of content.filter(isBlock)) {
    if (block.type !== 'tool_result' || typeof block.tool_use_id !== 'string') {
      continue;
    }
    const messageId = state.toolMessageIds.get(block.tool_use_id) ?? ensureAssistantMessage(state, events, now, newStreamId);
    const isError = block.is_error === true;
    const text = resultText(block.content);
    const output: IToolOutput = text ? { text, isError } : { isError };
    events.push({
      type: 'tool_update',
      messageId,
      // 'tool' keeps the name from the tool_use when merged.
      part: { type: 'tool', toolCallId: block.tool_use_id, toolName: 'tool', state: isError ? 'output-error' : 'output-available', output },
    });
  }
}

function appendText(
  state: IClaudeTranslatorState,
  events: IACPStreamEvent[],
  now: number,
  part: { type: 'text'; text: string } | { type: 'thinking'; thinking: string }
): void {
  const messageId = ensureAssistantMessage(state, events, now, newStreamId);
  events.push({ type: 'part_append', messageId, part, merge: !state.blockBoundary });
  state.blockBoundary = false;
}

function toolDiff(toolName: string, input: Record<string, unknown>): IToolDiff[] | undefined {
  const path = input.file_path;
  if (typeof path !== 'string') {
    return undefined;
  }
  if (toolName === 'Edit' && typeof input.new_string === 'string') {
    return [{ path, oldText: typeof input.old_string === 'string' ? input.old_string : null, newText: input.new_string }];
  }
  if (toolName === 'Write' && typeof input.content === 'string') {
    return [{ path, oldText: null, newText: input.content }];
  }
  return undefined;
}

function toPlan(todos: unknown): IPlanEntry[] | undefined {
  if (!Array.isArray(todos)) {
    return undefined;
  }
  return todos.filter(isRecord).map((todo) => ({
    content: String(todo.content ?? ''),
    priority: 'medium',
    status: todo.status === 'in_progress' || todo.status === 'completed' ? todo.status : 'pending',
  }));
}

function resultText(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }
  if (!Array.isArray(content)) {
    return '';
  }
  return content.filter(isBlock).map((b) => (b.type === 'text' ? String(b.text ?? '') : '')).filter(Boolean).join('\n');
}

export function toCommand(command: SlashCommand): IACPAvailableCommand {
  return {
    name: command.name,
    description: command.description || undefined,
    inputHint: command.argumentHint || undefined,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBlock(value: unknown): value is IBlock {
  return isRecord(value) && typeof value.type === 'string';
}
