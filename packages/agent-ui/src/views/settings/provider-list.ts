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

import type { IProviderFamily, IProviderGroup, ProviderRegion } from '@termlnk/agent';
import { compareProviders, getProviderFamily } from '@termlnk/agent';

export interface IProviderRegionOption {
  region: ProviderRegion;
  provider: IProviderGroup;
}

export interface IProviderListItem {
  id: string;
  name: string;
  enabled: boolean;
  /** The provider this row opens and whose model counts it shows. */
  current: IProviderGroup;
  /** Empty unless the service is offered in several regions. */
  regions: IProviderRegionOption[];
}

interface IBuildProviderListOptions {
  selectedProviderId: string | null;
  preferredRegion: ProviderRegion;
  hasApiKey: (providerId: string) => boolean;
}

function pickRegion(regions: IProviderRegionOption[], options: IBuildProviderListOptions): IProviderGroup {
  const { selectedProviderId, preferredRegion, hasApiKey } = options;
  const match = regions.find(({ provider }) => provider.id === selectedProviderId)
    ?? regions.find(({ provider }) => provider.enabled)
    ?? regions.find(({ provider }) => hasApiKey(provider.id))
    ?? regions.find(({ region }) => region === preferredRegion)
    ?? regions[0];
  return match.provider;
}

/** Merges the regional variants of a service into one row; every region keeps its own provider and settings. */
export function buildProviderList(providers: IProviderGroup[], options: IBuildProviderListOptions): IProviderListItem[] {
  const builtinById = new Map(providers.filter((provider) => provider.builtin).map((provider) => [provider.id, provider]));
  const items = new Map<string, IProviderListItem>();

  for (const provider of providers) {
    const family: IProviderFamily | undefined = provider.builtin ? getProviderFamily(provider.id) : undefined;
    if (!family) {
      items.set(provider.id, { id: provider.id, name: provider.name, enabled: provider.enabled, current: provider, regions: [] });
      continue;
    }
    if (items.has(family.id)) {
      continue;
    }
    const regions = family.regions.flatMap(({ region, providerId }) => {
      const variant = builtinById.get(providerId);
      return variant ? [{ region, provider: variant }] : [];
    });
    items.set(family.id, {
      id: family.id,
      name: family.name,
      enabled: regions.some((entry) => entry.provider.enabled),
      current: pickRegion(regions, options),
      regions,
    });
  }

  return [...items.values()].sort((a, b) => {
    if (a.enabled !== b.enabled) {
      return a.enabled ? -1 : 1;
    }
    return compareProviders(a, b);
  });
}

export function matchesProviderQuery(item: IProviderListItem, query: string): boolean {
  const { id, name, current, regions } = item;
  return [id, name, current.id, ...regions.flatMap(({ provider }) => [provider.id, provider.name])]
    .some((text) => text.toLowerCase().includes(query));
}
