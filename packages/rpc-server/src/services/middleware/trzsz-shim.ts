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

/**
 * trzsz detects Node via `require.resolve("fs")`, which fails in Vite's ESM bundle (`require`
 * missing or TDZ-shadowed), making it fall back to browser APIs. Loading via createRequire fixes it.
 */
import { createRequire } from 'node:module';

const _require = createRequire(import.meta.url);
const _trzsz = _require('trzsz');

export const TrzszFilter: typeof import('trzsz').TrzszFilter = _trzsz.TrzszFilter;
