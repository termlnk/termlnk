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

import fs from 'fs';
import { isWindows } from '@termlnk/core';

export interface IStats {

  // For symlinks this is the target's stats, unless the link is dangling.
  stat: fs.Stats;

  symbolicLink?: { dangling: boolean };
}

/** For a symlink, stats the target; a missing target yields `symbolicLink.dangling: true`. */
export async function stat(path: string): Promise<IStats> {
  let lstats: fs.Stats | undefined;
  try {
    lstats = await fs.promises.lstat(path);

    if (!lstats.isSymbolicLink()) {
      return { stat: lstats };
    }
  } catch {
    /* ignore - use stat() instead */
  }

  try {
    const stats = await fs.promises.stat(path);

    return { stat: stats, symbolicLink: lstats?.isSymbolicLink() ? { dangling: false } : undefined };
  } catch (error: any) {
    if (error.code === 'ENOENT' && lstats) {
      return { stat: lstats, symbolicLink: { dangling: true } };
    }

    // Windows: workaround a node.js bug where reparse points
    // are not supported (https://github.com/nodejs/node/issues/36790)
    if (isWindows && error.code === 'EACCES') {
      try {
        const stats = await fs.promises.stat(await fs.promises.readlink(path));

        return { stat: stats, symbolicLink: { dangling: false } };
      } catch (error: any) {
        if (error.code === 'ENOENT' && lstats) {
          return { stat: lstats, symbolicLink: { dangling: true } };
        }

        throw error;
      }
    }

    throw error;
  }
}

/** Follows symlinks; returns `false` for a dangling symlink. */
export async function existsFile(path: string): Promise<boolean> {
  try {
    const stats = await stat(path);

    return stats.stat.isFile() && stats.symbolicLink?.dangling !== true;
  } catch {
    // Ignore, path might not exist
  }

  return false;
}

/** Follows symlinks; returns `false` for a dangling symlink. */
export async function existsDirectory(path: string): Promise<boolean> {
  try {
    const stats = await stat(path);

    return stats.stat.isDirectory() && stats.symbolicLink?.dangling !== true;
  } catch {
    // Ignore, path might not exist
  }

  return false;
}
