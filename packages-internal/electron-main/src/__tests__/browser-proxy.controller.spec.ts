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

import { describe, expect, it, vi } from 'vitest';
import { toBrowserProxyConfig } from '../controllers/browser-proxy.controller';

vi.mock('electron', () => ({ app: {}, session: {} }));

describe('toBrowserProxyConfig', () => {
  it('falls back to system proxy when unset or disabled', () => {
    expect(toBrowserProxyConfig(null)).toEqual({ mode: 'system' });
    expect(toBrowserProxyConfig({ enabled: false, type: 'http', host: 'p', port: 8080 })).toEqual({ mode: 'system' });
  });

  it('falls back to system proxy for incomplete settings', () => {
    expect(toBrowserProxyConfig({ enabled: true, type: 'http', host: '  ', port: 8080 })).toEqual({ mode: 'system' });
    expect(toBrowserProxyConfig({ enabled: true, type: 'http', host: 'p', port: 0 })).toEqual({ mode: 'system' });
  });

  it('maps http and socks5 proxies to fixed servers', () => {
    expect(toBrowserProxyConfig({ enabled: true, type: 'http', host: ' 10.0.0.1 ', port: 7890 }))
      .toEqual({ mode: 'fixed_servers', proxyRules: 'http://10.0.0.1:7890' });
    expect(toBrowserProxyConfig({ enabled: true, type: 'socks5', host: 'proxy.local', port: 1080 }))
      .toEqual({ mode: 'fixed_servers', proxyRules: 'socks5://proxy.local:1080' });
  });

  it('brackets IPv6 hosts', () => {
    expect(toBrowserProxyConfig({ enabled: true, type: 'socks5', host: '::1', port: 1080 }))
      .toEqual({ mode: 'fixed_servers', proxyRules: 'socks5://[::1]:1080' });
  });
});
