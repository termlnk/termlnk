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

import type { ISFTPFileEntry } from '@termlnk/rpc';
import type { IFileListEntry } from '../file-browser/FileList';
import { IConfirmService, ILogService, LocaleService, Quantity } from '@termlnk/core';
import { Button, cn, useDependency } from '@termlnk/design';
import { ISFTPService } from '@termlnk/rpc-client';
import { IContextMenuService } from '@termlnk/ui';
import { ArrowUp, Eye, EyeOff, FolderPlus, RefreshCw, Upload } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { REMOTE_PATH } from '../../common/path';
import { SFTP_FILE_MENU } from '../../controllers/file/file-menu';
import { FileContextService } from '../../services/file-context/file-context.service';
import { IBrowserFileTransferService } from '../../services/transfer/browser-file-transfer.service';
import { BreadcrumbNav } from '../file-browser/BreadcrumbNav';
import { FileList } from '../file-browser/FileList';
import { NewFolderDialog } from '../file-browser/NewFolderDialog';
import { PermissionsDialog } from '../file-browser/PermissionsDialog';
import { RenameInput } from '../file-browser/RenameInput';
import { setPanelDragData, usePanelDrop } from '../hooks/use-panel-drop';
import { useRefreshOnTrigger } from '../hooks/use-refresh-on-trigger';
import { useRemoteFileBrowser } from '../hooks/use-remote-file-browser';

interface IRemoteFilePaneProps {
  sessionId: string | null;
  hostId: string | null;
  onUpload: (localPaths: string[], remoteDir: string) => void;
  /** Absent when there is no local pane to download into (web shell). */
  onDownload?: (remotePaths: string[]) => void;
  refreshTrigger: number;
}

export function RemoteFilePane({ sessionId, hostId, onUpload, onDownload, refreshTrigger }: IRemoteFilePaneProps) {
  const localeService = useDependency(LocaleService);
  const sftpService = useDependency(ISFTPService);
  const browserTransfer = useDependency(IBrowserFileTransferService, Quantity.OPTIONAL);
  const logService = useDependency(ILogService);
  const confirmService = useDependency(IConfirmService);
  const contextMenuService = useDependency(IContextMenuService);
  const fileContextService = useDependency(FileContextService);
  const browser = useRemoteFileBrowser(sessionId, hostId);
  const [showHiddenFiles, setShowHiddenFiles] = useState(false);

  useRefreshOnTrigger(refreshTrigger, browser.refresh);

  useEffect(() => {
    if (browser.revealedFile?.startsWith('.')) {
      setShowHiddenFiles(true);
    }
  }, [browser.revealedFile]);

  const handleDrop = useCallback((localPaths: string[]) => {
    if (sessionId && browser.currentPath) {
      onUpload(localPaths, browser.currentPath);
    }
  }, [sessionId, browser.currentPath, onUpload]);

  const { isDragOver, dropHandlers } = usePanelDrop({
    acceptLocal: true,
    acceptNative: true,
    onDrop: handleDrop,
  });

  const [renaming, setRenaming] = useState<string | null>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [permEntry, setPermEntry] = useState<IFileListEntry | null>(null);

  const handleDoubleClick = useCallback((entry: IFileListEntry) => {
    if (entry.isDirectory) {
      browser.navigate(REMOTE_PATH.join(browser.currentPath, entry.filename));
    }
  }, [browser]);

  const deleteRemotePath = useCallback(async (remotePath: string, isDirectory: boolean) => {
    if (!sessionId) {
      return;
    }
    const remove = async (path: string, isDir: boolean): Promise<void> => {
      if (!isDir) {
        await sftpService.unlink(sessionId, path);
        return;
      }
      const entries = await sftpService.list(sessionId, path);
      for (const entry of entries) {
        await remove(REMOTE_PATH.join(path, entry.filename), entry.isDirectory);
      }
      await sftpService.rmdir(sessionId, path);
    };
    await remove(remotePath, isDirectory);
  }, [sessionId, sftpService]);

  const handleDelete = useCallback(async (entry: IFileListEntry) => {
    if (!sessionId) {
      return;
    }
    const fullPath = REMOTE_PATH.join(browser.currentPath, entry.filename);
    const confirmed = await confirmService.confirm({
      id: `sftp-delete-${fullPath}`,
      title: { title: entry.isDirectory ? 'sftp-ui.dialog.delete.folderTitle' : 'sftp-ui.dialog.delete.fileTitle' },
      description: { title: localeService.t(entry.isDirectory ? 'sftp-ui.dialog.delete.folderMessage' : 'sftp-ui.dialog.delete.fileMessage', entry.filename) },
      confirmText: localeService.t('sftp-ui.action.delete'),
      confirmVariant: 'destructive',
    });
    if (!confirmed) {
      return;
    }
    try {
      await deleteRemotePath(fullPath, entry.isDirectory);
      browser.refresh();
    } catch (err) {
      logService.error(`[RemoteFilePane] delete failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [sessionId, browser, deleteRemotePath, confirmService, localeService, logService]);

  const handleRename = useCallback(async (oldName: string, newName: string) => {
    if (!sessionId) {
      return;
    }
    const oldPath = REMOTE_PATH.join(browser.currentPath, oldName);
    const newPath = REMOTE_PATH.join(browser.currentPath, newName);
    try {
      await sftpService.rename(sessionId, oldPath, newPath);
      browser.refresh();
    } catch (err) {
      logService.error(`[RemoteFilePane] rename failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    setRenaming(null);
  }, [sessionId, browser, sftpService, logService]);

  const handleNewFolder = useCallback(async (name: string) => {
    if (!sessionId) {
      return;
    }
    const path = REMOTE_PATH.join(browser.currentPath, name);
    try {
      await sftpService.mkdir(sessionId, path);
      browser.refresh();
    } catch (err) {
      logService.error(`[RemoteFilePane] create folder failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    setShowNewFolder(false);
  }, [sessionId, browser, sftpService, logService]);

  const handleChmod = useCallback(async (mode: number) => {
    if (!sessionId || !permEntry) {
      return;
    }
    const fullPath = REMOTE_PATH.join(browser.currentPath, permEntry.filename);
    try {
      await sftpService.chmod(sessionId, fullPath, mode);
      browser.refresh();
    } catch (err) {
      logService.error(`[RemoteFilePane] chmod failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    setPermEntry(null);
  }, [sessionId, permEntry, browser, sftpService, logService]);

  const handleDownloadToBrowser = useCallback(async (entry: IFileListEntry) => {
    if (!sessionId || !browserTransfer) {
      return;
    }
    const fullPath = REMOTE_PATH.join(browser.currentPath, entry.filename);
    try {
      await browserTransfer.downloadToBrowser(sessionId, fullPath, entry.filename);
    } catch (err) {
      logService.error(`[RemoteFilePane] download-to-browser failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [sessionId, browserTransfer, browser, logService]);

  // Commands read the target from FileContextService and invoke these actions.
  const handleContextMenu = useCallback((e: React.MouseEvent, entry: IFileListEntry) => {
    fileContextService.setTarget({
      entry: { filename: entry.filename, isDirectory: entry.isDirectory },
      actions: {
        download: onDownload ? () => onDownload([REMOTE_PATH.join(browser.currentPath, entry.filename)]) : undefined,
        downloadToBrowser: browserTransfer ? () => handleDownloadToBrowser(entry) : undefined,
        rename: () => setRenaming(entry.filename),
        permissions: () => setPermEntry(entry),
        delete: () => handleDelete(entry),
      },
    });
    contextMenuService.triggerContextMenu(e.nativeEvent, SFTP_FILE_MENU);
  }, [fileContextService, contextMenuService, browserTransfer, browser.currentPath, onDownload, handleDownloadToBrowser, handleDelete]);

  const handleUploadFromBrowser = useCallback(async () => {
    if (!sessionId || !browserTransfer) {
      return;
    }
    try {
      const uploaded = await browserTransfer.uploadFromBrowser(sessionId, browser.currentPath);
      if (uploaded.length > 0) {
        browser.refresh();
      }
    } catch (err) {
      logService.error(`[RemoteFilePane] upload-from-browser failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [sessionId, browserTransfer, browser, logService]);

  const handleDragStart = useCallback((e: React.DragEvent, draggedEntries: IFileListEntry[]) => {
    const paths = draggedEntries.map((entry) => REMOTE_PATH.join(browser.currentPath, entry.filename));
    setPanelDragData(e, 'remote', paths);
  }, [browser.currentPath]);

  const entries: IFileListEntry[] = useMemo(() => {
    return browser.entries
      .filter((entry) => showHiddenFiles || !entry.filename.startsWith('.'))
      .map((entry: ISFTPFileEntry) => ({
        filename: entry.filename,
        isDirectory: entry.isDirectory,
        isSymlink: entry.isSymlink,
        size: entry.attrs.size,
        mtime: entry.attrs.mtime,
        mode: entry.attrs.mode,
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
          <Upload size={32} className="tm:text-accent" />
          <span className="tm:text-body tm:font-medium tm:text-accent">
            {localeService.t('sftp-ui.browser.dropUpload', browser.currentPath)}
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
          {localeService.t('sftp-ui.browser.remote')}
        </span>
        <div className="tm:flex-1 tm:overflow-hidden">
          <BreadcrumbNav
            path={browser.currentPath}
            pathApi={REMOTE_PATH}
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
        <Button
          className="tm:text-fg-muted"
          variant="ghost"
          size="icon-sm"
          onClick={() => setShowNewFolder(true)}
          title={localeService.t('sftp-ui.action.newFolder')}
        >
          <FolderPlus size={14} />
        </Button>
        {browserTransfer
          ? (
            <Button
              className="tm:text-fg-muted"
              variant="ghost"
              size="icon-sm"
              onClick={handleUploadFromBrowser}
              title={localeService.t('sftp-ui.action.uploadFromBrowser')}
            >
              <Upload size={14} />
            </Button>
          )
          : null}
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
          revealedFile={browser.revealedFile}
          sortField={browser.sortField}
          sortDirection={browser.sortDirection}
          loading={browser.loading}
          draggable
          onSelect={browser.select}
          onDoubleClick={handleDoubleClick}
          onSort={browser.sort}
          onContextMenu={handleContextMenu}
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

      {renaming && (
        <RenameInput
          currentName={renaming}
          onSubmit={(newName) => handleRename(renaming, newName)}
          onCancel={() => setRenaming(null)}
        />
      )}

      {showNewFolder && (
        <NewFolderDialog
          onSubmit={handleNewFolder}
          onCancel={() => setShowNewFolder(false)}
        />
      )}

      {permEntry && (
        <PermissionsDialog
          filename={permEntry.filename}
          currentMode={permEntry.mode}
          onSubmit={handleChmod}
          onCancel={() => setPermEntry(null)}
        />
      )}
    </div>
  );
}
