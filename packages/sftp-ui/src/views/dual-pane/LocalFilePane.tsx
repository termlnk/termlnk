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

import type { IFileListEntry } from '../file-browser/FileList';
import type { LocalFileBrowser } from '../hooks/use-local-file-browser';
import { LocaleService } from '@termlnk/core';
import { Button, cn, useDependency } from '@termlnk/design';
import { ArrowUp, Download, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { LOCAL_PATH } from '../../common/path';
import { BreadcrumbNav } from '../file-browser/BreadcrumbNav';
import { FileList } from '../file-browser/FileList';
import { setPanelDragData, usePanelDrop } from '../hooks/use-panel-drop';

interface ILocalFilePaneProps {
  browser: LocalFileBrowser;
  onDownload: (remotePaths: string[]) => void;
}

export function LocalFilePane({ browser, onDownload }: ILocalFilePaneProps) {
  const localeService = useDependency(LocaleService);
  const [showHiddenFiles, setShowHiddenFiles] = useState(false);

  const { isDragOver, dropHandlers } = usePanelDrop({
    acceptRemote: true,
    onDrop: onDownload,
  });

  const handleDoubleClick = useCallback((entry: IFileListEntry) => {
    if (entry.isDirectory) {
      browser.navigate(LOCAL_PATH.join(browser.currentPath, entry.filename));
    }
  }, [browser]);

  const handleDragStart = useCallback((e: React.DragEvent, draggedEntries: IFileListEntry[]) => {
    const paths = draggedEntries.map((entry) => LOCAL_PATH.join(browser.currentPath, entry.filename));
    setPanelDragData(e, 'local', paths);
  }, [browser.currentPath]);

  const entries: IFileListEntry[] = useMemo(() => {
    return browser.entries
      .filter((entry) => showHiddenFiles || !entry.filename.startsWith('.'))
      .map((entry) => ({
        filename: entry.filename,
        isDirectory: entry.isDirectory,
        isSymlink: entry.isSymlink,
        size: entry.size,
        mtime: entry.mtime,
        mode: entry.mode,
      }));
  }, [browser.entries, showHiddenFiles]);

  const selectedVisibleCount = useMemo(() => {
    return entries.reduce((count, entry) => {
      return count + Number(browser.selectedFiles.has(entry.filename));
    }, 0);
  }, [entries, browser.selectedFiles]);

  return (
    <div className="tm:relative tm:flex tm:h-full tm:flex-col tm:overflow-hidden" {...dropHandlers}>
      {isDragOver && (
        <div
          className={`
            tm:pointer-events-none tm:absolute tm:inset-0 tm:z-50 tm:flex tm:flex-col tm:items-center tm:justify-center
            tm:gap-2 tm:rounded-sm tm:border-2 tm:border-dashed tm:border-accent tm:bg-selected/80
          `}
        >
          <Download size={32} className="tm:text-accent" />
          <span className="tm:text-body tm:font-medium tm:text-accent">
            {localeService.t('sftp-ui.browser.dropDownload', browser.currentPath)}
          </span>
        </div>
      )}

      <div
        className="
          tm:flex tm:h-subbar tm:shrink-0 tm:items-center tm:gap-0.5 tm:border-b tm:border-divider tm:pr-1.5
          tm:pl-gutter
        "
      >
        <span className="tm:mr-1.5 tm:shrink-0 tm:text-small tm:font-medium tm:text-fg-subtle">
          {localeService.t('sftp-ui.browser.local')}
        </span>
        <div className="tm:flex-1 tm:overflow-hidden">
          <BreadcrumbNav
            path={browser.currentPath}
            pathApi={LOCAL_PATH}
            onNavigate={browser.navigate}
          />
        </div>
        <Button
          className={cn({ 'tm:text-fg': showHiddenFiles })}
          variant="ghost"
          size="icon-sm"
          onClick={() => setShowHiddenFiles((prev) => !prev)}
          title={localeService.t(showHiddenFiles ? 'sftp-ui.browser.hideHidden' : 'sftp-ui.browser.showHidden')}
        >
          {showHiddenFiles ? <Eye size={14} /> : <EyeOff size={14} />}
        </Button>
        <Button
          className="tm:text-fg-muted"
          variant="ghost"
          size="icon-sm"
          onClick={browser.goUp}
          title={localeService.t('sftp-ui.browser.goUp')}
        >
          <ArrowUp size={14} />
        </Button>
        <Button
          className="tm:text-fg-muted"
          variant="ghost"
          size="icon-sm"
          onClick={browser.refresh}
          title={localeService.t('sftp-ui.action.refresh')}
        >
          <RefreshCw size={14} />
        </Button>
      </div>

      {browser.error && (
        <div className="tm:px-3 tm:py-2 tm:text-small tm:text-red">
          {browser.error}
        </div>
      )}

      <div className="tm:flex-1 tm:overflow-hidden">
        <FileList
          entries={entries}
          selectedFiles={browser.selectedFiles}
          sortField={browser.sortField}
          sortDirection={browser.sortDirection}
          loading={browser.loading}
          draggable
          onSelect={browser.select}
          onDoubleClick={handleDoubleClick}
          onSort={browser.sort}
          onDragStart={handleDragStart}
        />
      </div>

      <div
        className="
          tm:flex tm:h-row tm:shrink-0 tm:items-center tm:justify-between tm:border-t tm:border-divider tm:px-gutter
          tm:text-caption tm:text-fg-subtle tm:select-none
        "
      >
        <span>{localeService.t('sftp-ui.browser.items', String(entries.length))}</span>
        {selectedVisibleCount > 0 && (
          <span>{localeService.t('sftp-ui.browser.selected', String(selectedVisibleCount))}</span>
        )}
      </div>
    </div>
  );
}
