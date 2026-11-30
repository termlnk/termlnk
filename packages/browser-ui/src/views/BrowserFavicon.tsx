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

import { cn } from '@termlnk/design';
import { Globe, Loader2 } from 'lucide-react';
import { useState } from 'react';

export interface IBrowserFaviconProps {
  favicon?: string;
  loading: boolean;
  className?: string;
}

export function BrowserFavicon({ favicon, loading, className }: IBrowserFaviconProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  return (
    <span className={cn('tm:flex tm:size-4 tm:shrink-0 tm:items-center tm:justify-center', className)}>
      {loading
        ? <Loader2 size={14} strokeWidth={1.5} className="tm:animate-spin tm:text-light-grey" />
        : favicon && favicon !== failedSrc
          ? (
            <img
              src={favicon}
              alt=""
              draggable={false}
              className="tm:size-3.5 tm:rounded-xs tm:object-contain"
              onError={() => setFailedSrc(favicon)}
            />
          )
          : <Globe size={14} strokeWidth={1.5} className="tm:text-light-grey" />}
    </span>
  );
}
