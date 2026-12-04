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

import type { ThreadItem } from '../services/session/codex/protocol/v2/ThreadItem';
import type { CodexNotification } from '../services/session/codex/translate';
import { describe, expect, it } from 'vitest';
import { createCodexTranslatorState, translateCodexHistoryItem, translateCodexNotification } from '../services/session/codex/translate';
import { reduceStreamEvents } from '../services/session/translate/message-stream';

const NOW = 1_700_000_000_000;

// Fixtures carry only the fields the translator reads.
const note = (method: string, params: Record<string, unknown>) => ({ method, params }) as unknown as CodexNotification;
const item = (value: Record<string, unknown>) => value as unknown as ThreadItem;

function run(notifications: CodexNotification[]) {
  const state = createCodexTranslatorState();
  return reduceStreamEvents([], notifications.flatMap((n) => translateCodexNotification(n, state, NOW)));
}

describe('translateCodexNotification', () => {
  it('merges deltas of one item and starts a new part for the next item', () => {
    const messages = run([
      note('item/reasoning/textDelta', { itemId: 'r1', delta: 'Think' }),
      note('item/reasoning/textDelta', { itemId: 'r1', delta: 'ing' }),
      note('item/agentMessage/delta', { itemId: 'm1', delta: 'Hello' }),
      note('item/agentMessage/delta', { itemId: 'm1', delta: ' world' }),
      note('item/completed', { item: item({ type: 'agentMessage', id: 'm1', text: 'Hello world' }) }),
    ]);
    expect(messages).toHaveLength(1);
    expect(messages[0].parts).toEqual([
      { type: 'thinking', thinking: 'Thinking' },
      { type: 'text', text: 'Hello world' },
    ]);
  });

  it('emits the text of an item that completed without deltas', () => {
    const messages = run([
      note('item/completed', { item: item({ type: 'agentMessage', id: 'm1', text: 'Done' }) }),
    ]);
    expect(messages[0].parts).toEqual([{ type: 'text', text: 'Done' }]);
  });

  it('accumulates command output, since a tool update replaces it', () => {
    const command = { type: 'commandExecution', id: 'c1', command: 'ls', cwd: '/w' };
    const messages = run([
      note('item/started', { item: item({ ...command, status: 'inProgress' }) }),
      note('item/commandExecution/outputDelta', { itemId: 'c1', delta: 'a\n' }),
      note('item/commandExecution/outputDelta', { itemId: 'c1', delta: 'b\n' }),
    ]);
    expect(messages[0].parts).toEqual([
      expect.objectContaining({ toolCallId: 'c1', toolName: 'Shell', state: 'input-available', input: { command: 'ls', cwd: '/w' }, output: { text: 'a\nb\n' } }),
    ]);
  });

  it('marks a command with a non-zero exit code as failed', () => {
    const messages = run([
      note('item/completed', {
        item: item({ type: 'commandExecution', id: 'c1', command: 'false', cwd: '/w', status: 'completed', exitCode: 1, aggregatedOutput: 'boom' }),
      }),
    ]);
    expect(messages[0].parts).toEqual([
      expect.objectContaining({ toolCallId: 'c1', state: 'output-error', output: { text: 'boom' } }),
    ]);
  });

  it('maps plan steps and thread renames', () => {
    const state = createCodexTranslatorState();
    const plan = translateCodexNotification(note('turn/plan/updated', {
      plan: [{ step: 'Read', status: 'completed' }, { step: 'Write', status: 'inProgress' }],
    }), state, NOW);
    expect(plan.at(-1)).toEqual(expect.objectContaining({
      type: 'plan',
      entries: [
        { content: 'Read', priority: 'medium', status: 'completed' },
        { content: 'Write', priority: 'medium', status: 'in_progress' },
      ],
    }));
    expect(translateCodexNotification(note('thread/name/updated', { threadName: 'Fix build' }), state, NOW))
      .toEqual([{ type: 'title_update', title: 'Fix build' }]);
  });
});

describe('translateCodexHistoryItem', () => {
  it('replays each user message as its own turn', () => {
    const state = createCodexTranslatorState();
    const events = [
      item({ type: 'userMessage', id: 'u1', content: [{ type: 'text', text: 'one' }] }),
      item({ type: 'agentMessage', id: 'm1', text: 'reply' }),
      item({ type: 'userMessage', id: 'u2', content: [{ type: 'text', text: 'two' }] }),
    ].flatMap((i) => translateCodexHistoryItem(i, state, NOW));
    const messages = reduceStreamEvents([], events);
    expect(messages.map((m) => [m.role, m.parts])).toEqual([
      ['user', [{ type: 'text', text: 'one' }]],
      ['assistant', [{ type: 'text', text: 'reply' }]],
      ['user', [{ type: 'text', text: 'two' }]],
    ]);
  });
});
