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

import type { Observable } from 'rxjs';
import type { IExtensionDescription } from '../models/extension-description';
import { createIdentifier } from '@termlnk/core';

export interface IExtensionCatalogEntry {
  readonly description: IExtensionDescription;
  readonly enabled: boolean;
}

export interface IExtensionCatalog {
  /** Identifies the main process instance; revisions only compare within one epoch. */
  readonly epoch: string;
  readonly revision: number;
  readonly extensions: ReadonlyArray<IExtensionCatalogEntry>;
}

export interface IExtensionInstallRequest {
  readonly extensionId: string;
  readonly npmPackage: string;
  readonly version: string;
}

/**
 * The installed and dev extensions of this device with their enabled flag, owned by main. Every
 * client reconciles its running extensions against `catalog$`; each mutation resolves with the
 * catalog that includes its effect.
 */
export interface IExtensionCatalogService {
  /** Replays the current catalog on subscribe. */
  readonly catalog$: Observable<IExtensionCatalog>;

  install(request: IExtensionInstallRequest): Promise<IExtensionCatalog>;

  /** Removes the extension (files, or the dev path) and drops its stored data. */
  uninstall(extensionId: string): Promise<IExtensionCatalog>;

  addDevExtension(path: string): Promise<IExtensionCatalog>;

  /** Forgets the dev path but keeps the files and stored data. */
  removeDevExtension(extensionId: string): Promise<IExtensionCatalog>;

  enable(extensionId: string): Promise<IExtensionCatalog>;

  disable(extensionId: string): Promise<IExtensionCatalog>;

  /** Re-reads the manifest from disk. */
  rescan(extensionId: string): Promise<IExtensionCatalog>;
}

export const IExtensionCatalogService = createIdentifier<IExtensionCatalogService>('extension.catalog-service');
