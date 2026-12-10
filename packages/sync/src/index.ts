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

export type { IS3SyncConfig, ISyncPluginConfig, IWebDAVSyncConfig } from './controllers/config.schema';
export { SYNC_PLUGIN_CONFIG_KEY } from './controllers/config.schema';
export { isS3TargetComplete, resolveS3Endpoint, S3_PRESET_SPECS } from './models/s3-presets';
export type { IS3PresetSpec, IS3ResolvedEndpoint, S3ConditionalWrites, S3PresetField } from './models/s3-presets';
export type { ISyncError, ISyncState, SyncErrorCode } from './models/state';
export { SyncStatus } from './models/state';
export { DEFAULT_S3_PREFIX, DEFAULT_S3_SYNC_TARGET, DEFAULT_SYNC_REMOTE_DIR, DEFAULT_WEBDAV_SYNC_TARGET, isSyncTargetComplete, S3_PRESETS } from './models/target';
export type { IS3SyncTarget, ISyncTarget, IWebDAVSyncTarget, S3Preset, SyncProvider } from './models/target';
export { SYNC_PLUGIN_NAME, SyncPlugin } from './plugin';
export { ISyncService } from './services/sync.service';
export type { ISyncSettings, ISyncSettingsInput, ISyncTestResult } from './services/sync.service';
