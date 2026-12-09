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

import type { DependencyOverride } from '@termlnk/core';
import type { ExtensionPermission } from '../manifest/extension-manifest';
import type { PermissionGrant } from '../security/permission.service';

export const EXTENSION_PLUGIN_CONFIG_KEY = 'extension.config';

export interface IExtensionStateData {
  disabled: string[];
}

export interface IExtensionConfig {
  override?: DependencyOverride;
  extensionState?: IExtensionStateData;
  /** Local filesystem paths of unpacked dev extensions; device-specific, so the field never syncs. */
  devPaths?: string[];
  globalState?: Record<string, Record<string, unknown>>;
  /** Values are `ISecretCipherService` ciphertext bound to this device, so the field never syncs. */
  secrets?: Record<string, Record<string, string>>;
  permissionDecisions?: Record<string, Partial<Record<ExtensionPermission, PermissionGrant>>>;
}

export const defaultPluginConfig: IExtensionConfig = {};
