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

import { S3_PRESETS } from '@termlnk/sync';
import { z } from 'zod';

export const syncTargetSchema = z.discriminatedUnion('provider', [
  z.object({
    provider: z.literal('webdav'),
    url: z.string(),
    username: z.string(),
    password: z.string(),
    remoteDir: z.string(),
  }),
  z.object({
    provider: z.literal('s3'),
    preset: z.enum(S3_PRESETS),
    endpoint: z.string(),
    region: z.string(),
    accountId: z.string(),
    bucket: z.string(),
    prefix: z.string(),
    accessKeyId: z.string(),
    secretAccessKey: z.string(),
    pathStyle: z.boolean(),
  }),
]);

export const syncSettingsInputSchema = z.object({
  target: syncTargetSchema,
  passphrase: z.string().optional(),
});

export const syncEnabledSchema = z.object({
  enabled: z.boolean(),
});
