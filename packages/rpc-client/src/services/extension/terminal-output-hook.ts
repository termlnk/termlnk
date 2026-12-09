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

import type { IExtensionHookService } from '@termlnk/extension';
import type { ITerminalOutputChunk } from '@termlnk/terminal';
import type { MonoTypeOperatorFunction } from 'rxjs';
import { defer, tap } from 'rxjs';

/** Fires `terminal.output.didReceive` on the renderer, where the subscribing extensions run. */
export function notifyTerminalOutput(hookService: IExtensionHookService | null, sessionId: string): MonoTypeOperatorFunction<ITerminalOutputChunk> {
  return (source) => {
    if (!hookService) {
      return source;
    }

    return defer(() => {
      let decoder: TextDecoder | null = null;
      return source.pipe(tap((chunk) => {
        if (!hookService.hasListeners('terminal.output.didReceive')) {
          decoder = null;
          return;
        }
        decoder ??= new TextDecoder();
        hookService.notify('terminal.output.didReceive', { sessionId, chunk: decoder.decode(chunk.data, { stream: true }) });
      }));
    });
  };
}
