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

import type { Api, Model } from '@earendil-works/pi-ai';
import type { ThinkingLevel } from './agent';

/**
 * Built-in provider: models come from pi-ai getModels(), merged with user config at runtime.
 * Custom provider: model definitions stored in DB, Model<Api> constructed at runtime.
 */
export interface ILLMProvider {
  /** Provider ID — KnownProvider value for built-in, nanoid for custom */
  id: string;
  name: string;
  enabled: boolean;
  builtin: boolean;
  /** Set for providers contributed by an extension; their models and settings are owned by it. */
  extensionId?: string;
  api: Api;
  apiKey?: string;
  /** Overrides pi-ai default */
  baseUrl?: string;
  headers?: Record<string, string>;
  /** Sort weight (lower = higher priority) */
  sort: number;
  models: Model<Api>[];
}

/** Only stores user-modified fields; no pi-ai built-in data. */
export interface IProviderUserConfig {
  providerId: string;
  name?: string;
  enabled: boolean;
  api?: Api;
  apiKey?: string;
  baseUrl?: string;
  headers?: Record<string, string>;
  sort?: number;
}

export interface IModelUserConfig {
  providerId: string;
  modelId: string;
  enabled: boolean;
  overrides?: IModelOverrides;
}

/** Mirrors pi-coding-agent ModelOverride; merged onto Model<Api>. */
export interface IModelOverrides {
  name?: string;
  maxTokens?: number;
  contextWindow?: number;
  reasoning?: boolean;
  input?: ('text' | 'image')[];
  cost?: Partial<Model<Api>['cost']>;
  headers?: Record<string, string>;
  compat?: Model<Api>['compat'];
}

/** Mirrors pi-coding-agent ModelDefinitionSchema, for models not in the pi-ai built-in list. */
export interface ICustomModelDefinition {
  id: string;
  name?: string;
  api?: Api;
  baseUrl?: string;
  reasoning?: boolean;
  input?: ('text' | 'image')[];
  cost?: Model<Api>['cost'];
  contextWindow?: number;
  maxTokens?: number;
  headers?: Record<string, string>;
  compat?: Model<Api>['compat'];
}

export interface IModelOption {
  /** Globally unique ID: '{providerId}/{modelId}' */
  id: string;
  name: string;
  providerId: string;
  enabled: boolean;
  reasoning: boolean;
  thinkingLevels: ThinkingLevel[];
  input: Model<Api>['input'];
  contextWindow: number;
  maxTokens: number;
  cost: Model<Api>['cost'];
}

export interface IProviderGroup {
  id: string;
  name: string;
  enabled: boolean;
  builtin: boolean;
  extensionId?: string;
  api: Api;
  models: IModelOption[];
}
