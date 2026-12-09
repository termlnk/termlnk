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

import type { ExtensionPermission } from '../manifest/extension-manifest';

export type ExtensionContributionKind = 'tool' | 'provider' | 'hook';

export interface IExtensionContributionRef {
  readonly kind: ExtensionContributionKind;
  readonly extensionId: string;
  readonly id: string;
}

export interface IExtensionToolDescriptor {
  readonly displayName?: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
}

export interface IExtensionProviderModelDescriptor {
  readonly id: string;
  readonly name: string;
  readonly contextWindow?: number;
  readonly maxTokens?: number;
}

export interface IExtensionProviderDescriptor {
  readonly name: string;
  readonly icon?: string;
  readonly models: ReadonlyArray<IExtensionProviderModelDescriptor>;
}

export interface IExtensionHookDescriptor {
  readonly priority: number;
}

export interface IExtensionToolContribution extends IExtensionContributionRef {
  readonly kind: 'tool';
  readonly descriptor: IExtensionToolDescriptor;
}

export interface IExtensionProviderContribution extends IExtensionContributionRef {
  readonly kind: 'provider';
  readonly descriptor: IExtensionProviderDescriptor;
}

export interface IExtensionHookContribution extends IExtensionContributionRef {
  readonly kind: 'hook';
  readonly descriptor: IExtensionHookDescriptor;
}

export type ExtensionContribution = IExtensionToolContribution | IExtensionProviderContribution | IExtensionHookContribution;

export interface IExtensionToolInvocation {
  readonly args: Record<string, unknown>;
}

export interface IExtensionToolResultContent {
  readonly type: 'text' | 'image';
  readonly text?: string;
  readonly data?: string;
  readonly mimeType?: string;
}

export interface IExtensionToolResult {
  readonly content: ReadonlyArray<IExtensionToolResultContent>;
  readonly isError?: boolean;
}

export interface IExtensionProviderMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

/** A provider invocation emits text deltas and completes when the response ends. */
export interface IExtensionProviderInvocation {
  readonly model: string;
  readonly messages: ReadonlyArray<IExtensionProviderMessage>;
  readonly maxTokens?: number;
  readonly temperature?: number;
}

export interface IExtensionHookInvocation {
  readonly input: unknown;
  readonly output: Record<string, unknown>;
}

export const CONTRIBUTION_PERMISSIONS: Readonly<Record<ExtensionContributionKind, ExtensionPermission | null>> = {
  tool: 'tools:register',
  provider: 'providers:manage',
  hook: null,
};

export function getContributionKey(ref: IExtensionContributionRef): string {
  return `${ref.kind}:${ref.extensionId}:${ref.id}`;
}

export function toContributionRef(ref: IExtensionContributionRef): IExtensionContributionRef {
  return { kind: ref.kind, extensionId: ref.extensionId, id: ref.id };
}

export function normalizeToolResult(value: unknown): IExtensionToolResult {
  if (isToolResult(value)) {
    return { content: value.content.map(normalizeToolContent), isError: value.isError === true };
  }
  if (typeof value === 'string') {
    return { content: [{ type: 'text', text: value }] };
  }
  if (value === undefined || value === null) {
    return { content: [] };
  }
  return { content: [{ type: 'text', text: safeStringify(value) }] };
}

function isToolResult(value: unknown): value is { content: unknown[]; isError?: unknown } {
  return typeof value === 'object' && value !== null && Array.isArray((value as { content?: unknown }).content);
}

function normalizeToolContent(item: unknown): IExtensionToolResultContent {
  if (typeof item === 'object' && item !== null) {
    const obj = item as Record<string, unknown>;
    if (obj.type === 'image' && typeof obj.data === 'string') {
      return { type: 'image', data: obj.data, mimeType: typeof obj.mimeType === 'string' ? obj.mimeType : undefined };
    }
    if (typeof obj.text === 'string') {
      return { type: 'text', text: obj.text };
    }
  }
  return { type: 'text', text: typeof item === 'string' ? item : safeStringify(item) };
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return String(value);
  }
}
