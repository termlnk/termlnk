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
  ClientApp,
  ClientContext,
  ContentBlock,
  RequestPermissionRequest,
  RequestPermissionResponse,
  SessionNotification,
} from '@agentclientprotocol/sdk';
import type { IACPPromptBlock } from '@termlnk/acp';
import type { ILogService } from '@termlnk/core';
import type { IAgentConnectionParams, ITurnOutcome } from './agent-connection';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Readable, Writable } from 'node:stream';
import {
  client,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
} from '@agentclientprotocol/sdk';
import { ACP_CLIENT_NAME, ACP_CLIENT_VERSION } from '@termlnk/acp';
import { ACPTerminalRegistry } from './acp-terminal-registry';
import { AgentConnection } from './agent-connection';
import { findModelConfigId, translateModelSelection } from './translate/config-options';
import { createMessageStreamState, resetTurn } from './translate/message-stream';
import { translatePermissionRequest } from './translate/permission';
import { translateSessionUpdate } from './translate/session-update';

/** An agent that speaks the Agent Client Protocol on stdio. */
export class ACPConnection extends AgentConnection {
  private _connection: ClientContext | null = null;
  private _terminals: ACPTerminalRegistry | null = null;
  private _translator = createMessageStreamState();
  /** Config option id that drives model selection for this agent. */
  private _modelConfigId: string | null = null;

  constructor(params: IAgentConnectionParams, logService: ILogService) {
    super(params, logService);
  }

  protected async _open(): Promise<void> {
    const { descriptor, command, cwd, env } = this._params;
    const childEnv = { ...env, ...(descriptor.env ?? {}) };
    const child = this._spawnAgent(command, { cwd, env: childEnv });
    this._terminals = new ACPTerminalRegistry(childEnv);

    const input = Writable.toWeb(child.stdin) as WritableStream<Uint8Array>;
    const output = Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>;
    const connection = this._createClientApp().connect(ndJsonStream(input, output)).agent;
    this._connection = connection;

    try {
      const init = await connection.request(methods.agent.initialize, {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: {
          fs: { readTextFile: true, writeTextFile: true },
          terminal: true,
        },
        clientInfo: {
          name: ACP_CLIENT_NAME,
          version: ACP_CLIENT_VERSION,
        },
      });
      const resumeId = this._params.nativeSessionId;
      const caps = init.agentCapabilities;
      if (resumeId && caps?.loadSession) {
        await this._loadSession(connection, resumeId);
      } else if (resumeId && caps?.sessionCapabilities?.resume) {
        await connection.request(methods.agent.session.resume, { sessionId: resumeId, cwd, mcpServers: [] });
        this._patchInfo({ nativeSessionId: resumeId });
      } else {
        const created = await connection.request(methods.agent.session.new, {
          cwd,
          // Some agents (e.g. Devin CLI) reject missing mcpServers even when empty.
          mcpServers: [],
        });
        this._modelConfigId = findModelConfigId(created.configOptions) ?? null;
        this._patchInfo({
          nativeSessionId: created.sessionId,
          availableModes: created.modes?.availableModes?.map((m) => ({
            id: m.id,
            name: m.name,
            description: m.description ?? undefined,
          })),
          currentModeId: created.modes?.currentModeId ?? undefined,
          ...translateModelSelection(created.configOptions),
        });
      }
    } catch (err) {
      // SDK 2.x rejects pending requests with 'ACP connection closed' as soon as stdout ends, before the exit handler runs.
      if (err instanceof Error && err.message === 'ACP connection closed') {
        throw new Error(this._describeFailure('Agent process exited before completing the handshake'));
      }
      throw err;
    }
  }

  protected async _runTurn(blocks: IACPPromptBlock[]): Promise<ITurnOutcome> {
    const connection = this._requireConnection();
    resetTurn(this._translator);
    const result = await connection.request(methods.agent.session.prompt, {
      sessionId: this._requireNativeSessionId(),
      prompt: blocksToContent(blocks),
    });
    return { stopReason: result.stopReason };
  }

  protected async _cancelTurn(): Promise<void> {
    await this._requireConnection().notify(methods.agent.session.cancel, { sessionId: this._requireNativeSessionId() });
  }

  protected async _applyMode(modeId: string): Promise<void> {
    await this._requireConnection().request(methods.agent.session.setMode, {
      sessionId: this._requireNativeSessionId(),
      modeId,
    });
  }

  protected async _applyModel(modelId: string): Promise<void> {
    // Models are exposed as session config options by most agents.
    await this._requireConnection().request(methods.agent.session.setConfigOption, {
      sessionId: this._requireNativeSessionId(),
      configId: this._modelConfigId ?? 'model',
      value: modelId,
    });
  }

  protected _closeTransport(): void {
    this._terminals?.dispose();
    this._terminals = null;
    this._connection = null;
  }

  private async _loadSession(connection: ClientContext, nativeSessionId: string): Promise<void> {
    await this._replayHistory(async () => {
      const loaded = await connection.request(methods.agent.session.load, {
        sessionId: nativeSessionId,
        cwd: this._params.cwd,
        mcpServers: [],
      });
      this._modelConfigId = findModelConfigId(loaded.configOptions) ?? null;
      this._patchInfo({
        nativeSessionId,
        availableModes: loaded.modes?.availableModes?.map((m) => ({
          id: m.id,
          name: m.name,
          description: m.description ?? undefined,
        })),
        currentModeId: loaded.modes?.currentModeId ?? undefined,
        ...translateModelSelection(loaded.configOptions),
      });
    });
    // Live turns start clean after replay.
    this._translator = createMessageStreamState();
  }

  private _createClientApp(): ClientApp {
    return client()
      .onNotification(methods.client.session.update, ({ params }) => {
        this._onSessionUpdate(params);
      })
      .onRequest(methods.client.session.requestPermission, ({ params }) => this._onRequestPermission(params))
      .onRequest(methods.client.fs.readTextFile, async ({ params }) => {
        const content = await readFile(params.path, 'utf8');
        if (params.line != null || params.limit != null) {
          const lines = content.split('\n');
          const start = Math.max(0, (params.line ?? 1) - 1);
          const end = params.limit != null ? start + params.limit : undefined;
          return { content: lines.slice(start, end).join('\n') };
        }
        return { content };
      })
      .onRequest(methods.client.fs.writeTextFile, async ({ params }) => {
        await mkdir(dirname(params.path), { recursive: true });
        await writeFile(params.path, params.content, 'utf8');
        return {};
      })
      .onRequest(methods.client.terminal.create, ({ params }) => this._requireTerminals().createTerminal(params))
      .onRequest(methods.client.terminal.output, ({ params }) => this._requireTerminals().terminalOutput(params))
      .onRequest(methods.client.terminal.waitForExit, ({ params }) => this._requireTerminals().waitForTerminalExit(params))
      .onRequest(methods.client.terminal.kill, ({ params }) => this._requireTerminals().killTerminal(params))
      .onRequest(methods.client.terminal.release, ({ params }) => this._requireTerminals().releaseTerminal(params));
  }

  private _onSessionUpdate(params: SessionNotification): void {
    for (const event of translateSessionUpdate(params.update, this._translator)) {
      this._emit(event);
    }
  }

  private async _onRequestPermission(params: RequestPermissionRequest): Promise<RequestPermissionResponse> {
    const optionId = await this._requestPermission(translatePermissionRequest(params));
    return optionId === null
      ? { outcome: { outcome: 'cancelled' } }
      : { outcome: { outcome: 'selected', optionId } };
  }

  private _requireConnection(): ClientContext {
    if (!this._connection) {
      throw new Error('ACP connection is not started');
    }
    return this._connection;
  }

  private _requireTerminals(): ACPTerminalRegistry {
    if (!this._terminals) {
      throw new Error('ACP terminal registry is not available');
    }
    return this._terminals;
  }

  private _requireNativeSessionId(): string {
    const id = this.info.nativeSessionId;
    if (!id) {
      throw new Error('ACP native session id is missing');
    }
    return id;
  }
}

function blocksToContent(blocks: IACPPromptBlock[]): ContentBlock[] {
  return blocks.map((block): ContentBlock => {
    if (block.type === 'text') {
      return { type: 'text', text: block.text };
    }
    return {
      type: 'image',
      data: block.image.data,
      mimeType: block.image.mimeType,
    };
  });
}
