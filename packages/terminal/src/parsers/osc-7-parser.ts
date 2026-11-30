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

/** OSC 7 working directory report (freedesktop). Format: ESC ] 7 ; file://hostname/path BEL */

export interface IOsc7Result {
  success: boolean;
  cwd?: string;
  hostname?: string;
  error?: string;
}

export function parseOsc7(data: string): IOsc7Result {
  const trimmed = data?.trim();

  if (!trimmed) {
    return { success: false, error: 'Empty OSC 7 data' };
  }

  if (trimmed.startsWith('file://')) {
    const withoutScheme = trimmed.slice(7);

    const slashIndex = withoutScheme.indexOf('/');
    if (slashIndex < 0) {
      return { success: false, error: 'Invalid file URL: missing path' };
    }

    const hostname = withoutScheme.slice(0, slashIndex);
    const rawPath = withoutScheme.slice(slashIndex);

    const cwd = decodeURIComponentSafe(rawPath);

    return {
      success: true,
      cwd,
      hostname: hostname || undefined,
    };
  }

  // Some implementations may just send a path directly
  if (trimmed.startsWith('/')) {
    return {
      success: true,
      cwd: trimmed,
    };
  }

  return { success: false, error: `Unknown OSC 7 format: ${trimmed}` };
}

function decodeURIComponentSafe(str: string): string {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}
