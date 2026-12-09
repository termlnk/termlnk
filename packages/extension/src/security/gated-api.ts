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

import type { ExtensionPermission } from '../manifest/extension-manifest';
import type { IPermissionService } from './permission.service';

/** Methods absent from the manifest are passed through untouched. */
export type PermissionManifest<T extends object> = {
  readonly [K in keyof T]?: ExtensionPermission | ReadonlyArray<ExtensionPermission>;
};

/**
 * Wraps `target` in a Proxy that checks `permissionService.require(...)` before each declared
 * method. The check is synchronous so sync members (e.g. `register(): IDisposable`) keep their shape.
 */
export function createGatedAPI<T extends object>(
  target: T,
  manifest: PermissionManifest<T>,
  permissionService: IPermissionService,
  extensionId: string
): T {
  return new Proxy(target, {
    get(obj, prop, receiver): unknown {
      const raw = Reflect.get(obj, prop, receiver);
      const required = manifest[prop as keyof T];
      if (!required || typeof raw !== 'function') {
        return raw;
      }

      return function gated(this: unknown, ...args: unknown[]): unknown {
        permissionService.require(extensionId, required);
        return (raw as (...a: unknown[]) => unknown).apply(obj, args);
      };
    },
  });
}
