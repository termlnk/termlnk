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

import type { IAgentToolRegistryService } from '@termlnk/agent';
import type { IConfigService, ILogService } from '@termlnk/core';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MyMcpService } from './my-mcp.service';

const services: MyMcpService[] = [];

async function startWithHost(host: string | undefined): Promise<string | undefined> {
  const log = { log: vi.fn(), warn: vi.fn(), error: vi.fn() } as unknown as ILogService;
  const config = { getConfig: () => ({ mcp: { port: 0, host } }) } as unknown as IConfigService;
  const registry = { tools$: of([]), getTools: () => [] } as unknown as IAgentToolRegistryService;
  const service = new MyMcpService(log, config, registry);
  services.push(service);

  let boundHost: string | undefined;
  service.serverInfo$.subscribe((info) => {
    boundHost = info?.host;
  });
  await service.start();
  return boundHost;
}

describe('MyMcpService', () => {
  afterEach(async () => {
    await Promise.all(services.splice(0).map((service) => service.stop()));
  });

  it.each([undefined, '', '  '])('listens on loopback only when the host is %j', async (host) => {
    await expect(startWithHost(host)).resolves.toBe('127.0.0.1');
  });

  it('keeps an explicit host', async () => {
    await expect(startWithHost('0.0.0.0')).resolves.toBe('0.0.0.0');
  });
});
