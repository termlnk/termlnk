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

// @vitest-environment node

import type { AddressInfo } from 'node:net';
import { createServer } from 'node:http';
import { PROVIDER_FAMILIES } from '@termlnk/agent';
import { of, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBuiltinChatProviders } from './chat-providers';
import { toExtensionProviderId } from './extension-provider';
import { LLMProviderService } from './llm-provider.service';

const log = { debug: () => {}, log: () => {}, warn: () => {}, error: () => {}, setLogLevel: () => {} };
const EXTENSION = { kind: 'provider', extensionId: 'acme', id: 'chat', descriptor: { name: 'Acme', models: [{ id: 'x', name: 'X' }] } };
const CONTEXT = { messages: [{ role: 'user' as const, content: 'hi', timestamp: 0 }] };

async function createService({ providers = [] as any[], customModels = [] as any[], runtime = null as any } = {}): Promise<LLMProviderService> {
  const repository = {
    changed$: new Subject(),
    getProviders: async () => providers,
    getAllModelConfigs: async () => [],
    getAllCustomModels: async () => customModels,
  };
  const service = new LLMProviderService(repository as any, { getField: async () => null } as any, log as any, runtime);
  await new Promise((resolve) => setTimeout(resolve, 0));
  return service;
}

const providerRow = (id: string, extra: object) => ({ id, name: id, enabled: true, sort: 1, ...extra });
const modelRow = (providerId: string, modelId: string, extra: object) => ({ id: `${providerId}/${modelId}`, providerId, modelId, name: modelId, inputModes: ['text'], contextWindow: 1000, maxTokens: 100, reasoning: false, ...extra });

describe('LLMProviderService dispatch', () => {
  const received: { url?: string; authorization?: string }[] = [];
  const server = createServer((request, response) => {
    received.push({ url: request.url, authorization: request.headers.authorization });
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    response.write(`data: ${JSON.stringify({ id: '1', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { content: 'pong' }, finish_reason: 'stop' }] })}\n\n`);
    response.end('data: [DONE]\n\n');
  });
  let baseUrl: string;

  beforeEach(async () => {
    received.length = 0;
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  });
  afterEach(() => new Promise((resolve) => server.close(resolve)));

  it.each(['openai', 'my-gateway'])('sends a custom model of "%s" through the API it declares, with the stored key', async (providerId) => {
    const service = await createService({
      providers: [providerRow(providerId, { apiKey: 'stored-key', baseUrl })],
      customModels: [modelRow(providerId, 'local', { api: 'openai-completions' })],
    });

    const result = await service.completeSimple(service.resolveModel(providerId, 'local')!, CONTEXT);

    expect(result).toMatchObject({ stopReason: 'stop', content: [{ type: 'text', text: 'pong' }] });
    expect(received).toEqual([{ url: '/v1/chat/completions', authorization: 'Bearer stored-key' }]);
  });

  it('streams from an extension provider', async () => {
    const service = await createService({ runtime: { contributions$: of([EXTENSION]), invoke: () => of('po', 'ng') } });
    const model = service.resolveModel(toExtensionProviderId(EXTENSION as any), 'x')!;

    expect(await service.completeSimple(model, CONTEXT)).toMatchObject({ stopReason: 'stop', content: [{ text: 'pong' }] });
  });

  it('reports a provider that no longer exists as a failed response', async () => {
    const service = await createService({ runtime: { contributions$: of([EXTENSION]), invoke: () => of('x') } });
    const model = { ...service.resolveModel(toExtensionProviderId(EXTENSION as any), 'x')!, provider: 'gone' };

    expect(await service.completeSimple(model, CONTEXT)).toMatchObject({ stopReason: 'error', errorMessage: expect.stringContaining('gone') });
  });
});

describe('LLMProviderService catalog', () => {
  it('lists only built-in providers that can serve every model they offer', async () => {
    const providers = createBuiltinChatProviders();
    expect(providers.map((provider) => provider.id)).toEqual(expect.arrayContaining(['openai', 'anthropic', 'google', 'openrouter']));
    for (const provider of providers) {
      const unserved = provider.getModels().filter((model) => !provider.chatApis?.includes(model.api));
      expect(unserved, provider.id).toEqual([]);
    }
    const service = await createService();
    expect(service.getProviders()).toHaveLength(providers.length);
  });

  it('offers every region of the provider families', () => {
    const ids = createBuiltinChatProviders().map((provider) => provider.id);
    expect(ids).toEqual(expect.arrayContaining(PROVIDER_FAMILIES.flatMap((family) => family.regions.map((entry) => entry.providerId))));
  });

  it('exposes the reasoning levels each model supports', async () => {
    const service = await createService();
    const models = service.getProviders().find((provider) => provider.id === 'anthropic')!.models;

    expect(models.find((model) => model.id === 'anthropic/claude-opus-5-6')?.thinkingLevels).toEqual(['low', 'medium', 'high', 'xhigh', 'max']);
  });
});
