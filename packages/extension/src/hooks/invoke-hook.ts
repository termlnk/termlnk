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

import type { HookInputOf, HookOutputOf } from './hook-contracts';
import type { ExtensionHookName } from './hook-names';

/**
 * Re-declared here so host business code can call `invokeHook(...)` without
 * importing `@termlnk/extension-ui` (which would invert the dep direction).
 */
export interface IHookInvokable {
  invoke<TInput, TOutput>(
    hookId: string,
    input: TInput,
    output: TOutput,
  ): Promise<TOutput>;
}

export function invokeHook<T extends ExtensionHookName>(
  hookService: IHookInvokable,
  name: T,
  input: HookInputOf<T>,
  initialOutput: HookOutputOf<T>
): Promise<HookOutputOf<T>> {
  return hookService.invoke<HookInputOf<T>, HookOutputOf<T>>(name, input, initialOutput);
}
