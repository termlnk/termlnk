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

import type { Nullable } from '@termlnk/core';
import { createIdentifier, isWindows, posix, win32 } from '@termlnk/core';
import { IRPCClientService } from '@termlnk/rpc-client';
import { resolvePath } from '../../utils/path-detection';

const LOCAL_LOOKUP_TIMEOUT_MS = 300;

interface ILocalFsClient {
  getHomePath: { query: () => Promise<string> };
  exists: { query: (path: string) => Promise<boolean> };
}

export interface ITerminalPathResolverService {
  /**
   * Absolute path for text found in a session's output, or null when it does not name a file.
   * Remote paths are not checked for existence, so bare file names are rejected there.
   */
  resolve(sessionType: string, text: string, cwd: string): Promise<Nullable<string>>;
}
export const ITerminalPathResolverService = createIdentifier<ITerminalPathResolverService>('terminal-ui.terminal-path-resolver-service');

export class TerminalPathResolverService implements ITerminalPathResolverService {
  constructor(
    @IRPCClientService private readonly _rpcClientService: IRPCClientService
  ) {}

  async resolve(sessionType: string, text: string, cwd: string): Promise<Nullable<string>> {
    if (sessionType === 'local') {
      // A stalled network mount must not hold back the menu.
      const timeout = new Promise<null>((resolve) => setTimeout(resolve, LOCAL_LOOKUP_TIMEOUT_MS, null));
      return Promise.race([this._resolveLocal(text, cwd).catch(() => null), timeout]);
    }
    return text.includes('/') ? resolvePath(text, { api: posix, cwd }) : null;
  }

  private async _resolveLocal(text: string, cwd: string): Promise<Nullable<string>> {
    // The localFs router is merged at runtime, so the client type does not know it.
    const localFs = (this._rpcClientService.getClient() as unknown as { localFs: ILocalFsClient }).localFs;
    const home = text.startsWith('~') ? await localFs.getHomePath.query() : undefined;
    const path = resolvePath(text, { api: isWindows ? win32 : posix, cwd, home });
    return path && await localFs.exists.query(path) ? path : null;
  }
}
