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

import type { AgentTool } from '@earendil-works/pi-agent-core';
import type { FauxResponseStep, Message, SimpleStreamOptions, TranscriptContext } from '@earendil-works/pi-ai';
import type { IChatMessage, ICompactConfig } from '@termlnk/agent';
import { createModels, fauxAssistantMessage, fauxProvider, fauxText, fauxThinking, fauxToolCall, getInitialSystemMessage } from '@earendil-works/pi-ai';
import { estimateMessageTokens } from '@earendil-works/pi-ai/utils/estimate';
import { of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AIAgentService } from './ai-agent.service';

const COMPACT_CONFIG: ICompactConfig = { enabled: true, thresholdPercent: 80, keepRecentMessages: 2 };
const TITLE_MAX_TOKENS = 50;
const SUMMARY_MAX_TOKENS = 20000;

class FakeChatRepository {
  readonly changed$ = new Subject<{ type: string; sessionId: string }>();
  readonly rows = new Map<string, any[]>();
  readonly titles = new Map<string, string>();

  async createSession({ id }: { id: string }) {
    this.rows.set(id, []);
  }

  async getSession(id: string) {
    return this.rows.has(id) ? { id } : null;
  }

  async listSessions() {
    return [...this.rows.keys()].reverse().map((id) => ({ id }));
  }

  async updateSession() {}

  async renameSession(id: string, title: string) {
    this.titles.set(id, title);
  }

  async addMessage(row: any) {
    this.rows.get(row.sessionId)!.push(JSON.parse(JSON.stringify(row)));
  }

  async getMessages(id: string) {
    return this.rows.get(id) ?? [];
  }

  async replaceSessionMessages(id: string, rows: any[]) {
    this.rows.set(id, JSON.parse(JSON.stringify(rows)));
  }
}

interface IHarnessOptions {
  readonly contextWindow?: number;
  readonly repository?: FakeChatRepository;
  readonly compact?: ICompactConfig;
}

function createHarness({ contextWindow = 100_000, repository = new FakeChatRepository(), compact = COMPACT_CONFIG }: IHarnessOptions = {}) {
  const faux = fauxProvider({ provider: 'faux', api: 'faux', models: [{ id: 'm', contextWindow, reasoning: true }] });
  const models = createModels();
  models.setProvider(faux.provider);
  const auxiliary = fauxProvider({ provider: 'faux', api: 'faux', models: [{ id: 'm' }] });
  const requests: Message[][] = [];
  const options: (SimpleStreamOptions | undefined)[] = [];
  const summaryPrompts: string[] = [];

  const llmProviderService = {
    resolveModel: () => faux.getModel(),
    getProviderConfig: () => null,
    streamSimple: (model: any, context: TranscriptContext, streamOptions?: SimpleStreamOptions) => {
      requests.push(structuredClone(context.messages));
      options.push(streamOptions);
      return models.streamSimple(model, context, streamOptions);
    },
    completeSimple: async (_model: any, context: any, streamOptions: SimpleStreamOptions) => {
      if (streamOptions.maxTokens === SUMMARY_MAX_TOKENS) {
        summaryPrompts.push(context.messages[0].content);
        if (summaryError) {
          return failWith(summaryError);
        }
      }
      auxiliary.setResponses([fauxAssistantMessage(streamOptions.maxTokens === TITLE_MAX_TOKENS ? '"Title"' : 'SUMMARY')]);
      const auxiliaryModels = createModels();
      auxiliaryModels.setProvider(auxiliary.provider);
      return auxiliaryModels.completeSimple(auxiliary.getModel(), context, streamOptions);
    },
  };
  let summaryError = '';
  const pendingRequests$ = new Subject<any[]>();
  const log = { debug: vi.fn(), log: vi.fn(), warn: vi.fn(), error: vi.fn(), setLogLevel: vi.fn() };
  const service = new AIAgentService(
    llmProviderService as any,
    repository as any,
    { pendingRequests$ } as any,
    { watch: () => of(compact) } as any,
    log as any
  );
  service.setModel('faux', 'm');
  service.setSystemPrompt('PROMPT');

  let state!: any;
  service.state$.subscribe((next) => {
    state = next;
  });
  return {
    service,
    repository,
    requests,
    options,
    summaryPrompts,
    pendingRequests$,
    failSummaries: (message: string) => {
      summaryError = message;
    },
    respond: (...steps: FauxResponseStep[]) => faux.setResponses(steps),
    get state() {
      return state;
    },
  };
}

function createTool(execute: AgentTool<any>['execute'], name = 'echo'): AgentTool<any> {
  return { name, label: name, description: name, parameters: { type: 'object' }, execute };
}

function okTool(text = 'ok'): AgentTool<any> {
  return createTool(async () => ({ content: [{ type: 'text', text }], details: {} }));
}

const callEcho = (id: string) => fauxAssistantMessage([fauxToolCall('echo', { id }, { id })], { stopReason: 'toolUse' });
const failWith = (errorMessage: string) => fauxAssistantMessage([], { stopReason: 'error', errorMessage });
const roles = (messages: Message[]) => messages.map((message) => message.role);
const texts = (messages: IChatMessage[]) => messages.map((m) => m.parts.map((p) => ('text' in p ? p.text : p.type)).join('|'));
const nextTick = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.useRealTimers();
});

describe('AIAgentService conversation', () => {
  it('sends the prompt, tools and session id, and streams until the run settles', async () => {
    const h = createHarness();
    h.service.setTools([okTool()]);
    h.respond(callEcho('t1'), fauxAssistantMessage('done'));

    await h.service.sendMessage('go');

    expect(getInitialSystemMessage(h.requests[0])).toMatchObject({ content: 'PROMPT', toolsAdded: [{ name: 'echo' }] });
    expect(roles(h.requests[1])).toEqual(['system', 'user', 'assistant', 'toolResult']);
    expect(h.options[0]?.sessionId).toBe(h.service.getCurrentSessionId());
    expect(h.options[0]?.identity?.attribution).toBeNull();
    expect(h.state).toMatchObject({ status: 'idle', isStreaming: false, currentMessage: null });
    expect(texts(h.state.messages)).toEqual(['go', 'tool', 'done']);
    expect(h.state.messages[1].parts[0]).toMatchObject({ state: 'output-available', output: { text: 'ok' } });
  });

  it('uses the prompt that is current when a run starts', async () => {
    const h = createHarness();
    h.respond(fauxAssistantMessage('a'), fauxAssistantMessage('b'));
    await h.service.sendMessage('one');
    h.service.setSystemPrompt('PROMPT-B');
    await h.service.sendMessage('two');

    expect(h.requests[1].filter((m) => m.role === 'system').map((m) => m.content)).toEqual(['PROMPT-B']);
  });

  it('reports a missing model in the chat', async () => {
    const h = createHarness();
    (h.service as any)._modelRef = null;
    await h.service.sendMessage('go');

    expect(h.state.status).toBe('error');
    expect(h.state.messages[1].parts[0]).toMatchObject({ type: 'error', message: expect.stringContaining('No model configured') });
  });

  it('marks a failed tool as an error for the model and the chat', async () => {
    const h = createHarness();
    h.service.setTools([createTool(async () => ({ content: [{ type: 'text', text: 'denied' }], details: {}, isError: true }))]);
    h.respond(callEcho('t1'), fauxAssistantMessage('sorry'));
    await h.service.sendMessage('go');

    expect(h.requests[1].at(-1)).toMatchObject({ role: 'toolResult', isError: true });
    expect(h.state.messages[1].parts[0]).toMatchObject({ state: 'output-error', output: { text: 'denied', isError: true } });
  });

  it('shows a pending approval on its tool call', async () => {
    const h = createHarness();
    let finish!: () => void;
    h.service.setTools([createTool(() => new Promise((resolve) => {
      finish = () => resolve({ content: [], details: {} });
    }))]);
    h.respond(callEcho('t1'), fauxAssistantMessage('done'));
    const sent = h.service.sendMessage('go');
    await vi.waitFor(() => expect(finish).toBeDefined());

    h.pendingRequests$.next([{ id: 'r', toolCallId: 't1' }]);
    expect(h.state.currentMessage.parts[0]).toMatchObject({ state: 'awaiting-approval', permissionRequest: { id: 'r' } });
    h.pendingRequests$.next([]);
    expect(h.state.currentMessage.parts[0].state).toBe('input-available');
    finish();
    await sent;
  });

  it('names the session after the first reply', async () => {
    const h = createHarness();
    h.respond(fauxAssistantMessage('hello'));
    await h.service.sendMessage('hi');
    await vi.waitFor(() => expect(h.repository.titles.get(h.service.getCurrentSessionId()!)).toBe('Title'));
  });

  it('reports the reasoning level the model supports', () => {
    const h = createHarness();
    h.service.setThinkingLevel('max');
    expect(h.state.thinkingLevel).toBe('high');
  });
});

describe('AIAgentService queued messages', () => {
  it('delivers steering before the next request and keeps the order the model saw', async () => {
    const h = createHarness();
    h.service.setTools([createTool(async () => {
      await h.service.sendMessage('same');
      await h.service.sendMessage('later', { deliverAs: 'followUp' });
      return { content: [{ type: 'text', text: 'ok' }], details: {} };
    })]);
    h.respond(callEcho('t1'), fauxAssistantMessage('first'), fauxAssistantMessage('second'));
    await h.service.sendMessage('go');

    expect(roles(h.requests[1]).slice(-2)).toEqual(['toolResult', 'user']);
    expect(texts(h.state.messages)).toEqual(['go', 'tool', 'same', 'first', 'later', 'second']);
    expect(h.state.pendingMessageIds).toEqual([]);
  });

  it('cancels exactly the chosen message when two have the same text', async () => {
    const h = createHarness();
    h.service.setTools([createTool(async () => {
      await h.service.sendMessage('same');
      await h.service.sendMessage('same');
      await h.service.cancelPending(h.state.pendingMessageIds[0]);
      return { content: [], details: {} };
    })]);
    h.respond(callEcho('t1'), fauxAssistantMessage('done'));
    await h.service.sendMessage('go');

    expect(texts(h.state.messages)).toEqual(['go', 'tool', 'same', 'done']);
  });
});

describe('AIAgentService abort', () => {
  it('detaches from a tool that ignores the signal and never runs another request', async () => {
    const h = createHarness();
    let finish!: () => void;
    h.service.setTools([createTool(() => new Promise((resolve) => {
      finish = () => resolve({ content: [{ type: 'text', text: 'late' }], details: {} });
    }))]);
    h.respond(callEcho('t1'), fauxAssistantMessage('must not run'));
    const sent = h.service.sendMessage('go');
    await vi.waitFor(() => expect(finish).toBeDefined());

    h.service.abort();
    expect(h.state).toMatchObject({ status: 'idle', isStreaming: false, currentMessage: null });
    expect(h.state.messages[1].parts[0]).toMatchObject({ state: 'output-error', output: { text: 'Operation aborted' } });

    finish();
    await sent;
    expect(h.requests).toHaveLength(1);
    expect(texts(h.state.messages)).toEqual(['go', 'tool']);
  });

  it('continues from the aborted turn with every tool call answered', async () => {
    const h = createHarness();
    h.service.setTools([createTool(async () => {
      h.service.abort();
      return { content: [], details: {} };
    })]);
    h.respond(callEcho('t1'));
    await h.service.sendMessage('go');
    h.respond(fauxAssistantMessage('resumed'));
    await h.service.sendMessage('again');

    expect(roles(h.requests[1])).toEqual(['system', 'user', 'assistant', 'toolResult', 'user']);
  });

  it('keeps partial text visible but out of the context', async () => {
    const h = createHarness();
    h.respond(fauxAssistantMessage('a rather long partial reply that streams in several chunks'));
    const subscription = h.service.currentMessage$.subscribe((message) => {
      if (message && message.parts.length > 0) {
        queueMicrotask(() => h.service.abort());
      }
    });
    await h.service.sendMessage('go');
    subscription.unsubscribe();
    expect(h.state.messages).toHaveLength(2);

    h.respond(fauxAssistantMessage('ok'));
    await h.service.sendMessage('again');
    expect(roles(h.requests[1])).toEqual(['system', 'user', 'user']);
  });
});

describe('AIAgentService failures', () => {
  it('retries transient errors without leaving traces', async () => {
    vi.useFakeTimers();
    const h = createHarness();
    h.respond(failWith('503 service unavailable'), failWith('overloaded_error'), fauxAssistantMessage('ok'));
    const sent = h.service.sendMessage('go');
    await vi.advanceTimersByTimeAsync(2000 + 4000 + 1000);
    await sent;

    expect(h.requests).toHaveLength(3);
    expect(texts(h.state.messages)).toEqual(['go', 'ok']);
    expect(h.repository.rows.get(h.service.getCurrentSessionId()!)).toHaveLength(2);
  });

  it('does not retry an exhausted quota', async () => {
    const h = createHarness();
    h.respond(failWith('429 insufficient_quota: billing'));
    await h.service.sendMessage('go');

    expect(h.requests).toHaveLength(1);
    expect(h.state.status).toBe('error');
    expect(h.state.messages[1].parts).toEqual([{ type: 'error', message: '429 insufficient_quota: billing' }]);
  });

  it('stops retrying when aborted during the backoff', async () => {
    vi.useFakeTimers();
    const h = createHarness();
    h.respond(failWith('503'), fauxAssistantMessage('must not run'));
    const sent = h.service.sendMessage('go');
    await vi.advanceTimersByTimeAsync(500);
    h.service.abort();
    await sent;

    expect(h.requests).toHaveLength(1);
    expect(h.state.status).toBe('idle');
  });

  it('compacts and continues once after a context overflow', async () => {
    const h = createHarness();
    h.respond(fauxAssistantMessage('a1'), fauxAssistantMessage('a2'));
    await h.service.sendMessage('q1');
    await h.service.sendMessage('q2');
    h.respond(failWith('prompt is too long: 200001 tokens > 200000 maximum'), fauxAssistantMessage('a3'));
    await h.service.sendMessage('q3');

    expect(h.summaryPrompts).toHaveLength(1);
    expect(texts(h.state.messages)).toEqual(['Conversation compacted', 'a2', 'q3', 'a3']);
    expect(JSON.stringify(h.requests.at(-1)![1].content)).toContain('SUMMARY');
  });
});

describe('AIAgentService compaction', () => {
  it('compacts in the middle of a tool run without losing control of it', async () => {
    const h = createHarness({ contextWindow: 4000 });
    let executed = 0;
    h.service.setTools([createTool(async () => {
      executed += 1;
      return { content: [{ type: 'text', text: 'x'.repeat(4000) }], details: {} };
    })]);
    h.respond(...['t1', 't2', 't3', 't4', 't5', 't6'].map(callEcho), fauxAssistantMessage('FINAL'));
    await h.service.sendMessage('go');

    expect(h.summaryPrompts.length).toBeGreaterThan(0);
    expect(h.summaryPrompts[0]).toContain('tool_output: xxx');
    expect(executed).toBe(6);
    expect(texts(h.state.messages).at(0)).toBe('Conversation compacted');
    expect(texts(h.state.messages).at(-1)).toBe('FINAL');
    expect(h.state.messages.filter((m: IChatMessage) => m.role === 'compact_boundary')).toHaveLength(1);
    const compactedFrom = h.requests.findIndex((request) => JSON.stringify(request[1].content).includes('SUMMARY'));
    expect(compactedFrom).toBeGreaterThan(0);
    for (const request of h.requests.slice(compactedFrom)) {
      expect(JSON.stringify(request[1].content)).toContain('SUMMARY');
      expect(request.reduce((sum, message) => sum + estimateMessageTokens(message), 0)).toBeLessThan(4000);
    }
    for (const request of h.requests) {
      const calls = request.flatMap((m) => (m.role === 'assistant' ? m.content.filter((c) => c.type === 'toolCall').map((c) => c.id) : []));
      const results = request.flatMap((m) => (m.role === 'toolResult' ? [m.toolCallId] : []));
      expect(results).toEqual(calls);
    }
  });

  it('answers a message sent during a manual compaction afterwards', async () => {
    const h = createHarness();
    h.respond(fauxAssistantMessage('a1'), fauxAssistantMessage('a2'), fauxAssistantMessage('a3'));
    await h.service.sendMessage('q1');
    await h.service.sendMessage('q2');
    const compacted = h.service.compactConversation({ trigger: 'manual' });
    expect(h.state.status).toBe('compacting');
    await h.service.sendMessage('q3');
    await compacted;

    await vi.waitFor(() => expect(texts(h.state.messages)).toEqual(['Conversation compacted', 'q2', 'a2', 'q3', 'a3']));
  });

  it('answers a message sent during a manual compaction that fails', async () => {
    const h = createHarness();
    h.respond(fauxAssistantMessage('a1'), fauxAssistantMessage('a2'), fauxAssistantMessage('a3'));
    await h.service.sendMessage('q1');
    await h.service.sendMessage('q2');
    h.failSummaries('invalid request');
    const compacted = h.service.compactConversation({ trigger: 'manual' });
    await h.service.sendMessage('q3');
    await expect(compacted).rejects.toThrow('invalid request');

    await vi.waitFor(() => expect(texts(h.state.messages)).toEqual(['q1', 'a1', 'q2', 'a2', 'q3', 'a3']));
    expect(h.state.pendingMessageIds).toEqual([]);
  });

  it('reports less context after compacting', async () => {
    const h = createHarness();
    h.respond(fauxAssistantMessage('a'.repeat(8000)), fauxAssistantMessage('b'));
    await h.service.sendMessage('q1');
    await h.service.sendMessage('q2');
    const before = h.state.contextTokens;
    await h.service.compactConversation({ trigger: 'manual' });

    expect(h.state.contextTokens).toBeLessThan(before / 2);
    expect(h.state.messages[0].compactMetadata).toMatchObject({ summary: 'SUMMARY', messagesSummarized: 2 });
  });
});

describe('AIAgentService sessions', () => {
  it('restores exactly the context the model had', async () => {
    const h = createHarness();
    h.service.setTools([okTool()]);
    h.respond(
      fauxAssistantMessage([{ ...fauxThinking('plan'), thinkingSignature: 'sig' }, fauxText('calling'), fauxToolCall('echo', {}, { id: 't1' })], { stopReason: 'toolUse' }),
      fauxAssistantMessage('done')
    );
    await h.service.sendMessage('my name is Bob');
    h.respond(fauxAssistantMessage('Bob'));
    await h.service.sendMessage('who am I?');
    const live = h.requests.at(-1)!;

    const restarted = createHarness({ repository: h.repository });
    restarted.service.setTools([okTool()]);
    const sessionId = h.service.getCurrentSessionId()!;
    const rows = h.repository.rows.get(sessionId)!;
    h.repository.rows.set(sessionId, rows.slice(0, -1));
    await restarted.service.restoreLastSession();
    expect(texts(restarted.state.messages)).toEqual(['my name is Bob', 'thinking|calling|tool', 'done', 'who am I?']);
    restarted.respond(fauxAssistantMessage('Bob'));
    await (restarted.service as any)._converse();

    expect(restarted.requests[0]).toEqual(live);
    expect(JSON.stringify(live)).toContain('"thinkingSignature":"sig"');
  });

  it('retries and edits with the earlier conversation still in context', async () => {
    const h = createHarness();
    h.respond(fauxAssistantMessage('a1'), fauxAssistantMessage('a2'), fauxAssistantMessage('a2 again'), fauxAssistantMessage('a2 edited'));
    await h.service.sendMessage('q1');
    await h.service.sendMessage('q2');

    await h.service.retryMessage(h.state.messages[3].id);
    expect(texts(h.state.messages)).toEqual(['q1', 'a1', 'q2', 'a2 again']);
    expect(roles(h.requests[2])).toEqual(['system', 'user', 'assistant', 'user']);

    await h.service.editUserMessage(h.state.messages[2].id, 'q2 edited');
    expect(texts(h.state.messages)).toEqual(['q1', 'a1', 'q2 edited', 'a2 edited']);
    expect(roles(h.requests[3])).toEqual(['system', 'user', 'assistant', 'user']);
  });

  it('sends the question again when retrying a reply from before the context was stored', async () => {
    const repository = new FakeChatRepository();
    const row = (id: string, role: string, text: string, sortOrder: number) => ({ id, role, parts: [{ type: 'text', text }], agentMessages: [], sortOrder, createdAt: new Date(0).toISOString() });
    repository.rows.set('old', [row('u', 'user', 'old question', 0), row('a', 'assistant', 'old answer', 1)]);
    const h = createHarness({ repository });
    await h.service.loadSession('old');
    h.respond(fauxAssistantMessage('new answer'));

    await h.service.retryMessage('a');

    expect(roles(h.requests[0])).toEqual(['system', 'user']);
    expect(texts(h.state.messages)).toEqual(['old question', 'new answer']);
  });

  it('saves an interrupted reply to its own session when switching away', async () => {
    const h = createHarness();
    let finish!: () => void;
    h.service.setTools([createTool(() => new Promise((resolve) => {
      finish = () => resolve({ content: [], details: {} });
    }))]);
    h.respond(callEcho('t1'));
    void h.service.sendMessage('go');
    await vi.waitFor(() => expect(finish).toBeDefined());
    const first = h.service.getCurrentSessionId()!;

    const second = await h.service.createNewSession();
    await nextTick();

    expect(second).not.toBe(first);
    expect(h.state.messages).toEqual([]);
    expect(h.repository.rows.get(first)).toHaveLength(2);
    expect(h.repository.rows.get(second)).toEqual([]);
  });

  it('drops local state when the open session is deleted during a run', async () => {
    const h = createHarness();
    h.service.setTools([createTool(async () => {
      h.repository.changed$.next({ type: 'delete', sessionId: h.service.getCurrentSessionId()! });
      return { content: [], details: {} };
    })]);
    h.respond(callEcho('t1'), fauxAssistantMessage('must not run'));
    await h.service.sendMessage('go');

    expect(h.service.getCurrentSessionId()).toBeNull();
    expect(h.state).toMatchObject({ messages: [], status: 'idle', currentMessage: null });
    expect(h.requests).toHaveLength(1);
  });
});
