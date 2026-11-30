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

export type AgentToolCategory = 'network' | 'terminal' | 'file' | 'host' | 'mcp' | 'skill' | 'other';

export interface IAgentToolPropertySchema {
  type: string;
  description?: string;
  enum?: string[];
  default?: unknown;
  /** Required when type === 'array' — providers reject untyped arrays. */
  items?: IAgentToolPropertySchema;
  /** Nested fields when type === 'object'. */
  properties?: Record<string, IAgentToolPropertySchema>;
  /** Required nested field names when type === 'object'. */
  required?: string[];
}

export interface IAgentToolInputSchema {
  type: 'object';
  properties?: Record<string, IAgentToolPropertySchema>;
  required?: string[];
}

export interface IAgentToolContent {
  type: 'text' | 'image' | 'resource';
  text?: string;
  data?: string;
  mimeType?: string;
}

export interface IAgentToolResult {
  content: IAgentToolContent[];
  isError?: boolean;
}

export interface IAgentToolCallContext {
  /** Aborted when the caller cancels the tool call; long waits should stop. */
  signal?: AbortSignal;
}

export interface IAgentTool {
  name: string;
  /** Falls back to name if not set. */
  label?: string;
  description: string;
  inputSchema: IAgentToolInputSchema;
  handler: (args: Record<string, unknown>, context?: IAgentToolCallContext) => Promise<IAgentToolResult>;

  category?: AgentToolCategory;
  /** Used for permission classification. */
  isReadOnly?: boolean;
  /** Used for safety warnings. */
  isDestructive?: boolean;
  maxResultChars?: number;
  /** Hidden from the chat tool picker but still available to the LLM (internal/protocol tools). */
  hidden?: boolean;
  /**
   * Computes per-call permission metadata, merged into the base IGuardMetadata.
   * Loose return type avoids a circular dependency on services/agent-tool-permission.
   */
  resolveMetadata?: (args: Record<string, unknown>) => Record<string, unknown> | undefined;
}
