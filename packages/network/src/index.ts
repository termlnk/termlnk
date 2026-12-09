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

export { DEFAULT_NETWORK_CONFIG, normalizeNetworkConfigField } from './config/network-config';
export type { INetworkConfigFields, INetworkProxyConfig, NetworkConfigField } from './config/network-config';
export type { INetworkConfig } from './controllers/config.schema';
export { NETWORK_PLUGIN_CONFIG_KEY } from './controllers/config.schema';
export { NetworkPlugin } from './plugin';
export { DefaultFetchProvider, IFetchProvider } from './services/http/fetch-provider/fetch-provider.service';
export { HTTPService } from './services/http/http.service';
export type { IPostRequestParams, IRequestParams } from './services/http/http.service';
export { FetchHTTPImplementation } from './services/http/implementations/fetch';
export { IHTTPImplementation } from './services/http/implementations/implementation';
export { HTTPResponse, HTTPResponseError } from './services/http/response';
export { INetworkConfigService } from './services/network-config.service';
