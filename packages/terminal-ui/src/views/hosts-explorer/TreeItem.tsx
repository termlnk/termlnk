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

import type { ItemInstance } from '@headless-tree/core';
import type { HostItem } from '@termlnk/terminal';
import type { MouseEvent } from 'react';
import { ICommandService } from '@termlnk/core';
import { cn, useDependency } from '@termlnk/design';
import { HostType } from '@termlnk/terminal';
import { IContextMenuService } from '@termlnk/ui';
import { ChevronRight, Folder, FolderOpen, Pencil, TerminalSquare } from 'lucide-react';
import { Fragment } from 'react';
import { ConnectHostCommand } from '../../commands/connect-host.command';
import { ToggleHostDialogCommand } from '../../commands/toggle-host-dialog.command';
import { HostDialogMode } from '../../models/host-dialog.state';
import { HOSTS_EXPLORER_FOLDER_ITEM_MENU, HOSTS_EXPLORER_HOST_ITEM_MENU } from '../../services/hosts-explorer/contextmenu-positions';
import { IHostExplorerService } from '../../services/hosts-explorer/hosts-explorer.service';

export interface ITreeItemProps {
  item: ItemInstance<HostItem>;
  focusedItemId?: string | null;
  treeFocused?: boolean;
  suppressSelectionStyle?: boolean;
}

export const TREE_INDENT = 15;

export function TreeItem(props: ITreeItemProps) {
  const { item, focusedItemId, treeFocused, suppressSelectionStyle = false } = props;
  const commandService = useDependency(ICommandService);
  const contextMenuService = useDependency(IContextMenuService);
  const hostExplorerService = useDependency(IHostExplorerService);
  const itemData = item.getItemData();

  if (item.isRenaming()) {
    return <TreeItemRenaming item={item} />;
  }

  const handleEdit = (e: MouseEvent) => {
    e.stopPropagation();

    if (itemData.type === HostType.HOST) {
      commandService.executeCommand(ToggleHostDialogCommand.id, {
        mode: HostDialogMode.EDIT,
        hostId: itemData.id,
      });
    } else if (itemData.type === HostType.GROUP) {
      item.startRenaming();
    }
  };

  const itemProps = item.getProps();

  const handleClick = (e: MouseEvent) => {
    itemProps.onClick?.(e as any);

    if (itemData.type === HostType.HOST) {
      commandService.executeCommand(ConnectHostCommand.id, {
        hostId: itemData.id,
      });
    }
  };

  const handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (itemData.type === HostType.UNKNOWN) {
      return;
    }

    item.setFocused();
    item.select();

    // Publish focus before opening — menu items read `focusedHost$` when
    // evaluating `disabled$` at render time.
    hostExplorerService.setFocusedHost(itemData);

    const menuType = itemData.type === HostType.GROUP
      ? HOSTS_EXPLORER_FOLDER_ITEM_MENU
      : HOSTS_EXPLORER_HOST_ITEM_MENU;

    contextMenuService.triggerContextMenu(e.nativeEvent, menuType);
  };

  const isSelected = item.isSelected();
  const isFocusedItem = focusedItemId === item.getId();
  const isActiveSelected = !suppressSelectionStyle && treeFocused && isSelected;
  const shouldShowFocusStyle = !suppressSelectionStyle && isFocusedItem && !isSelected;
  const shouldShowBlurredSelectionStyle = !suppressSelectionStyle && !treeFocused && isSelected;

  return (
    <div
      key={item.getId()}
      {...itemProps}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      className={cn(`
        tm:group tm:relative tm:flex tm:h-row tm:w-full tm:shrink-0 tm:items-center tm:rounded-md tm:text-fg
        tm:outline-hidden
        tm:hover:bg-hover
      `, {
        'tm:bg-selected tm:hover:bg-selected': isActiveSelected || shouldShowBlurredSelectionStyle,
        'tm:bg-hover': shouldShowFocusStyle,
        'tm:bg-primary tm:text-on-primary tm:hover:bg-primary': item.isDragTarget(),
      })}
      style={{ paddingLeft: `${item.getItemMeta().level * TREE_INDENT + 4}px` }}
    >
      <TreeItemIcon item={item} />
      <div
        key="hosts-explorer-title"
        className="tm:min-w-0 tm:flex-1 tm:truncate tm:text-body"
      >
        {item.getItemName()}
      </div>

      {/* Edit button - only rendered (and takes layout space) on hover */}
      <button
        type="button"
        onClick={handleEdit}
        className="
          tm:mr-2 tm:hidden tm:items-center tm:text-fg-muted
          tm:group-hover:flex
        "
      >
        <Pencil strokeWidth={1.5} size={12} />
      </button>
    </div>
  );
}

function TreeItemIcon({ item }: ITreeItemProps) {
  return (
    <div className="tm:mr-1.5 tm:flex tm:h-full tm:items-center tm:text-fg-subtle">
      {item.isFolder() && (
        <Fragment>
          <ChevronRight
            strokeWidth={1.5}
            className={cn('tm:mr-0.5 tm:size-4 tm:transition-all tm:duration-250 tm:ease-in-out', {
              'tm:rotate-90': item.isExpanded(),
            })}
          />
          {!item.isExpanded() && <Folder strokeWidth={1.5} className="tm:size-3.5" />}
          {item.isExpanded() && <FolderOpen strokeWidth={1.5} className="tm:size-3.5" />}
        </Fragment>
      )}
      {!item.isFolder() && (
        <div className="tm:ml-[18px] tm:flex tm:h-full tm:items-center">
          <TerminalSquare strokeWidth={1.5} className="tm:size-3.5" />
        </div>
      )}
    </div>
  );
}

function TreeItemRenaming(props: ITreeItemProps) {
  const { item } = props;

  return (
    <div
      key={item.getId()}
      className={cn(`
        tm:relative tm:flex tm:h-row tm:w-full tm:shrink-0 tm:items-center tm:rounded-md tm:bg-selected tm:pr-1
      `)}
      style={{ paddingLeft: `${item.getItemMeta().level * TREE_INDENT + 4}px` }}
    >
      <TreeItemIcon item={item} />
      <input
        {...item.getRenameInputProps()}
        className={cn(`
          tm:h-5.5 tm:min-w-0 tm:flex-1 tm:rounded-sm tm:border tm:border-accent tm:bg-surface tm:px-1 tm:text-body
          tm:outline-hidden
        `)}
      />
    </div>
  );
}
