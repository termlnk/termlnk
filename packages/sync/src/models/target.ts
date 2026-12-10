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

import { isS3TargetComplete } from './s3-presets';

export type SyncProvider = 'webdav' | 's3';

export const S3_PRESETS = ['aws', 'r2', 'minio', 'oss', 'cos', 'b2', 'other'] as const;
export type S3Preset = (typeof S3_PRESETS)[number];

export interface IWebDAVSyncTarget {
  readonly provider: 'webdav';
  readonly url: string;
  readonly username: string;
  // Empty means no password.
  readonly password: string;
  readonly remoteDir: string;
}

// Which of endpoint / region / accountId / pathStyle apply depends on the preset (S3_PRESET_SPECS);
// the others are kept but ignored.
export interface IS3SyncTarget {
  readonly provider: 's3';
  readonly preset: S3Preset;
  readonly endpoint: string;
  readonly region: string;
  readonly accountId: string;
  readonly bucket: string;
  // Object key prefix the sync file lives under.
  readonly prefix: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly pathStyle: boolean;
}

export type ISyncTarget = IWebDAVSyncTarget | IS3SyncTarget;

export const DEFAULT_SYNC_REMOTE_DIR = '/termlnk';
export const DEFAULT_S3_PREFIX = 'termlnk';

export const DEFAULT_WEBDAV_SYNC_TARGET: IWebDAVSyncTarget = {
  provider: 'webdav',
  url: '',
  username: '',
  password: '',
  remoteDir: DEFAULT_SYNC_REMOTE_DIR,
};

export const DEFAULT_S3_SYNC_TARGET: IS3SyncTarget = {
  provider: 's3',
  preset: 'aws',
  endpoint: '',
  region: '',
  accountId: '',
  bucket: '',
  prefix: DEFAULT_S3_PREFIX,
  accessKeyId: '',
  secretAccessKey: '',
  pathStyle: false,
};

export function isSyncTargetComplete(target: ISyncTarget): boolean {
  if (target.provider === 's3') {
    return isS3TargetComplete(target);
  }
  return /^https?:\/\/[^/]/i.test(target.url.trim());
}
