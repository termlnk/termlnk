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

import type { RefObject } from 'react';
import { cn } from '@termlnk/design';
import { useState } from 'react';
import { BrowserFavicon } from './BrowserFavicon';

export interface IBrowserAddressBarProps {
  tabId: string;
  url: string;
  favicon?: string;
  loading: boolean;
  placeholder: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onSubmit: (value: string) => void;
}

interface IUrlParts {
  scheme: string;
  host: string;
  rest: string;
}

function splitUrl(url: string): IUrlParts | null {
  try {
    const parsed = new URL(url);
    if (!parsed.host) {
      return null;
    }
    const scheme = `${parsed.protocol}//`;
    const host = parsed.host;
    if (!url.startsWith(scheme + host)) {
      return null;
    }
    return { scheme, host, rest: url.slice(scheme.length + host.length) };
  } catch {
    return null;
  }
}

export function BrowserAddressBar({
  tabId,
  url,
  favicon,
  loading,
  placeholder,
  inputRef,
  onSubmit,
}: IBrowserAddressBarProps) {
  const [address, setAddress] = useState(url);
  const [editing, setEditing] = useState(false);

  // Reset the draft whenever the committed URL or the active tab changes.
  const source = `${tabId}\n${url}`;
  const [syncedSource, setSyncedSource] = useState(source);
  if (source !== syncedSource) {
    setSyncedSource(source);
    setAddress(url);
  }

  // Unfocused, the committed URL is rendered with a dimmed scheme and path.
  const parts = !editing && address === url ? splitUrl(url) : null;

  return (
    <form
      className={cn(
        `
          tm:flex tm:h-7 tm:min-w-0 tm:flex-1 tm:items-center tm:gap-1.5 tm:rounded-lg tm:border tm:px-2
          tm:transition-colors
        `,
        {
          'tm:border-blue tm:bg-black': editing,
          'tm:border-transparent tm:bg-one-bg tm:hover:bg-one-bg2': !editing,
        }
      )}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(address);
      }}
    >
      <BrowserFavicon favicon={favicon} loading={loading} />
      <div className="tm:relative tm:flex tm:h-full tm:min-w-0 tm:flex-1 tm:items-center">
        <input
          ref={inputRef}
          value={address}
          spellCheck={false}
          onChange={(e) => setAddress(e.target.value)}
          onFocus={(e) => {
            setEditing(true);
            e.currentTarget.select();
          }}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setAddress(url);
            }
          }}
          className={cn(
            `
              tm:size-full tm:bg-transparent tm:text-xs tm:text-white tm:outline-none
              tm:placeholder:text-grey-fg
            `,
            {
              'tm:text-transparent': parts !== null,
            }
          )}
          placeholder={placeholder}
        />
        {parts && (
          <span
            aria-hidden
            className="tm:pointer-events-none tm:absolute tm:inset-0 tm:flex tm:items-center tm:text-xs"
          >
            <span className="tm:truncate">
              <span className="tm:text-grey-fg">{parts.scheme}</span>
              <span className="tm:text-white">{parts.host}</span>
              <span className="tm:text-light-grey">{parts.rest}</span>
            </span>
          </span>
        )}
      </div>
    </form>
  );
}
