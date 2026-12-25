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

import type { IMenuItem, IMenuSchema, IMenuSelectorItem, IValueOption } from '../../../services/menu/menu';
import { ICommandService, LocaleService } from '@termlnk/core';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger, useDependency, useObservable } from '@termlnk/design';
import { Check } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isObservable, of } from 'rxjs';
import { IContextMenuService } from '../../../services/contextmenu/contextmenu.service';
import { MenuItemType } from '../../../services/menu/menu';
import { IMenuManagerService } from '../../../services/menu/menu-manager.service';
import { IShortcutService } from '../../../services/shortcut/shortcut.service';

const MENU_CONTENT_CLASS = 'tm:max-w-[280px] tm:min-w-[160px]';

interface IMenuState {
  menuType: string;
  schemas: IMenuSchema[];
  x: number;
  y: number;
}

export function DesktopContextMenu() {
  const contextMenuService = useDependency(IContextMenuService);
  const menuManagerService = useDependency(IMenuManagerService);
  const commandService = useDependency(ICommandService);
  const localeService = useDependency(LocaleService);
  const shortcutService = useDependency(IShortcutService);

  const [open, setOpen] = useState(false);
  const [state, setState] = useState<IMenuState | null>(null);

  const visibleRef = useRef(false);
  visibleRef.current = open;
  const previousFocusRef = useRef<Element | null>(null);

  useEffect(() => {
    const disposable = contextMenuService.registerContextMenuHandler({
      get visible() {
        return visibleRef.current;
      },
      handleContextMenu(event: MouseEvent, menuType: string) {
        const schemas = menuManagerService.getMenuByPosition(menuType);
        if (!schemas || schemas.length === 0) {
          return;
        }
        if (!visibleRef.current) {
          previousFocusRef.current = document.activeElement;
        }
        setState({
          menuType,
          schemas,
          x: event.clientX,
          y: event.clientY,
        });
        setOpen(true);
      },
      hideContextMenu() {
        setOpen(false);
      },
    });
    return () => disposable.dispose();
  }, [contextMenuService, menuManagerService]);

  const handleOpenChange = useCallback((next: boolean) => {
    setOpen(next);
    if (!next) {
      setState(null);
    }
  }, []);

  const handleCloseAutoFocus = useCallback((event: Event) => {
    // Restoring focus to the invisible anchor counts as an outside focusin for layers a command
    // just opened (e.g. the icon picker popover) and would close them.
    event.preventDefault();
    if (document.activeElement === document.body && previousFocusRef.current instanceof HTMLElement) {
      previousFocusRef.current.focus();
    }
  }, []);

  const handleCommand = useCallback((commandId: string | undefined, params?: object) => {
    if (commandId) {
      commandService.executeCommand(commandId, params);
    }
    setOpen(false);
  }, [commandService]);

  if (!state) {
    return null;
  }

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          className="tm:pointer-events-none tm:fixed tm:size-px tm:opacity-0"
          style={{ left: state.x, top: state.y }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={0}
        className={MENU_CONTENT_CLASS}
        onCloseAutoFocus={handleCloseAutoFocus}
      >
        {state.schemas.map((schema) => (
          <ContextMenuItemNode
            key={schema.key}
            schema={schema}
            localeService={localeService}
            shortcutService={shortcutService}
            onCommand={handleCommand}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface IContextMenuItemNodeProps {
  schema: IMenuSchema;
  localeService: LocaleService;
  shortcutService: IShortcutService;
  onCommand: (commandId: string | undefined, params?: object) => void;
}

function ContextMenuItemNode(props: IContextMenuItemNodeProps) {
  const { schema, ...rest } = props;
  if (schema.item) {
    return <ContextMenuItem {...props} item={schema.item} />;
  }
  if (!schema.children) {
    return null;
  }

  return (
    <DropdownMenuGroup data-menu-group>
      {schema.children.map((child) => <ContextMenuItemNode key={child.key} schema={child} {...rest} />)}
    </DropdownMenuGroup>
  );
}

function ContextMenuItem({ item, schema, localeService, shortcutService, onCommand }: IContextMenuItemNodeProps & { item: IMenuItem }) {
  const hidden = useObservable(item.hidden$, false);
  const disabled = useObservable(item.disabled$, false);
  const shortcutChanged = useObservable(shortcutService.shortcutChanged$);

  const shortcut = useMemo(() => {
    if (item.shortcutHint || !item.commandId) {
      return item.shortcutHint;
    }
    return shortcutService.getShortcutDisplayOfCommand(item.commandId, item.params);
    // `shortcutChanged` only forces recomputation when shortcut registrations change.
    // eslint-disable-next-line react/exhaustive-deps
  }, [item, shortcutService, shortcutChanged]);

  if (hidden) {
    return null;
  }

  if (item.type === MenuItemType.SELECTOR) {
    return <SelectorOptions item={item} onCommand={onCommand} />;
  }

  const label = item.title ? localeService.t(item.title, ...item.titleArgs ?? []) : item.id;

  if (schema.children) {
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger disabled={disabled}>{label}</DropdownMenuSubTrigger>
        <DropdownMenuSubContent className={MENU_CONTENT_CLASS}>
          {schema.children.map((child) => (
            <ContextMenuItemNode
              key={child.key}
              schema={child}
              localeService={localeService}
              shortcutService={shortcutService}
              onCommand={onCommand}
            />
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    );
  }

  return (
    <DropdownMenuItem
      disabled={disabled}
      variant={item.destructive ? 'destructive' : 'default'}
      onSelect={() => onCommand(item.commandId, item.params)}
    >
      <span className="tm:truncate">{label}</span>
      {shortcut && <DropdownMenuShortcut>{shortcut}</DropdownMenuShortcut>}
    </DropdownMenuItem>
  );
}

interface ISelectorOptionsProps {
  item: IMenuSelectorItem;
  onCommand: (commandId: string | undefined, params?: object) => void;
}

function SelectorOptions({ item, onCommand }: ISelectorOptionsProps) {
  const selections$ = useMemo(
    () => (isObservable(item.selections) ? item.selections : of(item.selections ?? [])),
    [item.selections]
  );
  const options = useObservable<IValueOption[]>(selections$, []);
  const value = useObservable(item.value$);

  return (
    <>
      {options.map((option, index) => {
        const active = option.value !== undefined && option.value === value;
        return (
          <DropdownMenuItem
            key={option.value ?? `${option.label}-${index}`}
            disabled={option.disabled}
            onSelect={() => onCommand(option.commandId ?? item.selectionsCommandId, option.params)}
          >
            <span className="tm:truncate">{option.label}</span>
            {active && <Check size={14} className="tm:ml-auto" />}
          </DropdownMenuItem>
        );
      })}
    </>
  );
}
