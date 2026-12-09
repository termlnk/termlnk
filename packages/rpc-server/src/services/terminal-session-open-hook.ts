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

import type { HookInputOf, IExtensionHookService } from '@termlnk/extension';

/** Runs `terminal.session.willOpen`; throws when an extension cancels the session. */
export async function confirmTerminalSessionOpen(
  hookService: IExtensionHookService | null | undefined,
  input: HookInputOf<'terminal.session.willOpen'>
): Promise<void> {
  if (!hookService?.hasListeners('terminal.session.willOpen')) {
    return;
  }
  const output = await hookService.intercept('terminal.session.willOpen', input, {});
  if (output.cancel === true) {
    throw new Error(`Opening "${input.title}" was cancelled by an extension`);
  }
}
