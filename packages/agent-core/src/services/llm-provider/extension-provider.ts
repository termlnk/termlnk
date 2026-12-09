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

import type { Api, AssistantMessage, AssistantMessageEventStream, Context, Message, Model, SimpleStreamOptions, TextContent } from '@earendil-works/pi-ai';
import type { IExtensionContributionRef, IExtensionProviderContribution, IExtensionProviderInvocation, IExtensionProviderMessage, IExtensionRuntimeService } from '@termlnk/extension';
import { createAssistantMessageEventStream, normalizeContext } from '@earendil-works/pi-ai';

export const EXTENSION_PROVIDER_API = 'termlnk-extension';
const EXTENSION_PROVIDER_PREFIX = 'ext:';

export function toExtensionProviderId(ref: IExtensionContributionRef): string {
  return `${EXTENSION_PROVIDER_PREFIX}${ref.extensionId}:${ref.id}`;
}

export function isExtensionProviderId(providerId: string): boolean {
  return providerId.startsWith(EXTENSION_PROVIDER_PREFIX);
}

export function buildExtensionModels(contribution: IExtensionProviderContribution): Model<Api>[] {
  const provider = toExtensionProviderId(contribution);
  return contribution.descriptor.models.map((m) => ({
    id: m.id,
    name: m.name,
    api: EXTENSION_PROVIDER_API,
    provider,
    baseUrl: '',
    reasoning: false,
    input: ['text'],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: m.contextWindow ?? 128000,
    maxTokens: m.maxTokens ?? 8192,
  }));
}

/** Adapts the bridged text-delta stream of an extension provider to a pi-ai event stream. */
export function streamExtensionProvider(
  runtimeService: IExtensionRuntimeService,
  ref: IExtensionContributionRef,
  model: Model<Api>,
  context: Context,
  options?: SimpleStreamOptions
): AssistantMessageEventStream {
  const stream = createAssistantMessageEventStream();
  const output: AssistantMessage = {
    role: 'assistant',
    content: [],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
    stopReason: 'stop',
    timestamp: Date.now(),
  };
  let text: TextContent | null = null;

  const fail = (reason: 'aborted' | 'error', message: string): void => {
    output.stopReason = reason;
    output.errorMessage = message;
    stream.push({ type: 'error', reason, error: output });
    stream.end();
  };

  if (options?.signal?.aborted) {
    fail('aborted', 'Request aborted');
    return stream;
  }

  const invocation: IExtensionProviderInvocation = {
    model: model.id,
    messages: toProviderMessages(context),
    maxTokens: options?.maxTokens,
    temperature: options?.temperature,
  };

  stream.push({ type: 'start', partial: output });
  const subscription = runtimeService.invoke(ref, invocation).subscribe({
    next: (delta) => {
      if (typeof delta !== 'string' || delta.length === 0) {
        return;
      }
      if (!text) {
        text = { type: 'text', text: '' };
        output.content.push(text);
        stream.push({ type: 'text_start', contentIndex: 0, partial: output });
      }
      text.text += delta;
      stream.push({ type: 'text_delta', contentIndex: 0, delta, partial: output });
    },
    error: (err) => {
      options?.signal?.removeEventListener('abort', onAbort);
      fail('error', err instanceof Error ? err.message : String(err));
    },
    complete: () => {
      options?.signal?.removeEventListener('abort', onAbort);
      if (text) {
        stream.push({ type: 'text_end', contentIndex: 0, content: text.text, partial: output });
      }
      stream.push({ type: 'done', reason: 'stop', message: output });
      stream.end();
    },
  });

  function onAbort(): void {
    subscription.unsubscribe();
    fail('aborted', 'Request aborted');
  }
  options?.signal?.addEventListener('abort', onAbort, { once: true });

  return stream;
}

function toProviderMessages(context: Context): IExtensionProviderMessage[] {
  return normalizeContext(context).messages.flatMap((message): IExtensionProviderMessage[] => {
    const content = messageText(message);
    if (!content) {
      return [];
    }
    if (message.role === 'system' || message.role === 'assistant') {
      return [{ role: message.role, content }];
    }
    return [{ role: 'user', content }];
  });
}

function messageText(message: Message): string {
  if (message.role === 'toolResult') {
    const result = message.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('\n');
    return `[${message.toolName} result]\n${result}`;
  }
  if (typeof message.content === 'string') {
    return message.content;
  }
  return message.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('\n');
}
