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

import './global.css';

export { ASK_AI_COMMAND_ID, REVEAL_IN_SFTP_COMMAND_ID } from './commands/cross-plugin-commands';
export type { IAskAICommandParams, IRevealInSFTPCommandParams } from './commands/cross-plugin-commands';
export { ToggleRightSidebarCommand } from './commands/toggle-right-sidebar.command';
export { generateCSSVariables } from './common/css-var';
export { fromEvent, fromFontFaceSetEvent, fromGlobalEvent } from './common/event';
export { injectUIFontToDOM } from './common/inject-ui-font';
export type { IUIConfig } from './controllers/config.schema';
export { useConfigField } from './hooks/config-field';
export { UI_PLUGIN_NAME, UIPlugin } from './plugin';

export { IColorSchemeService, WebColorSchemeService } from './services/color-scheme/color-scheme.service';
export type { OSColorScheme } from './services/color-scheme/color-scheme.service';
export { ComponentManagerService } from './services/component/component-manager.service';
export type { ComponentList, ComponentType, IComponent, IComponentOptions } from './services/component/component-manager.service';
export { DesktopConfirmService } from './services/confirm/desktop-confirm.service';
export { ContentRouterService, DEFAULT_PAGE_ID, IContentRouterService } from './services/content-router/content-router.service';
export type { IContentPage } from './services/content-router/content-router.service';
export { ContextMenuService, IContextMenuService } from './services/contextmenu/contextmenu.service';
export type { IContextMenuHandler } from './services/contextmenu/contextmenu.service';
export { DialogService, IDialogService } from './services/dialog/dialog.service';
export { DOMEventObserver } from './services/event/dom-event-observer';
export type { IIMEState } from './services/event/dom-event-observer';
export { ExternalLinkService, IExternalLinkService } from './services/external-link/external-link.service';
export { IHostEnvironmentService, WebHostEnvironmentService } from './services/host-environment/host-environment.service';
export type { HostEnvironment } from './services/host-environment/host-environment.service';
export { SIDE_TAB_BAR_WIDTH_REM } from './services/layout/layout.constants';
export { DesktopLayoutService, ILayoutService } from './services/layout/layout.service';
export { MenuItemType, MenuPosition } from './services/menu/menu';
export type { IMenuButtonItem, IMenuItem, IMenuItemFactory, IMenuSchema, IMenuSelectorItem, IValueOption, MenuConfig, MenuItemConfig, MenuSchemaType } from './services/menu/menu';
export { IMenuManagerService, MenuManagerService } from './services/menu/menu-manager.service';
export { mergeMenuConfigs } from './services/menu/menu-utils';
export { BuiltInUIPart, IUIPartsService, UIPartsService } from './services/parts/parts.service';
export type { ComponentRenderer } from './services/parts/parts.service';
export { IPlatformService, PlatformService } from './services/platform/platform.service';
export { ResizableService } from './services/resizable/resizable.service';
export { KeyCode, KeyCodeToChar, MetaKeys } from './services/shortcut/keycode';
export { IShortcutService, ShortcutService } from './services/shortcut/shortcut.service';
export type { IShortcutItem } from './services/shortcut/shortcut.service';
export { SideTabBarService } from './services/side-tab-bar/side-tab-bar.service';
export { IStatusBarService, StatusBarService } from './services/status-bar/status-bar.service';
export type { IStatusBarItem } from './services/status-bar/status-bar.service';
export { IThemeModeService } from './services/theme-mode/theme-mode.service';
export { resolveBootTheme, resolveEffectiveThemeName } from './services/theme-mode/theme-resolver';
export { IThemeRegistryService, ThemeRegistryService } from './services/theme-registry/theme-registry.service';
export { ThemeSwitcherService } from './services/theme-switcher/theme-switcher.service';
export { ComponentContainer, useComponentsOfPart } from './views/components/ComponentContainer';
export type { IComponentContainerProps } from './views/components/ComponentContainer';
export type { ICustomWrapperProps } from './views/components/custom-wrapper';
export { CustomWrapper } from './views/components/custom-wrapper';
export { ExplorerEmpty } from './views/components/explorer/ExplorerEmpty';
export type { IExplorerEmptyProps } from './views/components/explorer/ExplorerEmpty';
export { ExplorerHeader } from './views/components/explorer/ExplorerHeader';
export type { IExplorerHeaderProps } from './views/components/explorer/ExplorerHeader';
export { ExplorerItem } from './views/components/explorer/ExplorerItem';
export type { IExplorerItemProps } from './views/components/explorer/ExplorerItem';
export { ICON_PICKER_BACKGROUNDS, IconBadge, IconPicker } from './views/components/icon-picker';
export type { IIconBadgeProps, IIconPickerProps, IIconPickerValue } from './views/components/icon-picker';
export { NotificationPopover } from './views/components/notification';
export { RailButton } from './views/components/side-tab-bar/RailButton';
export type { IRailButtonProps } from './views/components/side-tab-bar/RailButton';
export { TooltipWrapper } from './views/components/tooltip/TooltipWrapper';
export type { ITooltipWrapperProps } from './views/components/tooltip/TooltipWrapper';
export { ReleaseNotesMarkdown } from './views/updater/ReleaseNotesMarkdown';
export type { IReleaseNotesMarkdownProps } from './views/updater/ReleaseNotesMarkdown';
export { UpdateButton } from './views/updater/UpdateButton';
export { UpdateDialog } from './views/updater/UpdateDialog';
export { UPDATE_DIALOG_COMPONENT_NAME, UPDATE_DIALOG_ID } from './views/updater/updater-constants';
