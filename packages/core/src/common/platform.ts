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

let _isWindows = false;
let _isMacintosh = false;
let _isLinux = false;

export interface IProcessEnvironment {
  [key: string]: string | undefined;
}

/**
 * Minimal shape of node's `process`, declared locally so this module also compiles for the web.
 */
export interface INodeProcess {
  platform: string;
  arch: string;
  env: IProcessEnvironment;
  versions?: {
    node?: string;
    electron?: string;
    chrome?: string;
  };
  type?: string;
  cwd: () => string;
}

declare const process: INodeProcess;
declare const navigator: { userAgent: string };

if (typeof process !== 'undefined' && typeof process?.versions?.node === 'string') {
  _isWindows = (process.platform === 'win32');
  _isMacintosh = (process.platform === 'darwin');
  _isLinux = (process.platform === 'linux');
} else if (typeof navigator === 'object') {
  const userAgent = navigator.userAgent;
  _isWindows = userAgent.includes('Windows');
  _isMacintosh = userAgent.includes('Macintosh');
  _isLinux = userAgent.includes('Linux');
} else {
  console.error('Unable to resolve platform.');
}

export enum Platform {
  Web,
  Mac,
  Linux,
  Windows,
}
export type PlatformName = 'Web' | 'Windows' | 'Mac' | 'Linux';

export function PlatformToString(platform: Platform): PlatformName {
  switch (platform) {
    case Platform.Web: return 'Web';
    case Platform.Mac: return 'Mac';
    case Platform.Linux: return 'Linux';
    case Platform.Windows: return 'Windows';
  }
}

let _platform: Platform = Platform.Web;
if (_isMacintosh) {
  _platform = Platform.Mac;
} else if (_isWindows) {
  _platform = Platform.Windows;
} else if (_isLinux) {
  _platform = Platform.Linux;
}

export const isWindows = _isWindows;
export const isMacintosh = _isMacintosh;
export const isLinux = _isLinux;
export const platform = _platform;
