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

export interface INetworkProxyConfig {
  enabled: boolean;
  type: 'socks5' | 'http';
  host: string;
  port: number;
  username: string;
  password: string;
}

/** Persisted sub-keys of NETWORK_PLUGIN_CONFIG_KEY. */
export interface INetworkConfigFields {
  proxy: INetworkProxyConfig;
}

export type NetworkConfigField = keyof INetworkConfigFields;

function normalizeProxyConfig(value: Partial<INetworkProxyConfig> | null): INetworkProxyConfig {
  const port = Number.parseInt(String(value?.port ?? 1080), 10);
  return {
    enabled: typeof value?.enabled === 'boolean' ? value.enabled : false,
    type: value?.type === 'http' ? 'http' : 'socks5',
    host: typeof value?.host === 'string' ? value.host : '127.0.0.1',
    port: Number.isNaN(port) ? 0 : Math.max(0, Math.min(65535, port)),
    username: typeof value?.username === 'string' ? value.username : '',
    password: typeof value?.password === 'string' ? value.password : '',
  };
}

type FieldNormalizers = { [K in NetworkConfigField]: (value: never) => INetworkConfigFields[K] };

const NETWORK_CONFIG_NORMALIZERS: FieldNormalizers = {
  proxy: normalizeProxyConfig,
};

export function normalizeNetworkConfigField<K extends NetworkConfigField>(field: K, value: unknown): INetworkConfigFields[K] {
  const normalize = NETWORK_CONFIG_NORMALIZERS[field] as (value: unknown) => INetworkConfigFields[K];
  return normalize(value && typeof value === 'object' ? value : null);
}

export const DEFAULT_NETWORK_CONFIG: Readonly<INetworkConfigFields> = {
  proxy: normalizeNetworkConfigField('proxy', null),
};
