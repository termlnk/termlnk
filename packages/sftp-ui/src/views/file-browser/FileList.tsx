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

import type { DragEvent, MouseEvent } from 'react';
import { LocaleService } from '@termlnk/core';
import { cn, useDependency, VirtualList } from '@termlnk/design';
import { ArrowDown, ArrowUp, File, Folder, Link2 } from 'lucide-react';

export interface IFileListColumn {
  key: string;
  labelKey: string;
  sortable?: boolean;
  className: string;
}

export interface IFileListEntry {
  filename: string;
  isDirectory: boolean;
  isSymlink: boolean;
  size: number;
  mtime: number;
  mode: number;
}

interface IFileListProps {
  entries: IFileListEntry[];
  selectedFiles: Set<string>;
  /** Scrolled into view when it changes. */
  revealedFile?: string | null;
  sortField: string;
  sortDirection: 'asc' | 'desc';
  loading: boolean;
  draggable?: boolean;
  onSelect: (filename: string, multi: boolean) => void;
  onDoubleClick: (entry: IFileListEntry) => void;
  onSort: (field: string) => void;
  onContextMenu?: (e: MouseEvent, entry: IFileListEntry) => void;
  onDragStart?: (e: DragEvent, entries: IFileListEntry[]) => void;
}

const MODIFIED_COLUMN_CLASS = 'tm:hidden tm:w-36 tm:shrink-0 tm:pl-3 tm:@xs:flex';
const MODE_COLUMN_CLASS = 'tm:hidden tm:w-22 tm:shrink-0 tm:@md:flex';

const columns: IFileListColumn[] = [
  { key: 'filename', labelKey: 'sftp-ui.file.name', sortable: true, className: 'tm:min-w-0 tm:flex-1' },
  { key: 'size', labelKey: 'sftp-ui.file.size', sortable: true, className: 'tm:w-20 tm:shrink-0 tm:justify-end' },
  { key: 'mtime', labelKey: 'sftp-ui.file.modified', sortable: true, className: MODIFIED_COLUMN_CLASS },
  { key: 'mode', labelKey: 'sftp-ui.file.permissions', className: MODE_COLUMN_CLASS },
];

/** Row height must stay in sync with the VirtualList itemHeight below. */
const ROW_HEIGHT = 28;

export function FileList(props: IFileListProps) {
  const {
    entries,
    selectedFiles,
    revealedFile,
    sortField,
    sortDirection,
    loading,
    draggable,
    onSelect,
    onDoubleClick,
    onSort,
    onContextMenu,
    onDragStart,
  } = props;
  const localeService = useDependency(LocaleService);

  if (loading) {
    return (
      <div className="tm:flex tm:h-full tm:items-center tm:justify-center tm:text-fg-subtle tm:select-none">
        {localeService.t('sftp-ui.browser.loading')}
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="tm:flex tm:h-full tm:items-center tm:justify-center tm:text-fg-subtle tm:select-none">
        {localeService.t('sftp-ui.browser.empty')}
      </div>
    );
  }

  const handleRowDragStart = (e: DragEvent, entry: IFileListEntry, isSelected: boolean) => {
    if (!draggable || !onDragStart) {
      return;
    }
    if (isSelected && selectedFiles.size > 1) {
      const draggedEntries = entries.filter((en) => selectedFiles.has(en.filename));
      onDragStart(e, draggedEntries);
    } else {
      onDragStart(e, [entry]);
    }
  };

  return (
    <div className="tm:@container tm:flex tm:h-full tm:flex-col tm:overflow-hidden">
      <div
        className="
          tm:flex tm:h-row tm:shrink-0 tm:items-center tm:border-b tm:border-divider tm:px-2 tm:text-caption
          tm:text-fg-muted
        "
      >
        {columns.map((col) => (
          <div
            key={col.key}
            className={cn(
              'tm:flex tm:items-center tm:gap-1 tm:px-1 tm:whitespace-nowrap tm:select-none',
              col.className
            )}
            onClick={() => col.sortable && onSort(col.key)}
          >
            {localeService.t(col.labelKey)}
            {sortField === col.key && (
              sortDirection === 'asc'
                ? <ArrowUp size={10} />
                : <ArrowDown size={10} />
            )}
          </div>
        ))}
      </div>

      <div className="tm:min-h-0 tm:flex-1">
        <VirtualList
          items={entries}
          itemHeight={ROW_HEIGHT}
          height="100%"
          scrollToIndex={revealedFile ? entries.findIndex((entry) => entry.filename === revealedFile) : -1}
          className="tm:h-full"
          getItemKey={(entry) => entry.filename}
          renderItem={(entry) => {
            const isSelected = selectedFiles.has(entry.filename);
            return (
              <div
                className={cn(
                  'tm:flex tm:h-full tm:items-center tm:px-2 tm:text-small tm:whitespace-nowrap tm:text-fg-muted',
                  {
                    'tm:bg-selected': isSelected,
                    'tm:hover:bg-hover': !isSelected,
                  }
                )}
                draggable={draggable}
                onDragStart={(e) => handleRowDragStart(e, entry, isSelected)}
                onClick={(e) => onSelect(entry.filename, e.ctrlKey || e.metaKey)}
                onDoubleClick={() => onDoubleClick(entry)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (!isSelected) {
                    onSelect(entry.filename, false);
                  }
                  onContextMenu?.(e, entry);
                }}
              >
                <div className="tm:flex tm:min-w-0 tm:flex-1 tm:items-center tm:gap-2 tm:px-1">
                  {getFileIcon(entry)}
                  <span className="tm:truncate tm:text-fg">{entry.filename}</span>
                </div>
                <div className="tm:w-20 tm:shrink-0 tm:px-1 tm:text-right tm:tabular-nums">
                  {entry.isDirectory ? '--' : formatSize(entry.size)}
                </div>
                <div className={cn(MODIFIED_COLUMN_CLASS, 'tm:pr-1 tm:tabular-nums')}>
                  {formatDate(entry.mtime)}
                </div>
                <div className={cn(MODE_COLUMN_CLASS, 'tm:px-1 tm:font-mono tm:text-caption')}>
                  {formatPermissions(entry.mode)}
                </div>
              </div>
            );
          }}
        />
      </div>
    </div>
  );
}

function getFileIcon(entry: IFileListEntry) {
  if (entry.isSymlink) {
    return <Link2 size={14} className="tm:shrink-0 tm:text-fg-muted" />;
  }
  if (entry.isDirectory) {
    return <Folder size={14} className="tm:shrink-0 tm:text-fg-muted" />;
  }
  return <File size={14} className="tm:shrink-0 tm:text-fg-subtle" />;
}

function formatSize(bytes: number): string {
  if (bytes === 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const val = bytes / 1024 ** i;
  return `${val < 10 ? val.toFixed(1) : Math.round(val)} ${units[i]}`;
}

function formatDate(timestamp: number): string {
  if (!timestamp) {
    return '--';
  }
  const d = new Date(timestamp * 1000);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatPermissions(mode: number): string {
  if (!mode) {
    return '---';
  }
  const perms = mode & 0o777;
  const chars = 'rwx';
  let result = '';
  for (let i = 8; i >= 0; i--) {
    result += (perms >> i) & 1 ? chars[2 - (i % 3)] : '-';
  }
  return result;
}
