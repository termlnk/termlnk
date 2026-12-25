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

import type { AssistantMessage, ToolResultMessage } from '@earendil-works/pi-ai';
import type { IAgentToolPermissionRequest, IMessagePart, ITextPart, IToolOutput, IToolPart } from '@termlnk/agent';

export function getTextFromParts(parts: IMessagePart[]): string {
  return parts
    .filter((p): p is ITextPart => p.type === 'text')
    .map((p) => p.text)
    .join('');
}

export function getErrorFromParts(parts: IMessagePart[]): string | undefined {
  return parts.find((p) => p.type === 'error')?.message;
}

export function toToolOutput(result: Pick<ToolResultMessage, 'content' | 'isError'>): IToolOutput {
  const text = result.content
    .map((block) => (block.type === 'text' ? block.text : '[image]'))
    .filter((segment) => segment.length > 0)
    .join('\n\n');
  return {
    text: text || (result.isError ? 'Tool execution failed' : undefined),
    isError: result.isError || undefined,
  };
}

export interface IAssistantProjectionOptions {
  /** The response is still being generated. */
  readonly streaming: boolean;
  readonly toolResults: ReadonlyMap<string, ToolResultMessage>;
  readonly permissionRequests?: ReadonlyMap<string, IAgentToolPermissionRequest>;
}

/** Projects an assistant message, partial or final, onto the parts the chat view renders. */
export function projectAssistantParts(message: AssistantMessage, options: IAssistantProjectionOptions): IMessagePart[] {
  const parts: IMessagePart[] = [];
  message.content.forEach((block, index) => {
    if (block.type === 'text') {
      if (block.text) {
        parts.push({ type: 'text', text: block.text });
      }
    } else if (block.type === 'thinking') {
      if (block.thinking) {
        parts.push({ type: 'thinking', thinking: block.thinking });
      }
    } else {
      const isGenerating = options.streaming && index === message.content.length - 1;
      parts.push(projectToolCall(block, isGenerating, options));
    }
  });
  if (message.stopReason === 'error') {
    parts.push({ type: 'error', message: message.errorMessage || 'Unknown error' });
  }
  return parts;
}

function projectToolCall(
  call: Extract<AssistantMessage['content'][number], { type: 'toolCall' }>,
  isGenerating: boolean,
  { toolResults, permissionRequests }: IAssistantProjectionOptions
): IToolPart {
  const part = {
    type: 'tool' as const,
    toolCallId: call.id,
    toolName: call.name,
    input: call.arguments as Record<string, unknown>,
  };
  const result = toolResults.get(call.id);
  if (result) {
    return { ...part, state: result.isError ? 'output-error' : 'output-available', output: toToolOutput(result) };
  }
  const permissionRequest = permissionRequests?.get(call.id);
  if (permissionRequest) {
    return { ...part, state: 'awaiting-approval', permissionRequest };
  }
  return { ...part, state: isGenerating ? 'input-streaming' : 'input-available' };
}
