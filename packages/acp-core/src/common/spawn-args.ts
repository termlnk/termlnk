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

export interface ISpawnArgs {
  file: string;
  args: string[];
  shell: boolean;
}

/**
 * Node refuses to spawn `.cmd` / `.bat` files without a shell on Windows
 * (CVE-2024-27980), and npm installs every package bin as a `.cmd` shim there.
 * Those go through cmd.exe with each token quoted; everything else is spawned
 * directly.
 */
export function toSpawnArgs(command: readonly [string, ...string[]]): ISpawnArgs {
  const [file, ...args] = command;
  if (process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(file)) {
    return { file: quoteForCmd(file), args: args.map(quoteForCmd), shell: true };
  }
  return { file, args, shell: false };
}

function quoteForCmd(value: string): string {
  return /[\s"&|<>^()]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
