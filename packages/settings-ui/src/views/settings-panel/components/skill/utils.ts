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

import type { ISkillRepository } from '@termlnk/agent';

export function getSkillRepositoryForPath(skillPath: string, repositories: ISkillRepository[]): ISkillRepository | undefined {
  const normalizedPath = normalizePath(skillPath);

  return repositories.find((repository) => {
    const normalizedRepositoryPath = normalizePath(repository.localPath);
    return normalizedPath === normalizedRepositoryPath || normalizedPath.startsWith(`${normalizedRepositoryPath}/`);
  });
}

function normalizePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/\/+$/g, '');
}
