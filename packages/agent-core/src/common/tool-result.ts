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

import type { AgentToolResult } from '@earendil-works/pi-agent-core';

interface IToolContentBlock {
  readonly type: string;
  readonly text?: string;
  readonly data?: string;
  readonly mimeType?: string;
  readonly uri?: string;
  readonly name?: string;
  readonly resource?: { readonly uri: string; readonly mimeType?: string; readonly text?: string; readonly blob?: string };
}

export interface IToolResultSource {
  readonly content?: ReadonlyArray<IToolContentBlock>;
  readonly structuredContent?: unknown;
  readonly isError?: boolean;
}

function toModelBlock(block: IToolContentBlock): AgentToolResult<unknown>['content'][number] {
  if (block.type === 'image' && block.data && block.mimeType) {
    return { type: 'image', data: block.data, mimeType: block.mimeType };
  }
  if (block.resource) {
    const { uri, mimeType, text, blob } = block.resource;
    if (blob && mimeType?.startsWith('image/')) {
      return { type: 'image', data: blob, mimeType };
    }
    return { type: 'text', text: text ?? `[Resource ${uri} (${mimeType ?? 'unknown type'})]` };
  }
  if (block.type === 'resource_link') {
    return { type: 'text', text: `[Resource ${block.uri} "${block.name}"]` };
  }
  return { type: 'text', text: block.text ?? `[${block.type}: ${block.mimeType ?? 'unknown type'}]` };
}

/** Converts a registry or MCP tool result to pi's. `isError` is what tells the model that the call failed. */
export function toAgentToolResult(source: IToolResultSource, details: unknown = source): AgentToolResult<unknown> {
  const content = (source.content ?? []).map(toModelBlock);
  if (content.length === 0 && source.structuredContent !== undefined) {
    content.push({ type: 'text', text: JSON.stringify(source.structuredContent) });
  }
  return { content, details, isError: source.isError === true };
}

export function toErrorToolResult(text: string, details: unknown): AgentToolResult<unknown> {
  return { content: [{ type: 'text', text }], details, isError: true };
}
