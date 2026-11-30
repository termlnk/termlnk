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

import process from 'node:process';

// The dev server or launching terminal can go away while the app keeps running.
// Writes to the dead TTY/pipe then fail asynchronously and, unhandled, crash main.
const DETACHED_STREAM_CODES = new Set(['EIO', 'EPIPE', 'ERR_STREAM_DESTROYED']);

for (const stream of [process.stdout, process.stderr]) {
  stream.on('error', (err: NodeJS.ErrnoException) => {
    if (!DETACHED_STREAM_CODES.has(err.code ?? '')) {
      throw err;
    }
  });
}
