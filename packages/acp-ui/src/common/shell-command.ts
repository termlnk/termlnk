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

/** An argv as a command line for the shell at `shellPath`, which decides the quoting rules. */
export function toShellCommandLine(shellPath: string, argv: readonly string[]): string {
  const shell = shellPath.split(/[\\/]/).pop()?.toLowerCase().replace(/\.exe$/, '') ?? '';
  if (shell === 'powershell' || shell === 'pwsh') {
    // The call operator runs a quoted path instead of printing it as a string.
    return `& ${argv.map((arg) => `'${arg.replace(/'/g, '\'\'')}'`).join(' ')}`;
  }
  if (shell === 'cmd') {
    return argv.map((arg) => (/[\s"&|<>^()]/.test(arg) ? `"${arg.replace(/"/g, '""')}"` : arg)).join(' ');
  }
  return argv.map((arg) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, '\'\\\'\'')}'`)).join(' ');
}
