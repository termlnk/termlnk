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

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocalFileBrowser } from '../hooks/use-local-file-browser';
import { useRefreshOnTrigger } from '../hooks/use-refresh-on-trigger';
import { LocalFilePane } from './LocalFilePane';
import { RemoteFilePane } from './RemoteFilePane';

interface IDualPaneLayoutProps {
  sessionId: string | null;
  hostId: string | null;
  onUpload: (localPaths: string[], remoteDir: string) => void;
  onDownload: (remotePaths: string[], localDir: string) => void;
  remoteRefreshTrigger: number;
  localRefreshTrigger: number;
}

export function DualPaneLayout({ sessionId, hostId, onUpload, onDownload, remoteRefreshTrigger, localRefreshTrigger }: IDualPaneLayoutProps) {
  const [splitRatio, setSplitRatio] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const localBrowser = useLocalFileBrowser();
  const localDir = localBrowser.currentPath;

  useRefreshOnTrigger(localRefreshTrigger, localBrowser.refresh);

  const handleDownload = useCallback((remotePaths: string[]) => {
    if (localDir) {
      onDownload(remotePaths, localDir);
    }
  }, [localDir, onDownload]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  // Attach global listeners only while dragging so an unmount mid-drag
  // cleans them up via the effect teardown instead of leaking forever.
  useEffect(() => {
    if (!isDragging) {
      return;
    }

    const onMouseMove = (ev: MouseEvent) => {
      if (!containerRef.current) {
        return;
      }
      const rect = containerRef.current.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const ratio = Math.min(80, Math.max(20, (x / rect.width) * 100));
      setSplitRatio(ratio);
    };

    const onMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    return () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
  }, [isDragging]);

  return (
    <div ref={containerRef} className="tm:flex tm:size-full tm:overflow-hidden">
      <div style={{ width: `${splitRatio}%` }} className="tm:h-full tm:overflow-hidden tm:border-r tm:border-divider">
        <LocalFilePane browser={localBrowser} onDownload={handleDownload} />
      </div>

      <div
        className="
          tm:relative tm:z-10 tm:-mx-1 tm:h-full tm:w-2 tm:shrink-0 tm:cursor-col-resize tm:transition-colors
          tm:hover:bg-track
        "
        onMouseDown={handleMouseDown}
      />

      <div style={{ width: `${100 - splitRatio}%` }} className="tm:h-full tm:overflow-hidden">
        <RemoteFilePane
          sessionId={sessionId}
          hostId={hostId}
          onUpload={onUpload}
          onDownload={handleDownload}
          refreshTrigger={remoteRefreshTrigger}
        />
      </div>
    </div>
  );
}
