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

import type { IPath } from '@termlnk/core';

const PATH_CHAR_RE = /[^\s"'`<>|;,*?&!│┃]/;
const LINE_SUFFIX_RE = /(?::\d+(?::\d+)?|\(\d+\)?)$/;
const TRAILING_PUNCTUATION_RE = /[.,:]+$/;
const URL_RE = /^[a-z][\w+.-]*:\/\//i;
const WINDOWS_DRIVE_RE = /^[a-z]:[\\/]/i;
const ASSIGNMENT_RE = /^[\w-]+=(?=.)/;
const REMOTE_PREFIX_RE = /^[^/\\:]+:(?=[/~])/;
const FILE_NAME_RE = /^\.?[^./\\][^/\\]*\.[a-z]\w*$|^\.[a-z][\w.-]*$/i;
const BRACKETS: readonly (readonly [string, string])[] = [['(', ')'], ['[', ']'], ['{', '}']];

/** The path-like token at `offset`, without any `:line:column` suffix. */
export function findPathAt(text: string, offset: number): string | null {
  if (offset < 0 || offset >= text.length || !PATH_CHAR_RE.test(text[offset])) {
    return null;
  }
  let start = offset;
  while (start > 0 && PATH_CHAR_RE.test(text[start - 1])) {
    start--;
  }
  let end = offset + 1;
  while (end < text.length && PATH_CHAR_RE.test(text[end])) {
    end++;
  }

  let token = text.slice(start, end);
  if (URL_RE.test(token)) {
    return null;
  }
  token = trimUnbalancedBrackets(token.replace(TRAILING_PUNCTUATION_RE, ''));
  token = token.replace(LINE_SUFFIX_RE, '').replace(ASSIGNMENT_RE, '');
  if (!WINDOWS_DRIVE_RE.test(token)) {
    token = token.replace(REMOTE_PREFIX_RE, '');
  }

  const hasSeparator = /[/\\]/.test(token) && /[^/\\]/.test(token);
  return hasSeparator || FILE_NAME_RE.test(token) ? token : null;
}

export interface IPathResolution {
  api: IPath;
  cwd: string;
  /** Expands a leading `~`; without it such paths are kept as written. */
  home?: string;
}

/** Absolute form of `path`, or null when it is relative and the working directory is unknown. */
export function resolvePath(path: string, { api, cwd, home }: IPathResolution): string | null {
  if (path === '~' || path.startsWith('~/')) {
    return home ? api.join(home, path.slice(1)) : path;
  }
  if (api.isAbsolute(path)) {
    return api.normalize(path);
  }
  return cwd ? api.join(cwd, path) : null;
}

function trimUnbalancedBrackets(token: string): string {
  let result = token;
  for (const [open, close] of BRACKETS) {
    if (result.startsWith(open) && !hasBalanced(result, open, close)) {
      result = result.slice(1);
    }
    if (result.endsWith(close) && !hasBalanced(result, open, close)) {
      result = result.slice(0, -1);
    }
    if (result.startsWith(open) && result.endsWith(close)) {
      result = result.slice(1, -1);
    }
  }
  return result;
}

function hasBalanced(text: string, open: string, close: string): boolean {
  return text.split(open).length === text.split(close).length;
}
