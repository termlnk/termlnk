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

import type {
  AccountInfo,
  CanUseTool,
  PermissionMode,
  PermissionResult,
  Query,
  SDKMessage,
  SDKResultMessage,
  SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import type { Base64ImageSource, ContentBlockParam } from '@anthropic-ai/sdk/resources';
import type { IACPPermissionOption, IACPPromptBlock, IACPSessionMode } from '@termlnk/acp';
import type { ILogService } from '@termlnk/core';
import type { IAgentConnectionParams, ITurnOutcome } from '../agent-connection';
import { randomUUID } from 'node:crypto';
import { getSessionMessages, query } from '@anthropic-ai/claude-agent-sdk';
import { AsyncQueue } from '../../../common/async-queue';
import { AgentConnection } from '../agent-connection';
import { resetTurn } from '../translate/message-stream';
import { createClaudeTranslatorState, toCommand, translateClaudeHistoryMessage, translateClaudeMessage } from './translate';

const CLAUDE_MODES: readonly (IACPSessionMode & { id: PermissionMode })[] = [
  { id: 'default', name: 'Default', description: 'Asks before edits and commands the settings do not allow' },
  { id: 'acceptEdits', name: 'Accept Edits', description: 'Edits files without asking; asks before other actions' },
  { id: 'plan', name: 'Plan', description: 'Explores and plans without changing anything' },
  { id: 'bypassPermissions', name: 'Bypass Permissions', description: 'Runs every tool without asking' },
];

const DENIED_MESSAGE = 'The user declined this action.';

interface IActiveTurn {
  resolve: (outcome: ITurnOutcome) => void;
  reject: (err: Error) => void;
}

/**
 * The Claude Code CLI driven through the Agent SDK's stream-json control
 * protocol. The SDK only manages the protocol: the executable is the user's
 * own `claude` (or a managed install), never the SDK's bundled copy.
 */
export class ClaudeCodeConnection extends AgentConnection {
  private _query: Query | null = null;
  private readonly _input = new AsyncQueue<SDKUserMessage>();
  private readonly _abort = new AbortController();
  private _translator = createClaudeTranslatorState();
  private _turn: IActiveTurn | null = null;
  private _cancelRequested = false;

  constructor(params: IAgentConnectionParams, logService: ILogService) {
    super(params, logService);
  }

  protected async _open(): Promise<void> {
    const { command, cwd, env, descriptor, nativeSessionId } = this._params;
    const sessionId = nativeSessionId ?? randomUUID();
    const q = query({
      prompt: this._input,
      options: {
        pathToClaudeCodeExecutable: command[0],
        spawnClaudeCodeProcess: (spawnOptions) => this._spawnAgent(
          [spawnOptions.command, ...spawnOptions.args],
          { cwd: spawnOptions.cwd ?? cwd, env: spawnOptions.env }
        ),
        cwd,
        env: { ...env, ...(descriptor.env ?? {}) },
        abortController: this._abort,
        ...(nativeSessionId ? { resume: nativeSessionId } : { sessionId }),
        includePartialMessages: true,
        // The user's own settings, CLAUDE.md files and system prompt, as in their terminal.
        settingSources: ['user', 'project', 'local'],
        systemPrompt: { type: 'preset', preset: 'claude_code' },
        canUseTool: this._canUseTool,
        // Lets the mode picker switch to bypassPermissions; it is never the starting mode.
        allowDangerouslySkipPermissions: true,
      },
    });
    this._query = q;
    void this._consume(q);

    const init = await q.initializationResult();
    // Otherwise the CLI starts fine and answers every prompt with "Not logged in".
    if (!isSignedIn(init.account)) {
      throw new Error(`Claude Code is not signed in. Run \`${command[0]} auth login\`, then retry.`);
    }
    this._patchInfo({
      nativeSessionId: sessionId,
      availableModes: CLAUDE_MODES.map(({ id, name, description }) => ({ id, name, description })),
      availableModels: init.models.map((model) => ({ id: model.value, name: model.displayName })),
      availableCommands: init.commands.map(toCommand),
    });

    if (nativeSessionId) {
      await this._replayHistory(async () => {
        const messages = await getSessionMessages(nativeSessionId, { dir: cwd });
        for (const message of messages) {
          for (const event of translateClaudeHistoryMessage(message, this._translator)) {
            this._emit(event);
          }
        }
      });
      // Live turns start clean after replay.
      this._translator = createClaudeTranslatorState();
    }
  }

  protected async _runTurn(blocks: IACPPromptBlock[]): Promise<ITurnOutcome> {
    resetTurn(this._translator);
    this._translator.blockBoundary = true;
    this._cancelRequested = false;
    const done = new Promise<ITurnOutcome>((resolve, reject) => {
      this._turn = { resolve, reject };
    });
    this._input.push({
      type: 'user',
      message: { role: 'user', content: blocks.map(toContentBlock) },
      parent_tool_use_id: null,
    });
    try {
      return await done;
    } finally {
      this._turn = null;
    }
  }

  protected async _cancelTurn(): Promise<void> {
    this._cancelRequested = true;
    await this._requireQuery().interrupt();
  }

  protected async _applyMode(modeId: string): Promise<void> {
    const mode = CLAUDE_MODES.find((m) => m.id === modeId);
    if (!mode) {
      throw new Error(`Unknown Claude Code mode: ${modeId}`);
    }
    await this._requireQuery().setPermissionMode(mode.id);
  }

  protected async _applyModel(modelId: string): Promise<void> {
    await this._requireQuery().setModel(modelId);
  }

  protected _closeTransport(): void {
    this._input.close();
    this._abort.abort();
    this._query = null;
  }

  private async _consume(q: Query): Promise<void> {
    try {
      for await (const message of q) {
        if (message.type === 'result') {
          this._turn?.resolve(this._toOutcome(message));
          continue;
        }
        this._translate(message);
      }
      this._turn?.reject(new Error('Claude Code ended the session'));
    } catch (err) {
      this._turn?.reject(err instanceof Error ? err : new Error(String(err)));
    }
  }

  /** One malformed message must not end the loop every later turn waits on. */
  private _translate(message: SDKMessage): void {
    try {
      for (const event of translateClaudeMessage(message, this._translator)) {
        this._emit(event);
      }
    } catch (err) {
      this._logService.error(`[ClaudeCodeConnection] dropped a ${message.type} message`, err);
    }
  }

  private _toOutcome(result: SDKResultMessage): ITurnOutcome {
    if (this._cancelRequested) {
      return { stopReason: 'cancelled' };
    }
    if (result.subtype === 'error_max_turns') {
      return { stopReason: 'max_turn_requests' };
    }
    if (result.subtype !== 'success') {
      return { stopReason: 'end_turn', error: result.errors.join('\n') || result.subtype };
    }
    if (result.is_error) {
      return { stopReason: 'end_turn', error: result.result };
    }
    if (result.stop_reason === 'max_tokens' || result.stop_reason === 'refusal') {
      return { stopReason: result.stop_reason };
    }
    return { stopReason: 'end_turn' };
  }

  private readonly _canUseTool: CanUseTool = async (toolName, input, options): Promise<PermissionResult> => {
    const canRemember = (options.suggestions?.length ?? 0) > 0 && !options.suppressAlwaysAllowRule;
    const choices: IACPPermissionOption[] = [
      { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
      ...(canRemember ? [{ optionId: 'allow_always', name: 'Always Allow', kind: 'allow_always' as const }] : []),
      { optionId: 'deny', name: 'Reject', kind: 'reject_once' },
    ];
    const optionId = await this._requestPermission({
      toolCallId: options.toolUseID,
      toolName: options.displayName ?? toolName,
      title: options.title,
      options: choices,
      input,
    });
    switch (optionId) {
      case 'allow':
        return { behavior: 'allow', updatedInput: input };
      case 'allow_always':
        return { behavior: 'allow', updatedInput: input, updatedPermissions: options.suggestions };
      default:
        // null: the turn ended or was cancelled while the prompt was open.
        return { behavior: 'deny', message: DENIED_MESSAGE, interrupt: optionId === null };
    }
  };

  private _requireQuery(): Query {
    if (!this._query) {
      throw new Error('Claude Code is not started');
    }
    return this._query;
  }
}

/** Third-party providers (Bedrock, Vertex, ...) authenticate outside the CLI, so only first-party credentials are checked. */
function isSignedIn(account: AccountInfo): boolean {
  if (account.apiProvider !== undefined && account.apiProvider !== 'firstParty') {
    return true;
  }
  return (account.tokenSource ?? 'none') !== 'none' || (account.apiKeySource ?? 'none') !== 'none';
}

function toContentBlock(block: IACPPromptBlock): ContentBlockParam {
  if (block.type === 'text') {
    return { type: 'text', text: block.text };
  }
  return {
    type: 'image',
    source: { type: 'base64', media_type: block.image.mimeType as Base64ImageSource['media_type'], data: block.image.data },
  };
}
