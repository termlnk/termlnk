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

import type { IRegistryExtensionMetadata } from '@termlnk/extension';
import { createIdentifier, Disposable } from '@termlnk/core';
import { IRPCClientService } from '../rpc-client.service';

export interface IExtensionManagementService {
  readExtensionFile(extensionId: string, filePath: string): Promise<string>;
  showOpenDirectoryDialog(title?: string): Promise<{ canceled: boolean; path: string | null }>;
  searchRegistry(query: string, options?: { category?: string; limit?: number }): Promise<IRegistryExtensionMetadata[]>;
  getRegistryMetadata(extensionId: string): Promise<IRegistryExtensionMetadata | undefined>;
  getRegistryFeatured(): Promise<IRegistryExtensionMetadata[]>;
}

export const IExtensionManagementService = createIdentifier<IExtensionManagementService>('rpc-client.extension-management-service');

export class ExtensionManagementService extends Disposable implements IExtensionManagementService {
  constructor(
    @IRPCClientService private readonly _rpcClientService: IRPCClientService
  ) {
    super();
  }

  private get _client() {
    return this._rpcClientService.getClient().extension;
  }

  async readExtensionFile(extensionId: string, filePath: string): Promise<string> {
    return this._client.readExtensionFile.query({ extensionId, filePath });
  }

  async showOpenDirectoryDialog(title?: string): Promise<{ canceled: boolean; path: string | null }> {
    return this._client.showOpenDirectoryDialog.mutate(title ? { title } : undefined);
  }

  async searchRegistry(query: string, options?: { category?: string; limit?: number }): Promise<IRegistryExtensionMetadata[]> {
    return this._client.searchRegistry.query({ query, ...options }) as Promise<IRegistryExtensionMetadata[]>;
  }

  async getRegistryMetadata(extensionId: string): Promise<IRegistryExtensionMetadata | undefined> {
    return this._client.getRegistryMetadata.query(extensionId) as Promise<IRegistryExtensionMetadata | undefined>;
  }

  async getRegistryFeatured(): Promise<IRegistryExtensionMetadata[]> {
    return this._client.getRegistryFeatured.query() as Promise<IRegistryExtensionMetadata[]>;
  }
}
