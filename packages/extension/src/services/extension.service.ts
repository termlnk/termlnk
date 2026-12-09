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
import type { ExtensionPermission } from '../manifest/extension-manifest';
import type { IExtensionDescription } from '../models/extension-description';
import type { PermissionGrant } from '../security/permission.service';
import { createIdentifier } from '@termlnk/core';

export interface IExtensionChangeEvent {
  extensionId: string;
  kind: 'installed' | 'activated' | 'deactivated' | 'uninstalled' | 'enabled' | 'disabled';
}

export interface IExtensionService {
  initialize(): Promise<void>;

  activateByEvent(event: string): Promise<void>;

  getExtensions(): IExtensionDescription[];

  getExtension(extensionId: string): IExtensionDescription | undefined;

  enableExtension(extensionId: string): Promise<void>;

  disableExtension(extensionId: string): Promise<void>;

  uninstallExtension(extensionId: string): Promise<void>;

  loadLocalExtension(path: string): Promise<void>;

  installRemoteExtension(input: { extensionId: string; npmPackage: string; version: string }): Promise<void>;

  /** Does not delete files. */
  removeLocalExtension(extensionId: string): Promise<void>;

  reloadExtension(extensionId: string): Promise<void>;

  /** Persists the user's decision for a declared permission; takes effect immediately. */
  setPermission(extensionId: string, permission: ExtensionPermission, decision: PermissionGrant): Promise<void>;

  readonly onChange$: Observable<IExtensionChangeEvent>;
}

export const IExtensionService = createIdentifier<IExtensionService>('extension.service');
