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

import type { ExtensionPermission, IExtensionDescription } from '@termlnk/extension';
import { ILogService, LocaleService } from '@termlnk/core';
import { cn, Switch, useDependency, useObservable } from '@termlnk/design';
import { ExtensionStatus, IExtensionService, IPermissionService } from '@termlnk/extension';
import { Power, PowerOff, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { filter, map, startWith } from 'rxjs';

interface IExtensionListItemProps {
  extension: IExtensionDescription;
  onEnable: (id: string) => void;
  onDisable: (id: string) => void;
  onUninstall: (id: string) => void;
  onReload: (id: string) => void;
}

export function ExtensionListItem({ extension, onEnable, onDisable, onUninstall, onReload }: IExtensionListItemProps) {
  const { id, manifest, status, isDev, error } = extension;
  const isActive = status === ExtensionStatus.Activated;
  const isDisabled = status === ExtensionStatus.Disabled;
  const isError = status === ExtensionStatus.Error;
  const permissions = manifest.permissions ?? [];
  const [showPermissions, setShowPermissions] = useState(false);
  const localeService = useDependency(LocaleService);

  return (
    <div>
      <div
        className={cn(
          'tm:flex tm:items-center tm:gap-2 tm:py-2 tm:pr-1.5 tm:pl-gutter',
          `
            tm:transition-colors tm:duration-100
            tm:hover:bg-hover
          `,
          { 'tm:opacity-50': isDisabled }
        )}
      >
        <div className="tm:flex tm:min-w-0 tm:flex-1 tm:flex-col">
          <div className="tm:flex tm:items-center tm:gap-1.5">
            <span className="tm:truncate tm:text-body tm:font-medium tm:text-fg">
              {manifest.name}
            </span>
            <span className="tm:shrink-0 tm:text-small tm:text-fg-subtle">
              v
              {manifest.version}
            </span>
            {isDev && (
              <span
                className={`
                  tm:shrink-0 tm:rounded-sm tm:bg-yellow/15 tm:px-1 tm:py-0.5 tm:text-caption tm:leading-none
                  tm:font-medium tm:text-yellow
                `}
              >
                DEV
              </span>
            )}
            {isActive && (
              <span className="tm:size-1.5 tm:shrink-0 tm:rounded-full tm:bg-green" />
            )}
            {isError && (
              <span className="tm:size-1.5 tm:shrink-0 tm:rounded-full tm:bg-red" />
            )}
          </div>
          {manifest.description && (
            <span className="tm:truncate tm:text-small tm:text-fg-muted">
              {manifest.description}
            </span>
          )}
          {isError && error && (
            <span className="tm:truncate tm:text-small tm:text-red">
              {error}
            </span>
          )}
          {manifest.author && (
            <span className="tm:truncate tm:text-caption tm:text-fg-subtle">
              {typeof manifest.author === 'string' ? manifest.author : manifest.author.name}
            </span>
          )}
        </div>

        <div className="tm:flex tm:shrink-0 tm:items-center">
          {permissions.length > 0 && (
            <button
              className={cn(
                `
                  tm:flex tm:size-control tm:items-center tm:justify-center tm:rounded-md tm:text-fg-muted
                  tm:hover:bg-hover tm:hover:text-fg
                `,
                { 'tm:bg-selected tm:text-fg': showPermissions }
              )}
              onClick={() => setShowPermissions((v) => !v)}
              title={localeService.t('extension-ui.permissions.title')}
            >
              <ShieldCheck size={14} />
            </button>
          )}
          {isDev && (
            <button
              className="
                tm:flex tm:size-control tm:items-center tm:justify-center tm:rounded-md tm:text-fg-muted
                tm:hover:bg-hover tm:hover:text-fg
              "
              onClick={() => onReload(id)}
              title={localeService.t('extension-ui.action.reload')}
            >
              <RefreshCw size={14} />
            </button>
          )}

          {isDisabled
            ? (
              <button
                className="
                  tm:flex tm:size-control tm:items-center tm:justify-center tm:rounded-md tm:text-fg-muted
                  tm:hover:bg-hover tm:hover:text-green
                "
                onClick={() => onEnable(id)}
                title={localeService.t('extension-ui.action.enable')}
              >
                <Power size={14} />
              </button>
            )
            : (
              <button
                className="
                  tm:flex tm:size-control tm:items-center tm:justify-center tm:rounded-md tm:text-fg-muted
                  tm:hover:bg-hover tm:hover:text-yellow
                "
                onClick={() => onDisable(id)}
                title={localeService.t('extension-ui.action.disable')}
              >
                <PowerOff size={14} />
              </button>
            )}

          <button
            className="
              tm:flex tm:size-control tm:items-center tm:justify-center tm:rounded-md tm:text-fg-muted
              tm:hover:bg-hover tm:hover:text-red
            "
            onClick={() => onUninstall(id)}
            title={localeService.t(isDev ? 'extension-ui.action.remove' : 'extension-ui.action.uninstall')}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      {showPermissions && <ExtensionPermissions extensionId={id} permissions={permissions} />}
    </div>
  );
}

function ExtensionPermissions({ extensionId, permissions }: { extensionId: string; permissions: ReadonlyArray<ExtensionPermission> }) {
  const permissionService = useDependency(IPermissionService);
  const extensionService = useDependency(IExtensionService);
  const logService = useDependency(ILogService);
  const localeService = useDependency(LocaleService);

  const granted$ = useMemo(() => permissionService.changed$.pipe(
    filter((changedId) => changedId === extensionId),
    startWith(extensionId),
    map(() => new Set(permissions.filter((p) => permissionService.check(extensionId, p) === 'granted')))
  ), [permissionService, extensionId, permissions]);
  const granted = useObservable(granted$, new Set<ExtensionPermission>());

  const toggle = (permission: ExtensionPermission, checked: boolean): void => {
    extensionService.setPermission(extensionId, permission, checked ? 'granted' : 'denied').catch((err) => {
      logService.error('[ExtensionPermissions]', `Failed to update ${permission} for ${extensionId}`, err);
    });
  };

  return (
    <div className="tm:mx-gutter tm:mb-2 tm:flex tm:flex-col tm:gap-1 tm:rounded-md tm:bg-fill tm:p-2">
      <span className="tm:text-caption tm:text-fg-subtle">
        {localeService.t('extension-ui.permissions.title')}
      </span>
      {permissions.map((permission) => (
        <label key={permission} className="tm:flex tm:items-center tm:justify-between tm:gap-2">
          <span className="tm:truncate tm:font-mono tm:text-small tm:text-fg-muted">{permission}</span>
          <Switch
            size="sm"
            checked={granted.has(permission)}
            onCheckedChange={(checked) => toggle(permission, checked)}
          />
        </label>
      ))}
    </div>
  );
}
