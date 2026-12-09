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
import type { PermissionGrant } from '../security/permission.service';
import { createIdentifier } from '@termlnk/core';

export interface IExtensionPermissionChange {
  readonly extensionId: string;
  readonly permission: ExtensionPermission;
  readonly decision: PermissionGrant;
}

/** Per-extension persistent data owned by the main process. */
export interface IExtensionDataService {
  readonly permissionChanged$: Observable<IExtensionPermissionChange>;

  getGlobalState(extensionId: string): Promise<Record<string, unknown>>;

  /** `undefined` removes the key. */
  setGlobalState(extensionId: string, key: string, value: unknown): Promise<void>;

  getSecret(extensionId: string, key: string): Promise<string | null>;
  storeSecret(extensionId: string, key: string, value: string): Promise<void>;
  deleteSecret(extensionId: string, key: string): Promise<void>;

  getPermissionDecisions(extensionId: string): Promise<Partial<Record<ExtensionPermission, PermissionGrant>>>;
  setPermissionDecision(extensionId: string, permission: ExtensionPermission, decision: PermissionGrant): Promise<void>;

  /** Drops global state, secrets and permission decisions, e.g. on uninstall. */
  clear(extensionId: string): Promise<void>;
}

export const IExtensionDataService = createIdentifier<IExtensionDataService>('extension.data-service');
