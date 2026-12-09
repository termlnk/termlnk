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

import type { AgentTool, AgentToolResult } from '@earendil-works/pi-agent-core';
import type { ILogService } from '@termlnk/core';
import type { IExtensionHookService, IToolExecutionContext } from '@termlnk/extension';
import { normalizeToolResult } from '@termlnk/extension';

export type ToolRunner = (args: Record<string, unknown>, signal?: AbortSignal) => Promise<AgentToolResult<unknown>>;

export interface IToolHookOptions {
  readonly hookService: IExtensionHookService | null;
  readonly logService: ILogService;
  readonly getThreadId: () => string | null;
}

/**
 * Runs a tool through the extension hooks: `tool.willExecute` may rewrite args or cancel,
 * `tool.didExecute` observes the result, and `tool.onError` may substitute a result for a
 * failure. Failures never escape: they become an error text result for the model.
 */
export function createHookedExecute(toolName: string, run: ToolRunner, options: IToolHookOptions): AgentTool['execute'] {
  const { hookService, logService } = options;

  return async (toolCallId, params, signal) => {
    let args = (params ?? {}) as Record<string, unknown>;
    const context: IToolExecutionContext = { threadId: options.getThreadId() ?? undefined, toolCallId };

    if (hookService?.hasListeners('tool.willExecute')) {
      const output = await hookService.intercept('tool.willExecute', { tool: toolName, args, context }, {});
      if (output.cancel === true) {
        return { content: [{ type: 'text', text: `Tool "${toolName}" was cancelled by an extension.` }], details: { cancelled: true } };
      }
      args = output.args ?? args;
    }

    const startedAt = Date.now();
    try {
      const result = await run(args, signal);
      if (hookService?.hasListeners('tool.didExecute')) {
        hookService.notify('tool.didExecute', { tool: toolName, args, result: result.details, duration: Date.now() - startedAt, context });
      }
      return result;
    } catch (err) {
      const error = err instanceof Error ? { message: err.message, stack: err.stack } : { message: String(err) };
      if (hookService?.hasListeners('tool.onError')) {
        const output = await hookService.intercept('tool.onError', { tool: toolName, args, error, duration: Date.now() - startedAt, context }, {});
        if (output.result !== undefined) {
          return toAgentToolResult(output.result);
        }
      }
      logService.error(`[ToolHooks] Tool ${toolName} failed: ${error.message}`);
      return { content: [{ type: 'text', text: `Error: ${error.message}` }], details: { error: error.message } };
    }
  };
}

function toAgentToolResult(value: unknown): AgentToolResult<unknown> {
  const normalized = normalizeToolResult(value);
  return {
    content: normalized.content.map((c) => ({ type: 'text', text: c.type === 'image' ? `[image:${c.mimeType ?? 'unknown'}]` : c.text ?? '' })),
    details: value,
  };
}
