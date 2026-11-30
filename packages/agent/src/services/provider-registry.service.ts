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

import type { IDisposable } from '@termlnk/core';
import type { Observable } from 'rxjs';
import { createIdentifier } from '@termlnk/core';

/** Picks the `@ai-sdk/<provider>` adapter; unknown types fall back to an OpenAI-compatible wrapper. */
export type ProviderSdkType =
  | 'openai'
  | 'openai-compatible'
  | 'anthropic'
  | 'anthropic-messages'
  | 'google'
  | 'custom';

export interface IProviderModelInfo {
  readonly id: string;
  readonly name: string;
  readonly contextWindow?: number;
  readonly maxTokens?: number;
}

export interface IProviderChatRequest {
  readonly model: string;
  readonly messages: ReadonlyArray<{ role: 'user' | 'assistant' | 'system'; content: unknown }>;
  readonly stream?: boolean;
  readonly signal?: AbortSignal;
}

/** `createChatCompletion` may return a full response or a `ReadableStream`; the host wraps it with the matching adapter. */
export interface IProviderDefinition {
  readonly id: string;
  readonly name: string;
  readonly icon?: string;
  readonly sdkType?: ProviderSdkType;

  getModels: () => Promise<ReadonlyArray<IProviderModelInfo>>;
  createChatCompletion: (request: IProviderChatRequest) => Promise<ReadableStream | { content: string }>;

  initialize?: () => void | Promise<void>;

  isAuthenticated?: () => Promise<boolean>;
}

export interface IRegisteredProvider {
  readonly extensionId: string;
  readonly definition: IProviderDefinition;
}

/** Providers contributed at runtime (typically by extensions); built-in and user-configured ones flow through `ILLMProviderService`. */
export interface IProviderRegistryService {
  readonly providers$: Observable<ReadonlyArray<IRegisteredProvider>>;

  list(): ReadonlyArray<IRegisteredProvider>;

  get(extensionId: string, providerId: string): IRegisteredProvider | undefined;

  /** Extensions should pass the returned disposable through their `ExtensionDisposableScope`. */
  register(extensionId: string, definition: IProviderDefinition): IDisposable;
}

export const IProviderRegistryService = createIdentifier<IProviderRegistryService>('agent.provider-registry-service');
