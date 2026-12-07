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

import { z } from 'zod';

export const syncSettingsInputSchema = z.object({
  url: z.string(),
  username: z.string(),
  password: z.string().optional(),
  remoteDir: z.string(),
});

export const syncEnabledSchema = z.object({
  enabled: z.boolean(),
});

export const syncPassphraseSchema = z.object({
  passphrase: z.string().min(1),
});

export const syncEncryptionSchema = z.object({
  passphrase: z.string().min(1).nullable(),
});
