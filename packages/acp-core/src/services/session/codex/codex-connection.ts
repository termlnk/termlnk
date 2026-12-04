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

import type { IACPPermissionOption, IACPPromptBlock, IACPSessionModel } from '@termlnk/acp';
import type { ILogService } from '@termlnk/core';
import type { IAgentConnectionParams, IPermissionPrompt, ITurnOutcome } from '../agent-connection';
import type { ICodexNotifications } from './app-server-client';
import type { ThreadResumeResponse } from './protocol/v2/ThreadResumeResponse';
import type { ThreadTurnsListResponse } from './protocol/v2/ThreadTurnsListResponse';
import type { Turn } from './protocol/v2/Turn';
import type { UserInput } from './protocol/v2/UserInput';
import type { CodexNotification } from './translate';
import { ACP_CLIENT_NAME, ACP_CLIENT_VERSION } from '@termlnk/acp';
import { AgentConnection } from '../agent-connection';
import { resetTurn } from '../translate/message-stream';
import { CodexAppServerClient } from './app-server-client';
import { findCodexMode, matchCodexMode, toModeList, toSandboxPolicy } from './modes';
import { createCodexTranslatorState, translateCodexHistoryItem, translateCodexNotification } from './translate';

const HISTORY_PAGE_TURNS = 100;

const HANDLED_NOTIFICATIONS: readonly (keyof ICodexNotifications)[] = [
  'item/started',
  'item/completed',
  'item/agentMessage/delta',
  'item/reasoning/textDelta',
  'item/reasoning/summaryTextDelta',
  'item/commandExecution/outputDelta',
  'turn/plan/updated',
  'turn/completed',
  'thread/name/updated',
];

const APPROVAL_OPTIONS: IACPPermissionOption[] = [
  { optionId: 'accept', name: 'Allow', kind: 'allow_once' },
  { optionId: 'acceptForSession', name: 'Allow for this session', kind: 'allow_always' },
  { optionId: 'decline', name: 'Reject', kind: 'reject_once' },
];

interface IActiveTurn {
  id: string | null;
  /** Stop was pressed before turn/start answered; interrupt as soon as the id is known. */
  cancelRequested: boolean;
  resolve: (outcome: ITurnOutcome) => void;
  reject: (err: Error) => void;
}

/** The Codex CLI driven through `codex app-server` (JSON-RPC on stdio). */
export class CodexConnection extends AgentConnection {
  private _client: CodexAppServerClient | null = null;
  private _translator = createCodexTranslatorState();
  private _turn: IActiveTurn | null = null;
  /** Mode / model picked in Termlnk; sent with every turn since Codex applies overrides per turn. */
  private _modeId: string | null = null;
  private _model: string | null = null;

  constructor(params: IAgentConnectionParams, logService: ILogService) {
    super(params, logService);
  }

  protected async _open(): Promise<void> {
    const { command, cwd, env, descriptor, nativeSessionId } = this._params;
    const child = this._spawnAgent(command, { cwd, env: { ...env, ...(descriptor.env ?? {}) } });
    const client = new CodexAppServerClient(child.stdout, child.stdin, this._logService);
    this._client = client;
    this._registerHandlers(client);

    await client.request('initialize', {
      clientInfo: { name: ACP_CLIENT_NAME, title: 'Termlnk', version: ACP_CLIENT_VERSION },
      // thread/turns/list, which replays history, is still marked experimental.
      capabilities: { experimentalApi: true, requestAttestation: false },
    });
    client.notify('initialized');

    const auth = await client.request('account/read', { refreshToken: false });
    if (auth.requiresOpenaiAuth && !auth.account) {
      throw new Error(`Codex is not signed in. Run \`${command[0]} login\`, then retry.`);
    }

    const models = await client.request('model/list', { includeHidden: false });
    const availableModels: IACPSessionModel[] = models.data
      .filter((model) => !model.hidden)
      .map((model) => ({ id: model.model, name: model.displayName }));

    const opened = nativeSessionId
      ? await this._resumeThread(client, nativeSessionId)
      : await client.request('thread/start', { cwd });
    this._patchInfo({
      nativeSessionId: opened.thread.id,
      title: opened.thread.name ?? undefined,
      availableModes: toModeList(),
      currentModeId: matchCodexMode(opened.approvalPolicy, opened.sandbox),
      availableModels,
      currentModelId: opened.model,
    });
  }

  protected async _runTurn(blocks: IACPPromptBlock[]): Promise<ITurnOutcome> {
    const client = this._requireClient();
    resetTurn(this._translator);
    this._translator.lastTextItemId = null;

    const mode = this._modeId ? findCodexMode(this._modeId) : undefined;
    const done = new Promise<ITurnOutcome>((resolve, reject) => {
      this._turn = { id: null, cancelRequested: false, resolve, reject };
    });
    try {
      const { turn } = await client.request('turn/start', {
        threadId: this._requireThreadId(),
        input: blocks.map(toUserInput),
        ...(this._model ? { model: this._model } : {}),
        ...(mode ? { approvalPolicy: mode.approvalPolicy, sandboxPolicy: toSandboxPolicy(mode) } : {}),
      });
      if (this._turn) {
        this._turn.id = turn.id;
        if (this._turn.cancelRequested) {
          void this._interrupt(turn.id);
        }
      }
      return await done;
    } finally {
      this._turn = null;
    }
  }

  protected async _cancelTurn(): Promise<void> {
    const turn = this._turn;
    if (!turn) {
      return;
    }
    if (turn.id) {
      await this._interrupt(turn.id);
    } else {
      turn.cancelRequested = true;
    }
  }

  protected async _applyMode(modeId: string): Promise<void> {
    if (!findCodexMode(modeId)) {
      throw new Error(`Unknown Codex mode: ${modeId}`);
    }
    this._modeId = modeId;
  }

  protected async _applyModel(modelId: string): Promise<void> {
    this._model = modelId;
  }

  protected _closeTransport(): void {
    this._client?.dispose();
    this._client = null;
  }

  private _registerHandlers(client: CodexAppServerClient): void {
    for (const method of HANDLED_NOTIFICATIONS) {
      client.onNotification(method, (params) => {
        this._onNotification({ method, params } as CodexNotification);
      });
    }
    client.onRequest('item/commandExecution/requestApproval', async (params) => ({
      decision: await this._askApproval({
        toolCallId: params.itemId,
        toolName: 'Shell',
        title: params.command ?? params.reason ?? undefined,
        options: APPROVAL_OPTIONS,
        input: { command: params.command, cwd: params.cwd, reason: params.reason },
      }),
    }));
    client.onRequest('item/fileChange/requestApproval', async (params) => ({
      decision: await this._askApproval({
        toolCallId: params.itemId,
        toolName: 'Edit',
        title: params.reason ?? undefined,
        options: APPROVAL_OPTIONS,
        input: { reason: params.reason, grantRoot: params.grantRoot },
      }),
    }));
    client.onRequest('item/permissions/requestApproval', async (params) => {
      const decision = await this._askApproval({
        toolCallId: params.itemId,
        toolName: 'Permissions',
        title: params.reason ?? undefined,
        options: APPROVAL_OPTIONS,
        input: { cwd: params.cwd, permissions: params.permissions, reason: params.reason },
      });
      if (decision === 'accept' || decision === 'acceptForSession') {
        const { network, fileSystem } = params.permissions;
        return {
          permissions: { ...(network ? { network } : {}), ...(fileSystem ? { fileSystem } : {}) },
          scope: decision === 'accept' ? 'turn' : 'session',
        };
      }
      return { permissions: {}, scope: 'turn' };
    });
    // Termlnk has no surface for agent questions or MCP forms; answering keeps the turn moving.
    client.onRequest('item/tool/requestUserInput', async () => ({ answers: {} }));
    client.onRequest('mcpServer/elicitation/request', async () => ({ action: 'decline', content: null, _meta: null }));
    client.onClose((reason) => {
      this._turn?.reject(reason);
    });
  }

  private async _askApproval(prompt: IPermissionPrompt): Promise<'accept' | 'acceptForSession' | 'decline' | 'cancel'> {
    const optionId = await this._requestPermission(prompt);
    return optionId === 'accept' || optionId === 'acceptForSession' || optionId === 'decline' ? optionId : 'cancel';
  }

  private async _interrupt(turnId: string): Promise<void> {
    try {
      await this._requireClient().request('turn/interrupt', { threadId: this._requireThreadId(), turnId });
    } catch (err) {
      this._logService.warn('[CodexConnection] turn/interrupt failed', err);
    }
  }

  private _onNotification(notification: CodexNotification): void {
    // Sub-agents run in threads of their own on the same server.
    if (notification.params.threadId !== this.info.nativeSessionId) {
      return;
    }
    if (notification.method === 'turn/completed') {
      this._turn?.resolve(toOutcome(notification.params.turn));
      return;
    }
    for (const event of translateCodexNotification(notification, this._translator)) {
      this._emit(event);
    }
  }

  private async _resumeThread(client: CodexAppServerClient, threadId: string): Promise<ThreadResumeResponse> {
    const resumed = await client.request('thread/resume', { threadId, cwd: this._params.cwd, excludeTurns: true });
    await this._replayHistory(() => this._replayTurns(client, threadId));
    // Live turns start clean after replay.
    this._translator = createCodexTranslatorState();
    return resumed;
  }

  private async _replayTurns(client: CodexAppServerClient, threadId: string): Promise<void> {
    let cursor: string | null = null;
    do {
      const page: ThreadTurnsListResponse = await client.request('thread/turns/list', {
        threadId,
        cursor,
        limit: HISTORY_PAGE_TURNS,
        sortDirection: 'asc',
        itemsView: 'full',
      });
      for (const turn of page.data) {
        for (const item of turn.items) {
          for (const event of translateCodexHistoryItem(item, this._translator)) {
            this._emit(event);
          }
        }
      }
      cursor = page.nextCursor;
    } while (cursor);
  }

  private _requireClient(): CodexAppServerClient {
    if (!this._client) {
      throw new Error('Codex app-server is not started');
    }
    return this._client;
  }

  private _requireThreadId(): string {
    const id = this.info.nativeSessionId;
    if (!id) {
      throw new Error('Codex thread id is missing');
    }
    return id;
  }
}

function toUserInput(block: IACPPromptBlock): UserInput {
  if (block.type === 'text') {
    return { type: 'text', text: block.text, text_elements: [] };
  }
  return { type: 'image', url: `data:${block.image.mimeType};base64,${block.image.data}` };
}

function toOutcome(turn: Turn): ITurnOutcome {
  switch (turn.status) {
    case 'interrupted':
      return { stopReason: 'cancelled' };
    case 'failed':
      return { stopReason: 'end_turn', error: turn.error?.message ?? 'Codex turn failed' };
    default:
      return { stopReason: 'end_turn' };
  }
}
