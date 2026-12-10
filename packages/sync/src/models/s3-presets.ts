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

import type { IS3SyncTarget, S3Preset } from './target';

export type S3PresetField = 'endpoint' | 'region' | 'accountId' | 'pathStyle';

// How a service treats If-Match / If-None-Match on PutObject. Only `supported` gets the headers:
// `rejected` services fail the request with 501, `ignored` ones overwrite anyway.
export type S3ConditionalWrites = 'supported' | 'rejected' | 'ignored';

export interface IS3PresetSpec {
  // Fields the user fills in; everything else is derived.
  readonly fields: readonly S3PresetField[];
  readonly defaultRegion: string;
  readonly defaultPathStyle: boolean;
  readonly conditionalWrites: S3ConditionalWrites;
  // Endpoint of presets without an `endpoint` field.
  readonly endpoint?: (region: string, accountId: string) => string;
}

export const S3_PRESET_SPECS: Readonly<Record<S3Preset, IS3PresetSpec>> = {
  aws: {
    fields: ['region'],
    defaultRegion: 'us-east-1',
    defaultPathStyle: false,
    conditionalWrites: 'supported',
    endpoint: (region) => `https://s3.${region}.amazonaws.com`,
  },
  r2: {
    fields: ['accountId'],
    defaultRegion: 'auto',
    defaultPathStyle: false,
    conditionalWrites: 'supported',
    endpoint: (_region, accountId) => `https://${accountId}.r2.cloudflarestorage.com`,
  },
  minio: {
    fields: ['endpoint', 'pathStyle'],
    defaultRegion: 'us-east-1',
    defaultPathStyle: true,
    conditionalWrites: 'supported',
  },
  oss: {
    fields: ['region'],
    defaultRegion: 'cn-hangzhou',
    defaultPathStyle: false,
    conditionalWrites: 'rejected',
    endpoint: (region) => `https://s3.oss-${region}.aliyuncs.com`,
  },
  cos: {
    fields: ['region'],
    defaultRegion: 'ap-guangzhou',
    defaultPathStyle: false,
    conditionalWrites: 'ignored',
    endpoint: (region) => `https://cos.${region}.myqcloud.com`,
  },
  b2: {
    fields: ['region'],
    defaultRegion: 'us-west-004',
    defaultPathStyle: false,
    conditionalWrites: 'rejected',
    endpoint: (region) => `https://s3.${region}.backblazeb2.com`,
  },
  other: {
    fields: ['endpoint', 'region', 'pathStyle'],
    defaultRegion: 'us-east-1',
    defaultPathStyle: false,
    conditionalWrites: 'supported',
  },
};

export interface IS3ResolvedEndpoint {
  // Origin without a trailing slash, e.g. https://s3.us-east-1.amazonaws.com
  readonly endpoint: string;
  readonly region: string;
  readonly pathStyle: boolean;
}

export function resolveS3Endpoint(target: IS3SyncTarget): IS3ResolvedEndpoint {
  const spec = S3_PRESET_SPECS[target.preset];
  const region = (spec.fields.includes('region') ? target.region.trim() : '') || spec.defaultRegion;
  const endpoint = spec.endpoint
    ? spec.endpoint(region, target.accountId.trim())
    : target.endpoint.trim().replace(/\/+$/, '');
  return {
    endpoint,
    region,
    pathStyle: spec.fields.includes('pathStyle') ? target.pathStyle : spec.defaultPathStyle,
  };
}

export function isS3TargetComplete(target: IS3SyncTarget): boolean {
  const spec = S3_PRESET_SPECS[target.preset];
  if (!target.bucket.trim() || !target.accessKeyId.trim() || !target.secretAccessKey) {
    return false;
  }
  if (spec.fields.includes('accountId') && !target.accountId.trim()) {
    return false;
  }
  return !spec.fields.includes('endpoint') || /^https?:\/\/[^/]/i.test(target.endpoint.trim());
}
