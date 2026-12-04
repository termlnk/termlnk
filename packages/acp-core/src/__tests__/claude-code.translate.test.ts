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

import type { SDKMessage, SessionMessage } from '@anthropic-ai/claude-agent-sdk';
import { describe, expect, it } from 'vitest';
import { createClaudeTranslatorState, translateClaudeHistoryMessage, translateClaudeMessage } from '../services/session/claude-code/translate';
import { reduceStreamEvents } from '../services/session/translate/message-stream';

const NOW = 1_700_000_000_000;

// Fixtures carry only the fields the translator reads.
const sdk = (value: Record<string, unknown>) => ({ parent_tool_use_id: null, ...value }) as unknown as SDKMessage;
const stream = (event: Record<string, unknown>) => sdk({ type: 'stream_event', event });
const assistant = (id: string, content: unknown[]) => sdk({ type: 'assistant', message: { id, content } });
const toolResult = (content: unknown[]) => sdk({ type: 'user', message: { role: 'user', content } });

function run(messages: SDKMessage[]) {
  const state = createClaudeTranslatorState();
  return reduceStreamEvents([], messages.flatMap((m) => translateClaudeMessage(m, state, NOW)));
}

describe('translateClaudeMessage', () => {
  it('streams deltas per content block and skips the repeated full message', () => {
    const messages = run([
      stream({ type: 'message_start', message: { id: 'msg_1' } }),
      stream({ type: 'content_block_start', index: 0 }),
      stream({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'Hmm' } }),
      stream({ type: 'content_block_start', index: 1 }),
      stream({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Hel' } }),
      stream({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'lo' } }),
      assistant('msg_1', [{ type: 'thinking', thinking: 'Hmm' }, { type: 'text', text: 'Hello' }]),
    ]);
    expect(messages).toHaveLength(1);
    expect(messages[0].parts).toEqual([
      { type: 'thinking', thinking: 'Hmm' },
      { type: 'text', text: 'Hello' },
    ]);
  });

  it('pairs a tool_use with its tool_result and keeps the tool name', () => {
    const messages = run([
      assistant('msg_1', [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'ls' } }]),
      toolResult([{ type: 'tool_result', tool_use_id: 't1', content: [{ type: 'text', text: 'a.ts' }] }]),
    ]);
    expect(messages[0].parts).toEqual([
      expect.objectContaining({ toolCallId: 't1', toolName: 'Bash', state: 'output-available', input: { command: 'ls' }, output: { text: 'a.ts', isError: false } }),
    ]);
  });

  it('turns Edit input into a diff and TodoWrite into a plan', () => {
    const state = createClaudeTranslatorState();
    const events = translateClaudeMessage(assistant('msg_1', [
      { type: 'tool_use', id: 'e1', name: 'Edit', input: { file_path: '/a.ts', old_string: 'x', new_string: 'y' } },
      { type: 'tool_use', id: 'p1', name: 'TodoWrite', input: { todos: [{ content: 'Ship', status: 'in_progress' }] } },
    ]), state, NOW);
    expect(events).toContainEqual(expect.objectContaining({
      type: 'tool_update',
      part: expect.objectContaining({ toolCallId: 'e1', output: { diff: [{ path: '/a.ts', oldText: 'x', newText: 'y' }] } }),
    }));
    expect(events).toContainEqual(expect.objectContaining({
      type: 'plan',
      entries: [{ content: 'Ship', priority: 'medium', status: 'in_progress' }],
    }));
  });

  it('ignores messages of sub-agents', () => {
    const state = createClaudeTranslatorState();
    const message = { ...assistant('msg_1', [{ type: 'text', text: 'inner' }]), parent_tool_use_id: 'task_1' } as SDKMessage;
    expect(translateClaudeMessage(message, state, NOW)).toEqual([]);
  });
});

describe('translateClaudeHistoryMessage', () => {
  it('replays stored user and assistant messages', () => {
    const state = createClaudeTranslatorState();
    const stored = [
      { type: 'user', parent_tool_use_id: null, message: { role: 'user', content: 'hi' } },
      { type: 'assistant', parent_tool_use_id: null, message: { id: 'msg_1', content: [{ type: 'text', text: 'hello' }] } },
      { type: 'user', parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'text', text: 'again' }] } },
    ] as unknown as SessionMessage[];
    const messages = reduceStreamEvents([], stored.flatMap((m) => translateClaudeHistoryMessage(m, state, NOW)));
    expect(messages.map((m) => [m.role, m.parts])).toEqual([
      ['user', [{ type: 'text', text: 'hi' }]],
      ['assistant', [{ type: 'text', text: 'hello' }]],
      ['user', [{ type: 'text', text: 'again' }]],
    ]);
  });
});
