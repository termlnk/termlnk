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

import { createIdentifier } from '@termlnk/core';

export interface IRegistryExtensionMetadata {
  id: string;
  displayName: string;
  description: string;
  publisher: { name: string };
  npmPackage: string;
  repository?: string;
  license?: string;
  categories: string[];
  keywords: string[];
  icon?: string;
  latestVersion: string;
  stats: { installs: number; rating: number };
}

export interface IRegistryVersionInfo {
  version: string;
  npmPackage: string;
  engines: { termlnk: string };
  extensionDependencies: string[];
  publishedAt: string;
  changelog?: string;
}

export interface IExtensionRegistryService {
  search(query: string, options?: { category?: string; limit?: number }): Promise<IRegistryExtensionMetadata[]>;

  getExtensionMetadata(extensionId: string): Promise<IRegistryExtensionMetadata | undefined>;

  getLatestCompatibleVersion(extensionId: string): Promise<IRegistryVersionInfo | undefined>;

  getFeatured(): Promise<IRegistryExtensionMetadata[]>;
}

export const IExtensionRegistryService = createIdentifier<IExtensionRegistryService>('extension.registry-service');
