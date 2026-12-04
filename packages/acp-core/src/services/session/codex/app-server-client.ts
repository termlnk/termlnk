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

import type { ILogService } from '@termlnk/core';
import type { Interface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import type { InitializeParams } from './protocol/InitializeParams';
import type { InitializeResponse } from './protocol/InitializeResponse';
import type { AgentMessageDeltaNotification } from './protocol/v2/AgentMessageDeltaNotification';
import type { CommandExecutionOutputDeltaNotification } from './protocol/v2/CommandExecutionOutputDeltaNotification';
import type { CommandExecutionRequestApprovalParams } from './protocol/v2/CommandExecutionRequestApprovalParams';
import type { CommandExecutionRequestApprovalResponse } from './protocol/v2/CommandExecutionRequestApprovalResponse';
import type { FileChangeRequestApprovalParams } from './protocol/v2/FileChangeRequestApprovalParams';
import type { FileChangeRequestApprovalResponse } from './protocol/v2/FileChangeRequestApprovalResponse';
import type { GetAccountParams } from './protocol/v2/GetAccountParams';
import type { GetAccountResponse } from './protocol/v2/GetAccountResponse';
import type { ItemCompletedNotification } from './protocol/v2/ItemCompletedNotification';
import type { ItemStartedNotification } from './protocol/v2/ItemStartedNotification';
import type { McpServerElicitationRequestParams } from './protocol/v2/McpServerElicitationRequestParams';
import type { McpServerElicitationRequestResponse } from './protocol/v2/McpServerElicitationRequestResponse';
import type { ModelListParams } from './protocol/v2/ModelListParams';
import type { ModelListResponse } from './protocol/v2/ModelListResponse';
import type { PermissionsRequestApprovalParams } from './protocol/v2/PermissionsRequestApprovalParams';
import type { PermissionsRequestApprovalResponse } from './protocol/v2/PermissionsRequestApprovalResponse';
import type { ReasoningSummaryTextDeltaNotification } from './protocol/v2/ReasoningSummaryTextDeltaNotification';
import type { ReasoningTextDeltaNotification } from './protocol/v2/ReasoningTextDeltaNotification';
import type { ThreadNameUpdatedNotification } from './protocol/v2/ThreadNameUpdatedNotification';
import type { ThreadResumeParams } from './protocol/v2/ThreadResumeParams';
import type { ThreadResumeResponse } from './protocol/v2/ThreadResumeResponse';
import type { ThreadStartParams } from './protocol/v2/ThreadStartParams';
import type { ThreadStartResponse } from './protocol/v2/ThreadStartResponse';
import type { ThreadTurnsListParams } from './protocol/v2/ThreadTurnsListParams';
import type { ThreadTurnsListResponse } from './protocol/v2/ThreadTurnsListResponse';
import type { ToolRequestUserInputParams } from './protocol/v2/ToolRequestUserInputParams';
import type { ToolRequestUserInputResponse } from './protocol/v2/ToolRequestUserInputResponse';
import type { TurnCompletedNotification } from './protocol/v2/TurnCompletedNotification';
import type { TurnInterruptParams } from './protocol/v2/TurnInterruptParams';
import type { TurnPlanUpdatedNotification } from './protocol/v2/TurnPlanUpdatedNotification';
import type { TurnStartParams } from './protocol/v2/TurnStartParams';
import type { TurnStartResponse } from './protocol/v2/TurnStartResponse';
import { createInterface } from 'node:readline';

/** Client → server requests the adapter sends. */
export interface ICodexClientRequests {
  initialize: { params: InitializeParams; result: InitializeResponse };
  'account/read': { params: GetAccountParams; result: GetAccountResponse };
  'model/list': { params: ModelListParams; result: ModelListResponse };
  'thread/start': { params: ThreadStartParams; result: ThreadStartResponse };
  'thread/resume': { params: ThreadResumeParams; result: ThreadResumeResponse };
  'thread/turns/list': { params: ThreadTurnsListParams; result: ThreadTurnsListResponse };
  'turn/start': { params: TurnStartParams; result: TurnStartResponse };
  'turn/interrupt': { params: TurnInterruptParams; result: unknown };
}

/** Server → client notifications the adapter handles; the rest are ignored. */
export interface ICodexNotifications {
  'item/started': ItemStartedNotification;
  'item/completed': ItemCompletedNotification;
  'item/agentMessage/delta': AgentMessageDeltaNotification;
  'item/reasoning/textDelta': ReasoningTextDeltaNotification;
  'item/reasoning/summaryTextDelta': ReasoningSummaryTextDeltaNotification;
  'item/commandExecution/outputDelta': CommandExecutionOutputDeltaNotification;
  'turn/plan/updated': TurnPlanUpdatedNotification;
  'turn/completed': TurnCompletedNotification;
  'thread/name/updated': ThreadNameUpdatedNotification;
}

/** Server → client requests the adapter answers; any other is refused. */
export interface ICodexServerRequests {
  'item/commandExecution/requestApproval': { params: CommandExecutionRequestApprovalParams; result: CommandExecutionRequestApprovalResponse };
  'item/fileChange/requestApproval': { params: FileChangeRequestApprovalParams; result: FileChangeRequestApprovalResponse };
  'item/permissions/requestApproval': { params: PermissionsRequestApprovalParams; result: PermissionsRequestApprovalResponse };
  'item/tool/requestUserInput': { params: ToolRequestUserInputParams; result: ToolRequestUserInputResponse };
  'mcpServer/elicitation/request': { params: McpServerElicitationRequestParams; result: McpServerElicitationRequestResponse };
}

type RequestId = number | string;

interface IWireMessage {
  id?: RequestId;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code: number; message: string };
}

interface IPendingRequest {
  method: string;
  resolve: (result: unknown) => void;
  reject: (err: Error) => void;
}

const METHOD_NOT_FOUND = -32601;
const INTERNAL_ERROR = -32603;

/**
 * JSON-RPC over the newline-delimited stdio of `codex app-server`. The server
 * omits the `jsonrpc` member, so a stock JSON-RPC 2.0 client does not fit.
 */
export class CodexAppServerClient {
  private _nextId = 1;
  private readonly _pending = new Map<RequestId, IPendingRequest>();
  private readonly _notificationHandlers = new Map<string, (params: unknown) => void>();
  private readonly _requestHandlers = new Map<string, (params: unknown) => Promise<unknown>>();
  private _closed = false;
  private readonly _closeHandlers: Array<(reason: Error) => void> = [];
  private readonly _lines: Interface;

  constructor(
    input: Readable,
    private readonly _output: Writable,
    private readonly _logService: ILogService
  ) {
    this._lines = createInterface({ input, crlfDelay: Infinity });
    this._lines.on('line', (line) => this._onLine(line));
    this._lines.on('close', () => this._close(new Error('Codex app-server connection closed')));
    // A dead server surfaces through the process exit; writes into the broken pipe must not throw.
    this._output.on('error', () => undefined);
  }

  request<M extends keyof ICodexClientRequests>(
    method: M,
    params: ICodexClientRequests[M]['params']
  ): Promise<ICodexClientRequests[M]['result']> {
    if (this._closed) {
      return Promise.reject(new Error('Codex app-server connection closed'));
    }
    const id = this._nextId++;
    return new Promise((resolve, reject) => {
      this._pending.set(id, { method, resolve: resolve as (result: unknown) => void, reject });
      this._write({ id, method, params });
    });
  }

  notify(method: 'initialized'): void {
    this._write({ method });
  }

  onNotification<M extends keyof ICodexNotifications>(
    method: M,
    handler: (params: ICodexNotifications[M]) => void
  ): void {
    this._notificationHandlers.set(method, handler as (params: unknown) => void);
  }

  onRequest<M extends keyof ICodexServerRequests>(
    method: M,
    handler: (params: ICodexServerRequests[M]['params']) => Promise<ICodexServerRequests[M]['result']>
  ): void {
    this._requestHandlers.set(method, handler as (params: unknown) => Promise<unknown>);
  }

  /** Called once when the stream ends or the client is disposed. */
  onClose(handler: (reason: Error) => void): void {
    this._closeHandlers.push(handler);
  }

  dispose(): void {
    this._lines.close();
    this._close(new Error('Codex app-server connection disposed'));
  }

  private _onLine(line: string): void {
    if (!line.trim()) {
      return;
    }
    let message: IWireMessage;
    try {
      message = JSON.parse(line) as IWireMessage;
    } catch {
      this._logService.warn(`[CodexAppServer] dropped a line that is not JSON (${line.length} chars)`);
      return;
    }
    if (message.method !== undefined && message.id !== undefined) {
      void this._answer(message.id, message.method, message.params);
    } else if (message.method !== undefined) {
      this._notify(message.method, message.params);
    } else if (message.id !== undefined) {
      this._settle(message.id, message);
    }
  }

  /** Runs inside a stream event, where a throw would be an uncaught exception in the main process. */
  private _notify(method: string, params: unknown): void {
    try {
      this._notificationHandlers.get(method)?.(params);
    } catch (err) {
      this._logService.error(`[CodexAppServer] handling ${method} failed`, err);
    }
  }

  private _settle(id: RequestId, message: IWireMessage): void {
    const pending = this._pending.get(id);
    if (!pending) {
      return;
    }
    this._pending.delete(id);
    if (message.error) {
      pending.reject(new Error(`codex app-server ${pending.method} failed: ${message.error.message}`));
    } else {
      pending.resolve(message.result);
    }
  }

  private async _answer(id: RequestId, method: string, params: unknown): Promise<void> {
    const handler = this._requestHandlers.get(method);
    if (!handler) {
      this._write({ id, error: { code: METHOD_NOT_FOUND, message: `Termlnk does not handle ${method}` } });
      return;
    }
    try {
      this._write({ id, result: await handler(params) });
    } catch (err) {
      this._write({ id, error: { code: INTERNAL_ERROR, message: err instanceof Error ? err.message : String(err) } });
    }
  }

  private _write(message: IWireMessage): void {
    if (this._closed) {
      return;
    }
    this._output.write(`${JSON.stringify(message)}\n`);
  }

  private _close(reason: Error): void {
    if (this._closed) {
      return;
    }
    this._closed = true;
    for (const pending of this._pending.values()) {
      pending.reject(reason);
    }
    this._pending.clear();
    this._notificationHandlers.clear();
    this._requestHandlers.clear();
    for (const handler of this._closeHandlers.splice(0)) {
      handler(reason);
    }
  }
}
