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

import type { INetworkConfigService } from '@termlnk/network';
import type { IHost } from '@termlnk/terminal';

/** A host-level proxy wins; otherwise the enabled global proxy applies. */
export async function resolveHostWithProxy(host: IHost, networkConfigService: INetworkConfigService): Promise<IHost> {
  if (host.proxy?.enabled) {
    return host;
  }
  const globalProxy = await networkConfigService.get('proxy');
  if (!globalProxy.enabled) {
    return host;
  }
  return { ...host, proxy: globalProxy };
}
