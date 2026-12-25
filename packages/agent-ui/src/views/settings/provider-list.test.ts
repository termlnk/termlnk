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

import type { IProviderGroup } from '@termlnk/agent';
import { describe, expect, it } from 'vitest';
import { buildProviderList, matchesProviderQuery } from './provider-list';

const group = (id: string, extra: Partial<IProviderGroup> = {}): IProviderGroup =>
  ({ id, name: id, enabled: false, builtin: true, api: 'openai-completions', models: [], ...extra });
const PROVIDERS = [group('openai'), group('moonshotai'), group('moonshotai-cn'), group('xiaomi'), group('xiaomi-token-plan-cn')];

function build(providers: IProviderGroup[], options: Partial<Parameters<typeof buildProviderList>[1]> = {}) {
  return buildProviderList(providers, { selectedProviderId: null, preferredRegion: 'global', hasApiKey: () => false, ...options });
}

describe('buildProviderList', () => {
  it('merges the regions of a service into one row', () => {
    const list = build(PROVIDERS);
    expect(list.map((item) => item.id)).toEqual(['openai', 'moonshotai', 'xiaomi', 'xiaomi-token-plan']);
    expect(list[1].name).toBe('Moonshot AI');
    expect(list[1].regions.map((entry) => [entry.region, entry.provider.id])).toEqual([['cn', 'moonshotai-cn'], ['global', 'moonshotai']]);
    expect(list[0].regions).toEqual([]);
  });

  it('opens the selected region, then an enabled one, then one with a key, then the preferred one', () => {
    const current = (providers: IProviderGroup[], options = {}) => build(providers, options).find((item) => item.id === 'moonshotai')!.current.id;
    const enabledGlobal = [group('moonshotai', { enabled: true }), group('moonshotai-cn')];
    const hasApiKey = (id: string) => id === 'moonshotai-cn';

    expect(current(enabledGlobal, { selectedProviderId: 'moonshotai-cn' })).toBe('moonshotai-cn');
    expect(current(enabledGlobal, { hasApiKey })).toBe('moonshotai');
    expect(current(PROVIDERS, { hasApiKey })).toBe('moonshotai-cn');
    expect(current(PROVIDERS)).toBe('moonshotai');
    expect(current(PROVIDERS, { preferredRegion: 'cn' })).toBe('moonshotai-cn');
  });

  it('marks and sorts a row as enabled when any region is', () => {
    const [first] = build([group('openai'), group('moonshotai'), group('moonshotai-cn', { enabled: true })]);
    expect(first).toMatchObject({ id: 'moonshotai', enabled: true });
  });

  it('leaves custom providers alone', () => {
    const list = build([group('moonshotai-cn', { builtin: false, name: 'Mine' })]);
    expect(list).toMatchObject([{ id: 'moonshotai-cn', name: 'Mine', regions: [] }]);
  });

  it('finds a row by the id of any region', () => {
    const item = build(PROVIDERS).find((entry) => entry.id === 'moonshotai')!;
    expect(matchesProviderQuery(item, 'moonshotai-cn')).toBe(true);
    expect(matchesProviderQuery(item, 'openai')).toBe(false);
  });
});
