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

import type { AgentContext, AgentEvent, AgentLoopConfig, AgentTool } from '@earendil-works/pi-agent-core';
import type { Api, AssistantMessage, Message, Model, RetryPolicy, ToolResultMessage, UserMessage } from '@earendil-works/pi-ai';
import type { AgentStatus, IAgentToolPermissionRequest, IAIAgentService, IAIAgentState, IChatMessage, ICompactConfig, ICompactOptions, IImageAttachment, IImagePart, IMessagePart, ISendMessageOptions, ITextPart, ThinkingLevel } from '@termlnk/agent';
import type { Observable } from 'rxjs';
import { runAgentLoopContinue } from '@earendil-works/pi-agent-core';
import { clampThinkingLevel, cleanupSessionResources, contentText, createInitialSystemMessage, isContextOverflow, isRetryableAssistantError, retryDelayMs, toToolDeclaration } from '@earendil-works/pi-ai';
import { estimateContextTokens } from '@earendil-works/pi-ai/utils/estimate';
import { DEFAULT_AGENT_SETTINGS, DEFAULT_THINKING_LEVEL, IAgentSettingsService, IAgentToolPermissionService, ILLMProviderService } from '@termlnk/agent';
import { Disposable, generateRandomId, ILogService, Inject, Optional } from '@termlnk/core';
import { ChatRepository } from '@termlnk/database';
import { IExtensionHookService } from '@termlnk/extension';
import { BehaviorSubject, distinctUntilChanged, map, Subject } from 'rxjs';
import { CLIENT_IDENTITY } from '../../common/client-identity';
import { PendingMessageQueue } from '../../common/pending-message-queue';
import { createBoundaryEntry, getCompactThreshold, planCompaction, summarize } from '../compact/compaction';
import { buildFallbackModel } from '../llm-provider/utils';
import { invokeWithUserIntent } from '../permission/permission-guarded-tool';
import { ChatTranscript, toAssistantEntry, toUserEntry } from './chat-transcript';
import { getTextFromParts, projectAssistantParts } from './message-parts';

const RETRY_POLICY: RetryPolicy = { enabled: true, maxRetries: 3, baseDelayMs: 2000 };
const TITLE_MAX_LENGTH = 50;
const ABORTED_TOOL_TEXT = 'Operation aborted';

interface IModelRef {
  readonly providerId: string;
  readonly modelId: string;
}

/** The assistant response being produced, up to and including its tool results. */
interface ILiveTurn {
  readonly id: string;
  readonly createdAt: number;
  message: AssistantMessage;
  streaming: boolean;
  readonly toolResults: Map<string, ToolResultMessage>;
}

/** Work that owns the transcript. Events of a run that is no longer the active one are ignored. */
interface IRun {
  readonly controller: AbortController;
  turn: ILiveTurn | null;
  failure: AssistantMessage | null;
  retries: number;
  overflowRecovered: boolean;
  autoCompactFailed: boolean;
}

function toTextParts(content: string): ITextPart[] {
  return content ? [{ type: 'text', text: content }] : [];
}

function toImageParts(images: readonly IImageAttachment[] = []): IImagePart[] {
  return images.map(({ data, mimeType }) => ({ type: 'image', data, mimeType }));
}

function getImageAttachments(parts: IMessagePart[]): IImageAttachment[] {
  return parts
    .filter((p): p is IImagePart => p.type === 'image')
    .map(({ data, mimeType }) => ({ data, mimeType }));
}

function toAgentUserMessage(content: string, images: readonly IImageAttachment[] | undefined, timestamp: number): UserMessage {
  return { role: 'user', content: [...toTextParts(content), ...toImageParts(images)], timestamp };
}

/** The results of a turn that was cut short: calls without an outcome count as aborted. */
function settleToolResults(turn: ILiveTurn): ToolResultMessage[] {
  return turn.message.content
    .filter((block) => block.type === 'toolCall')
    .map((call) => turn.toolResults.get(call.id) ?? {
      role: 'toolResult',
      toolCallId: call.id,
      toolName: call.name,
      content: [{ type: 'text', text: ABORTED_TOOL_TEXT }],
      isError: true,
      timestamp: Date.now(),
    });
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const settle = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', settle);
      resolve();
    };
    const timer = setTimeout(settle, ms);
    signal.addEventListener('abort', settle, { once: true });
  });
}

/**
 * Runs the chat conversation on pi's agent loop. The transcript is the only copy of the conversation: every loop
 * starts from its context, and everything the loop produces is committed back to it turn by turn.
 */
export class AIAgentService extends Disposable implements IAIAgentService {
  private readonly _transcript: ChatTranscript;
  private readonly _pending = new PendingMessageQueue();
  private _activeRun: IRun | null = null;

  private _modelRef: IModelRef | null = null;
  private _systemPrompt = '';
  private _thinkingLevel: ThinkingLevel = DEFAULT_THINKING_LEVEL;
  private _tools: AgentTool<any>[] = [];
  private _compactConfig: ICompactConfig = DEFAULT_AGENT_SETTINGS.compact;
  private _permissionRequests: ReadonlyMap<string, IAgentToolPermissionRequest> = new Map();

  private readonly _currentSessionId$ = new BehaviorSubject<string | null>(null);
  readonly currentSessionId$: Observable<string | null> = this._currentSessionId$.asObservable();

  private readonly _messageCompleted$ = new Subject<IChatMessage>();
  readonly messageCompleted$: Observable<IChatMessage> = this._messageCompleted$.asObservable();

  private readonly _state$ = new BehaviorSubject<IAIAgentState>({
    messages: [],
    status: 'idle',
    isStreaming: false,
    currentMessage: null,
    pendingMessageIds: [],
    thinkingLevel: DEFAULT_THINKING_LEVEL,
    contextTokens: 0,
  });

  readonly state$: Observable<IAIAgentState> = this._state$.asObservable();
  readonly messages$: Observable<IChatMessage[]> = this._select((s) => s.messages);
  readonly status$: Observable<AgentStatus> = this._select((s) => s.status);
  readonly isStreaming$: Observable<boolean> = this._select((s) => s.isStreaming);
  readonly currentMessage$: Observable<IChatMessage | null> = this._select((s) => s.currentMessage);
  readonly pendingMessageIds$: Observable<string[]> = this._select((s) => s.pendingMessageIds);
  readonly isCompacting$: Observable<boolean> = this._select((s) => s.status === 'compacting');

  constructor(
    @ILLMProviderService private readonly _llmProviderService: ILLMProviderService,
    @Inject(ChatRepository) private readonly _chatRepository: ChatRepository,
    @IAgentToolPermissionService private readonly _permissionService: IAgentToolPermissionService,
    @IAgentSettingsService private readonly _agentSettingsService: IAgentSettingsService,
    @ILogService private readonly _logService: ILogService,
    @Optional(IExtensionHookService) private readonly _extensionHookService: IExtensionHookService | null = null
  ) {
    super();

    this._transcript = new ChatTranscript(this._chatRepository, this._logService, (sessionId) => this._handleSessionMissing(sessionId));
    this._initListeners();
  }

  override dispose(): void {
    this._activeRun?.controller.abort();
    this._activeRun = null;
    this._releaseSession();
    this._state$.complete();
    this._currentSessionId$.complete();
    this._messageCompleted$.complete();
    super.dispose();
  }

  getCurrentSessionId(): string | null {
    return this._currentSessionId$.getValue();
  }

  async sendMessage(content: string, options?: ISendMessageOptions): Promise<void> {
    this.ensureNotDisposed();

    const threadId = this.getCurrentSessionId() ?? await this.createNewSession();
    const model = this._modelRef?.modelId ?? '';
    const providerId = this._modelRef?.providerId ?? '';
    if (this._extensionHookService?.hasListeners('chat.message.willSend')) {
      const output = await this._extensionHookService.intercept('chat.message.willSend', { threadId, content, model, providerId }, {});
      if (output.cancel === true) {
        return;
      }
      content = output.content ?? content;
    }

    const createdAt = Date.now();
    const message: IChatMessage = {
      id: generateRandomId(),
      role: 'user',
      parts: [...toTextParts(content), ...toImageParts(options?.images)],
      createdAt,
    };
    this._pending.enqueue({
      message,
      agentMessage: toAgentUserMessage(content, options?.images, createdAt),
      mode: options?.deliverAs === 'followUp' ? 'followUp' : 'steer',
    });
    this._publish();
    if (this._extensionHookService?.hasListeners('chat.message.didSend')) {
      this._extensionHookService.notify('chat.message.didSend', { threadId, messageId: message.id, content, model, providerId });
    }

    if (!this._activeRun) {
      this._deliverPending();
      await this._converse();
    }
  }

  async cancelPending(messageId: string): Promise<void> {
    this.ensureNotDisposed();
    if (this._pending.remove(messageId)) {
      this._publish();
    }
  }

  clearPendingQueue(): void {
    if (this._pending.takeAll().length > 0) {
      this._publish();
    }
  }

  async retryMessage(messageId: string): Promise<void> {
    this.ensureNotDisposed();
    this.abort();

    const { entries } = this._transcript;
    const index = entries.findIndex((entry) => entry.message.id === messageId);
    if (index < 0 || entries[index].message.role !== 'assistant') {
      return;
    }
    const userIndex = entries.slice(0, index).findLastIndex((entry) => entry.message.role === 'user');
    if (userIndex < 0) {
      return;
    }
    await this._resend(userIndex, getTextFromParts(entries[userIndex].message.parts));
  }

  async editUserMessage(messageId: string, content: string): Promise<void> {
    this.ensureNotDisposed();
    this.abort();

    const { entries } = this._transcript;
    const index = entries.findIndex((entry) => entry.message.id === messageId);
    if (index < 0 || entries[index].message.role !== 'user') {
      return;
    }
    await this._resend(index, content);
  }

  stopStreaming(): void {
    this.abort();
  }

  /** Detaches the active run at once, even when one of its tools ignores the abort signal. */
  abort(): void {
    const run = this._activeRun;
    if (!run) {
      return;
    }
    this._activeRun = null;
    run.controller.abort();
    this._commitInterruptedTurn(run);
    this._deliverPending();
    this._publish({ status: 'idle' });
  }

  clearMessages(): void {
    this.createNewSession().catch((error) => {
      this._logService.error('[AIAgentService] Failed to create a session:', error);
    });
  }

  reset(): void {
    this.clearMessages();
  }

  async loadSession(sessionId: string): Promise<void> {
    this.ensureNotDisposed();

    const session = await this._chatRepository.getSession(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }
    this.abort();
    await this._transcript.flush();
    const rows = await this._chatRepository.getMessages(sessionId);

    this.abort();
    this._releaseSession();
    this._transcript.open(sessionId, rows);
    this._publish({ status: 'idle' });
    this._currentSessionId$.next(sessionId);

    await this._chatRepository.updateSession(sessionId, { accessedAt: new Date().toISOString() });
  }

  async createNewSession(): Promise<string> {
    this.ensureNotDisposed();

    const sessionId = generateRandomId();
    this.abort();
    await this._chatRepository.createSession({
      id: sessionId,
      title: 'New Chat',
      accessedAt: new Date().toISOString(),
    });

    this.abort();
    this._releaseSession();
    this._transcript.open(sessionId);
    this._publish({ status: 'idle' });
    this._currentSessionId$.next(sessionId);
    return sessionId;
  }

  async restoreLastSession(): Promise<boolean> {
    this.ensureNotDisposed();

    if (this.getCurrentSessionId()) {
      return true;
    }
    const [last] = await this._chatRepository.listSessions();
    if (!last) {
      return false;
    }
    await this.loadSession(last.id);
    return true;
  }

  setModel(provider: string, modelId: string): void {
    this.ensureNotDisposed();
    this._modelRef = { providerId: provider, modelId };
    this._publish();
  }

  setSystemPrompt(prompt: string): void {
    this._systemPrompt = prompt;
  }

  setThinkingLevel(level: ThinkingLevel): void {
    this._thinkingLevel = level;
    this._publish();
  }

  setTools(tools: AgentTool<any>[]): void {
    this._tools = tools;
  }

  addTools(tools: AgentTool<any>[]): void {
    this._tools = [...this._tools, ...tools];
  }

  removeTools(toolNames: string[]): void {
    const names = new Set(toolNames);
    this._tools = this._tools.filter((tool) => !names.has(tool.name));
  }

  async invokeTool(toolName: string, args: Record<string, unknown>): Promise<unknown> {
    this.ensureNotDisposed();

    const tool = this._tools.find((t) => t.name === toolName);
    if (!tool) {
      throw new Error(`[AIAgentService] Tool not found: ${toolName}`);
    }
    return invokeWithUserIntent(tool, generateRandomId(), args);
  }

  async compactConversation(options: ICompactOptions): Promise<void> {
    this.ensureNotDisposed();

    const model = this._resolveModel();
    if (!model) {
      throw new Error('[AIAgentService] No model configured; cannot compact.');
    }
    this.abort();

    const run = this._beginRun('compacting');
    try {
      await this._compact(run, model, options);
    } catch (error) {
      if (this._isActive(run)) {
        this._logService.error('[AIAgentService] Compaction failed:', error);
        throw error;
      }
      return;
    } finally {
      if (this._endRun(run)) {
        void this._converse();
      }
    }
  }

  private _initListeners(): void {
    this.disposeWithMe(this._agentSettingsService.watch('compact').subscribe({
      next: (config) => {
        this._compactConfig = config;
      },
      error: (error) => this._logService.error('[AIAgentService] Failed to watch compact config:', error),
    }));

    this.disposeWithMe(this._chatRepository.changed$.subscribe((event) => {
      if (event.type === 'delete') {
        this._handleSessionMissing(event.sessionId);
      }
    }));

    this.disposeWithMe(this._permissionService.pendingRequests$.subscribe((requests) => {
      this._permissionRequests = new Map(requests.map((request) => [request.toolCallId, request]));
      if (this._activeRun?.turn) {
        this._publish();
      }
    }));
  }

  /** Replaces the user message at `index`, and everything after it, with a new one. */
  private async _resend(index: number, content: string): Promise<void> {
    const images = getImageAttachments(this._transcript.entries[index].message.parts);
    this._transcript.truncate(index);
    this._publish();
    await this.sendMessage(content, { images });
  }

  /** Runs the loop until the conversation needs no further response. */
  private async _converse(): Promise<void> {
    const run = this._beginRun('thinking');
    try {
      do {
        await this._runLoop(run);
      } while (this._isActive(run) && await this._shouldContinue(run));
    } catch (error) {
      this._logService.error('[AIAgentService] Run failed:', error);
      if (this._isActive(run)) {
        this._commitError(run, error instanceof Error ? error.message : String(error));
      }
    } finally {
      this._endRun(run);
    }
  }

  private async _runLoop(run: IRun): Promise<void> {
    run.failure = null;
    const model = this._resolveModel();
    if (!model) {
      throw new Error('No model configured. Please select a model in the settings first.');
    }
    await runAgentLoopContinue(
      { messages: this._createContextMessages(this._tools), tools: this._tools },
      this._createLoopConfig(run, model),
      (event) => this._handleEvent(run, event),
      run.controller.signal,
      (requestModel, context, options) => this._llmProviderService.streamSimple(requestModel, context, options)
    );
  }

  /** Decides after a finished loop whether to run it again: queued messages, overflow recovery or a retry. */
  private async _shouldContinue(run: IRun): Promise<boolean> {
    const { failure } = run;
    if (!failure) {
      return this._deliverPending();
    }

    const model = this._resolveModel();
    if (isContextOverflow(failure)) {
      if (model && !run.overflowRecovered) {
        run.overflowRecovered = true;
        this._discardTurn(run);
        if (await this._tryAutoCompact(run, model)) {
          return true;
        }
      }
    } else if (run.retries < RETRY_POLICY.maxRetries && isRetryableAssistantError(failure)) {
      run.retries += 1;
      const delayMs = retryDelayMs(RETRY_POLICY, run.retries);
      this._logService.warn(`[AIAgentService] Retrying in ${delayMs}ms (${run.retries}/${RETRY_POLICY.maxRetries}): ${failure.errorMessage}`);
      this._discardTurn(run);
      await sleep(delayMs, run.controller.signal);
      return this._isActive(run);
    }

    if (this._isActive(run)) {
      this._commitFailure(run, failure);
    }
    return false;
  }

  private _createLoopConfig(run: IRun, model: Model<Api>): AgentLoopConfig {
    const takePending = async (mode: 'steer' | 'followUp'): Promise<Message[]> => {
      const item = this._isActive(run) ? this._pending.take(mode) : undefined;
      if (!item) {
        return [];
      }
      this._transcript.append(toUserEntry(item.message, item.agentMessage));
      this._publish();
      return [item.agentMessage];
    };

    return {
      model,
      reasoning: this._thinkingLevel === 'off' ? undefined : this._thinkingLevel,
      sessionId: this.getCurrentSessionId() ?? undefined,
      identity: CLIENT_IDENTITY,
      convertToLlm: (messages) => messages,
      getSteeringMessages: () => takePending('steer'),
      getFollowUpMessages: () => takePending('followUp'),
      finishTurn: () => (this._isActive(run) ? undefined : { action: 'end' }),
      prepareRequest: async ({ context }) => {
        if (!this._isActive(run)) {
          return undefined;
        }
        const requestModel = this._resolveModel() ?? model;
        const compacted = await this._compactAtThreshold(run, requestModel, context);
        return { context: compacted, model: requestModel, thinkingLevel: this._thinkingLevel };
      },
    };
  }

  private _handleEvent(run: IRun, event: AgentEvent): void {
    if (!this._isActive(run)) {
      return;
    }
    switch (event.type) {
      case 'message_start': {
        if (event.message.role === 'assistant') {
          run.turn = { id: generateRandomId(), createdAt: Date.now(), message: event.message, streaming: true, toolResults: new Map() };
          this._publish({ status: 'thinking' });
        }
        break;
      }
      case 'message_update': {
        if (run.turn && event.message.role === 'assistant') {
          run.turn.message = event.message;
          this._publish({ status: this._getStreamStatus(event.assistantMessageEvent.type) });
        }
        break;
      }
      case 'message_end': {
        if (run.turn && event.message.role === 'assistant') {
          run.turn.message = event.message;
          run.turn.streaming = false;
        }
        break;
      }
      case 'tool_execution_start': {
        this._publish({ status: 'tool_calling' });
        break;
      }
      case 'tool_execution_end': {
        run.turn?.toolResults.set(event.toolCallId, {
          role: 'toolResult',
          toolCallId: event.toolCallId,
          toolName: event.toolName,
          content: event.result.content ?? [],
          isError: event.isError,
          timestamp: Date.now(),
        });
        this._publish();
        break;
      }
      case 'turn_end': {
        if (event.message.role === 'assistant') {
          this._finishTurn(run, event.message, event.toolResults);
        }
        break;
      }
    }
  }

  private _getStreamStatus(type: string): AgentStatus {
    if (type.startsWith('toolcall')) {
      return 'tool_calling';
    }
    return type.startsWith('text') ? 'streaming' : 'thinking';
  }

  private _finishTurn(run: IRun, message: AssistantMessage, toolResults: readonly ToolResultMessage[]): void {
    if (message.stopReason === 'error' || message.stopReason === 'aborted') {
      run.failure = message;
      return;
    }
    run.retries = 0;
    run.overflowRecovered = false;
    this._commitTurn(run, message, toolResults);
    this._publish({ status: 'thinking' });
    this._generateTitleIfFirstReply();
  }

  /** Moves the live turn into the transcript. */
  private _commitTurn(run: IRun, message: AssistantMessage, toolResults: readonly ToolResultMessage[]): void {
    const { turn } = run;
    run.turn = null;
    const chatMessage: IChatMessage = {
      id: turn?.id ?? generateRandomId(),
      role: 'assistant',
      parts: projectAssistantParts(message, { streaming: false, toolResults: new Map(toolResults.map((r) => [r.toolCallId, r])) }),
      createdAt: turn?.createdAt ?? Date.now(),
      usage: {
        promptTokens: message.usage.input,
        completionTokens: message.usage.output,
        totalTokens: message.usage.totalTokens,
      },
      isStreaming: false,
    };
    this._transcript.append(toAssistantEntry(chatMessage, message, toolResults));
    this._messageCompleted$.next(chatMessage);
  }

  private _commitFailure(run: IRun, failure: AssistantMessage): void {
    this._commitTurn(run, { ...failure, stopReason: 'error' }, run.turn ? settleToolResults(run.turn) : []);
    this._publish({ status: 'error' });
  }

  /** For errors outside a model response: shown in the chat, but nothing the model said. */
  private _commitError(run: IRun, errorMessage: string): void {
    run.turn = null;
    const message: IChatMessage = {
      id: generateRandomId(),
      role: 'assistant',
      parts: [{ type: 'error', message: errorMessage }],
      createdAt: Date.now(),
      isStreaming: false,
    };
    this._transcript.append({ message, agentMessages: [] });
    this._messageCompleted$.next(message);
    this._publish({ status: 'error' });
  }

  private _commitInterruptedTurn(run: IRun): void {
    const { turn } = run;
    if (!turn || turn.message.content.length === 0) {
      run.turn = null;
      return;
    }
    const stopReason = turn.streaming ? 'aborted' : turn.message.stopReason;
    this._commitTurn(run, { ...turn.message, stopReason }, settleToolResults(turn));
  }

  private _discardTurn(run: IRun): void {
    run.turn = null;
    this._publish({ status: 'thinking' });
  }

  private _deliverPending(): boolean {
    const items = this._pending.takeAll();
    if (items.length === 0) {
      return false;
    }
    items.forEach((item) => this._transcript.append(toUserEntry(item.message, item.agentMessage)));
    this._publish();
    return true;
  }

  private async _compactAtThreshold(run: IRun, model: Model<Api>, context: AgentContext): Promise<AgentContext | undefined> {
    if (!this._compactConfig.enabled || run.autoCompactFailed || model.contextWindow <= 0) {
      return undefined;
    }
    const { tokens } = estimateContextTokens(context.messages);
    if (tokens < getCompactThreshold(model.contextWindow, this._compactConfig) || !await this._tryAutoCompact(run, model)) {
      return undefined;
    }
    return { ...context, messages: this._createContextMessages(context.tools ?? []) };
  }

  private async _tryAutoCompact(run: IRun, model: Model<Api>): Promise<boolean> {
    try {
      return await this._compact(run, model, { trigger: 'auto' });
    } catch (error) {
      run.autoCompactFailed = true;
      if (this._isActive(run)) {
        this._logService.error('[AIAgentService] Auto compact failed:', error);
      }
      return false;
    } finally {
      if (this._isActive(run)) {
        this._publish({ status: 'thinking' });
      }
    }
  }

  private async _compact(run: IRun, model: Model<Api>, options: ICompactOptions): Promise<boolean> {
    const plan = planCompaction(this._transcript.entries, model.contextWindow, this._compactConfig);
    if (!plan) {
      return false;
    }
    this._publish({ status: 'compacting' });
    const preTokens = this._transcript.contextTokens;
    const summary = await summarize(this._llmProviderService, plan, {
      model,
      instructions: options.instructions,
      retry: RETRY_POLICY,
      signal: run.controller.signal,
    });
    if (!this._isActive(run)) {
      return false;
    }
    this._transcript.replace([createBoundaryEntry(plan, summary, preTokens, options), ...plan.kept]);
    this._publish();
    return true;
  }

  private _beginRun(status: AgentStatus): IRun {
    const run: IRun = {
      controller: new AbortController(),
      turn: null,
      failure: null,
      retries: 0,
      overflowRecovered: false,
      autoCompactFailed: false,
    };
    this._activeRun = run;
    this._publish({ status });
    return run;
  }

  /** Messages only wait while a run can take them, so the end of a run delivers the rest. Returns whether there were any. */
  private _endRun(run: IRun): boolean {
    if (!this._isActive(run)) {
      return false;
    }
    this._activeRun = null;
    const hasDelivered = this._deliverPending();
    this._publish({ status: this._state$.getValue().status === 'error' ? 'error' : 'idle' });
    return hasDelivered;
  }

  private _isActive(run: IRun): boolean {
    return this._activeRun === run;
  }

  private _createContextMessages(tools: readonly AgentTool<any>[]): Message[] {
    const system = createInitialSystemMessage(this._systemPrompt, tools.map(toToolDeclaration));
    const { context } = this._transcript;
    return system ? [system, ...context] : context;
  }

  private _resolveModel(): Model<Api> | null {
    if (!this._modelRef) {
      return null;
    }
    const { providerId, modelId } = this._modelRef;
    return this._llmProviderService.resolveModel(providerId, modelId)
      ?? buildFallbackModel(providerId, modelId, this._llmProviderService.getProviderConfig(providerId) ?? undefined);
  }

  private _generateTitleIfFirstReply(): void {
    const sessionId = this.getCurrentSessionId();
    const [user, assistant, ...rest] = this._transcript.messages;
    if (!sessionId || !assistant || rest.length > 0) {
      return;
    }
    this._generateTitle(sessionId, getTextFromParts(user.parts), getTextFromParts(assistant.parts)).catch((error) => {
      this._logService.error('[AIAgentService] Failed to name the session:', error);
    });
  }

  private async _generateTitle(sessionId: string, userText: string, assistantText: string): Promise<void> {
    const model = this._resolveModel();
    let title = '';
    if (model) {
      const content = `Generate a concise title (max 20 characters) for this conversation. Reply with ONLY the title, no quotes or extra text.\n\nUser: ${userText.slice(0, 200)}\nAssistant: ${assistantText.slice(0, 200)}`;
      const response = await this._llmProviderService.completeSimple(
        model,
        { messages: [{ role: 'user', content, timestamp: Date.now() }] },
        { maxTokens: 50 }
      );
      if (response.stopReason === 'error') {
        this._logService.warn(`[AIAgentService] Title generation failed: ${response.errorMessage}`);
      } else {
        title = contentText(response.content).trim().replace(/^["']|["']$/g, '');
      }
    }
    const fallback = userText.length > TITLE_MAX_LENGTH ? `${userText.slice(0, TITLE_MAX_LENGTH)}...` : userText;
    await this._chatRepository.renameSession(sessionId, title || fallback);
  }

  private _handleSessionMissing(sessionId: string): void {
    if (sessionId !== this.getCurrentSessionId()) {
      return;
    }
    this._releaseSession();
    this._pending.takeAll();
    this._activeRun?.controller.abort();
    this._activeRun = null;
    this._publish({ status: 'idle' });
    this._currentSessionId$.next(null);
  }

  /** Closes the transcript and frees what providers hold for its session, such as Codex WebSockets. */
  private _releaseSession(): void {
    this._transcript.close();
    const sessionId = this.getCurrentSessionId();
    if (!sessionId) {
      return;
    }
    try {
      cleanupSessionResources(sessionId);
    } catch (error) {
      this._logService.warn('[AIAgentService] Failed to clean up session resources:', error);
    }
  }

  private _select<T>(selector: (state: IAIAgentState) => T): Observable<T> {
    return this._state$.pipe(map(selector), distinctUntilChanged());
  }

  private _publish(patch: Partial<Pick<IAIAgentState, 'status'>> = {}): void {
    const previous = this._state$.getValue();
    const turn = this._activeRun?.turn ?? null;
    const model = this._resolveModel();
    const pending = this._pending.items.map((item) => item.message);
    this._state$.next({
      messages: pending.length > 0 ? [...this._transcript.messages, ...pending] : this._transcript.messages,
      status: patch.status ?? previous.status,
      isStreaming: this._activeRun !== null,
      currentMessage: turn && this._projectTurn(turn),
      pendingMessageIds: pending.map((message) => message.id),
      thinkingLevel: model ? clampThinkingLevel(model, this._thinkingLevel) : this._thinkingLevel,
      contextTokens: this._transcript.contextTokens,
    });
  }

  private _projectTurn(turn: ILiveTurn): IChatMessage {
    return {
      id: turn.id,
      role: 'assistant',
      parts: projectAssistantParts(turn.message, {
        streaming: turn.streaming,
        toolResults: turn.toolResults,
        permissionRequests: this._permissionRequests,
      }),
      createdAt: turn.createdAt,
      isStreaming: true,
    };
  }
}
