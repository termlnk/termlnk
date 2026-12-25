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

import type { Api, ApiKeyAuth, Model, Provider, ProviderStreams } from '@earendil-works/pi-ai';
import { createProvider } from '@earendil-works/pi-ai';
import { anthropicMessagesApi } from '@earendil-works/pi-ai/api/anthropic-messages.lazy';
import { azureOpenAIResponsesApi } from '@earendil-works/pi-ai/api/azure-openai-responses.lazy';
import { bedrockConverseStreamApi } from '@earendil-works/pi-ai/api/bedrock-converse-stream.lazy';
import { googleGenerativeAIApi } from '@earendil-works/pi-ai/api/google-generative-ai.lazy';
import { googleVertexApi } from '@earendil-works/pi-ai/api/google-vertex.lazy';
import { mistralConversationsApi } from '@earendil-works/pi-ai/api/mistral-conversations.lazy';
import { openAICodexResponsesApi } from '@earendil-works/pi-ai/api/openai-codex-responses.lazy';
import { openAICompletionsApi } from '@earendil-works/pi-ai/api/openai-completions.lazy';
import { openAIResponsesApi } from '@earendil-works/pi-ai/api/openai-responses.lazy';
import { builtinProviders } from '@earendil-works/pi-ai/providers/all';

/** API types a user can pick for custom providers and models. */
const CHAT_APIS: Partial<Record<Api, ProviderStreams>> = {
  'openai-completions': openAICompletionsApi(),
  'openai-responses': openAIResponsesApi(),
  'azure-openai-responses': azureOpenAIResponsesApi(),
  'openai-codex-responses': openAICodexResponsesApi(),
  'anthropic-messages': anthropicMessagesApi(),
  'bedrock-converse-stream': bedrockConverseStreamApi(),
  'google-generative-ai': googleGenerativeAIApi(),
  'google-vertex': googleVertexApi(),
  'mistral-conversations': mistralConversationsApi(),
};

/** Leaves missing credentials to the API implementation, which may need none or find ambient ones itself. */
function optionalApiKeyAuth(auth?: ApiKeyAuth): ApiKeyAuth {
  return {
    name: auth?.name ?? 'API key',
    resolve: async (input) => await auth?.resolve(input) ?? { auth: { apiKey: input.credential?.key } },
  };
}

/** Built-in chat providers. Custom models added to one may use an API the provider itself does not implement. */
export function createBuiltinChatProviders(): Provider[] {
  return builtinProviders()
    .filter((provider) => provider.getModels().length > 0)
    .map((provider) => {
      const streamsFor = (model: Model<Api>): Pick<ProviderStreams, 'stream' | 'streamSimple'> =>
        provider.chatApis?.includes(model.api) ? provider : CHAT_APIS[model.api] ?? provider;
      return {
        ...provider,
        auth: { apiKey: optionalApiKeyAuth(provider.auth.apiKey) },
        stream: (model, context, options) => streamsFor(model).stream(model, context, options),
        streamSimple: (model, context, options) => streamsFor(model).streamSimple(model, context, options),
      };
    });
}

export function createCustomChatProvider(
  id: string,
  name: string,
  models: readonly Model<Api>[],
  streams?: ProviderStreams
): Provider {
  return createProvider({ id, name, auth: { apiKey: optionalApiKeyAuth() }, models, api: streams ?? CHAT_APIS });
}
