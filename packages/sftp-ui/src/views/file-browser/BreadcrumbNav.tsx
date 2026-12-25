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
import { cn } from '@termlnk/design';
import { ChevronRight, Home } from 'lucide-react';

interface IBreadcrumbNavProps {
  path: string;
  pathApi: IPath;
  onNavigate: (path: string) => void;
}

export function BreadcrumbNav({ path, pathApi, onNavigate }: IBreadcrumbNavProps) {
  const { root: parsedRoot } = pathApi.parse(path);
  const root = parsedRoot || pathApi.sep;
  const parts = path.slice(parsedRoot.length).split(pathApi.sep).filter(Boolean);

  return (
    <div className="tm:flex tm:items-center tm:gap-0.5 tm:overflow-hidden tm:text-small tm:text-fg-muted">
      <button
        type="button"
        className="
          tm:flex tm:shrink-0 tm:items-center tm:rounded-sm tm:p-1
          tm:hover:bg-hover
        "
        onClick={() => onNavigate(root)}
      >
        <Home size={14} />
      </button>

      {parts.map((part, index) => {
        const fullPath = pathApi.join(root, ...parts.slice(0, index + 1));
        const isLast = index === parts.length - 1;

        return (
          <div key={fullPath} className="tm:flex tm:min-w-0 tm:items-center tm:gap-0.5">
            <ChevronRight size={12} className="tm:shrink-0 tm:text-fg-subtle" />
            <button
              type="button"
              className={cn('tm:truncate tm:rounded-sm tm:px-1 tm:py-0.5', {
                'tm:font-medium tm:text-fg': isLast,
                'tm:hover:bg-hover tm:hover:text-fg': !isLast,
              })}
              onClick={() => !isLast && onNavigate(fullPath)}
              disabled={isLast}
            >
              {part}
            </button>
          </div>
        );
      })}
    </div>
  );
}
