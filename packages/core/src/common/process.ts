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

import type { INodeProcess } from './platform';
import { isMacintosh, isWindows } from './platform';

let safeProcess: Pick<INodeProcess, 'platform' | 'env' | 'cwd'>;
declare const process: INodeProcess;

if (typeof process !== 'undefined' && typeof process?.versions?.node === 'string') {
  safeProcess = {
    get platform() { return process.platform; },
    get env() { return process.env; },
    cwd() { return process.cwd(); },
  };
} else {
  // Web: env and cwd are stubbed.
  safeProcess = {
    get platform() { return isWindows ? 'win32' : isMacintosh ? 'darwin' : 'linux'; },
    get env() { return {}; },
    cwd() { return '/'; },
  };
}

export const cwd = safeProcess.cwd;
export const env = safeProcess.env;
export const platform = safeProcess.platform;
