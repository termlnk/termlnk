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

import type { ReactNode } from 'react';
import { IUpdaterService, LocaleService, Quantity } from '@termlnk/core';
import { Badge, Button, cn, LogoIcon, SettingsPage, useDependency } from '@termlnk/design';
import { IDialogService, IExternalLinkService, IHostEnvironmentService, UPDATE_DIALOG_COMPONENT_NAME, UPDATE_DIALOG_ID } from '@termlnk/ui';
import { ArrowUpRight, Download, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

type UpdateState = 'idle' | 'checking' | 'available' | 'latest' | 'error';

const STATUS_DOT_CLASS: Record<UpdateState, string> = {
  idle: 'tm:bg-fg-subtle',
  checking: 'tm:bg-accent tm:animate-pulse',
  available: 'tm:bg-green',
  latest: 'tm:bg-green',
  error: 'tm:bg-red',
};

const STATUS_TEXT_CLASS: Record<UpdateState, string> = {
  idle: 'tm:text-fg',
  checking: 'tm:text-fg',
  available: 'tm:text-green',
  latest: 'tm:text-fg',
  error: 'tm:text-red',
};

const AUTHOR_NAME = 'telan';
const AUTHOR_URL = 'https://x.com/telanflow';
const LICENSE_NAME = 'PolyForm Noncommercial 1.0.0';
const GITHUB_URL = 'https://github.com/termlnk/termlnk';
const RELEASES_URL = `${GITHUB_URL}/releases`;

export function AboutTab() {
  const localeService = useDependency(LocaleService);
  const updaterService = useDependency(IUpdaterService);
  const dialogService = useDependency(IDialogService);
  const externalLinkService = useDependency(IExternalLinkService);
  const hostEnvironment = useDependency(IHostEnvironmentService, Quantity.OPTIONAL);
  const supportsInAppInstall = (hostEnvironment?.host ?? 'electron') === 'electron';

  const [currentVersion, setCurrentVersion] = useState('-');
  const [latestVersion, setLatestVersion] = useState('-');
  const [updateState, setUpdateState] = useState<UpdateState>('idle');
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);

  useEffect(() => {
    let active = true;

    const loadVersion = async () => {
      try {
        const version = await updaterService.getCurrentVersion();
        if (active && version) {
          setCurrentVersion(version);
        }
      } catch {
        if (active) {
          setCurrentVersion('-');
        }
      }
    };

    void loadVersion();

    return () => {
      active = false;
    };
  }, [updaterService]);

  const openExternal = useCallback((url: string) => {
    externalLinkService.openExternal(url);
  }, [externalLinkService]);

  const handleCheckForUpdates = useCallback(async () => {
    if (updateState === 'checking') {
      return;
    }

    setUpdateState('checking');

    try {
      const info = await updaterService.checkForUpdates();
      setLastCheckedAt(new Date());

      if (info?.version) {
        setLatestVersion(info.version);
        setUpdateState('available');
        return;
      }

      setLatestVersion(currentVersion);
      setUpdateState('latest');
    } catch {
      setLastCheckedAt(new Date());
      setUpdateState('error');
    }
  }, [currentVersion, updaterService, updateState]);

  const openUpdateDialog = useCallback(() => {
    dialogService.open({
      id: UPDATE_DIALOG_ID,
      draggable: true,
      width: 480,
      className: 'tm:overflow-hidden',
      disableAutoFocus: true,
      title: { title: 'ui.updater.dialog-title' },
      children: { componentId: UPDATE_DIALOG_COMPONENT_NAME },
      onClose: () => dialogService.close(UPDATE_DIALOG_ID),
    });
  }, [dialogService]);

  const statusText = useMemo(() => {
    switch (updateState) {
      case 'checking':
        return localeService.t('settings-ui.about.status-checking');
      case 'available':
        return localeService.t('settings-ui.about.status-available');
      case 'latest':
        return localeService.t('settings-ui.about.status-latest');
      case 'error':
        return localeService.t('settings-ui.about.status-error');
      case 'idle':
      default:
        return localeService.t('settings-ui.about.status-idle');
    }
  }, [localeService, updateState]);

  const hasUpdate = updateState === 'available';
  const isChecking = updateState === 'checking';

  const lastCheckedText = useMemo(() => {
    if (!lastCheckedAt) {
      return localeService.t('settings-ui.about.last-check-never');
    }
    return lastCheckedAt.toLocaleString();
  }, [lastCheckedAt, localeService]);

  return (
    <SettingsPage>
      <section className="tm:py-6">
        <div className="tm:flex tm:flex-col tm:items-center tm:gap-3 tm:text-center">
          <div className="tm:flex tm:items-center tm:justify-center tm:gap-3">
            <LogoIcon className="tm:size-14 tm:rounded-lg" />
            <div className="tm:text-heading tm:font-bold tm:tracking-tight tm:text-fg">Termlnk</div>
          </div>
          <p className="tm:max-w-xl tm:text-body tm:text-fg-muted">
            {localeService.t('settings-ui.about.description')}
          </p>
          <p className="tm:text-small tm:text-fg-muted">
            {localeService.t('settings-ui.about.copyright')}
            {' '}
            {new Date().getFullYear()}
            {' · '}
            <a
              href={AUTHOR_URL}
              onClick={(event) => {
                event.preventDefault();
                openExternal(AUTHOR_URL);
              }}
              className="
                tm:text-fg-muted
                tm:hover:text-fg tm:hover:underline
              "
            >
              {AUTHOR_NAME}
            </a>
          </p>

          <div className="tm:flex tm:flex-wrap tm:items-center tm:justify-center tm:gap-2 tm:select-text">
            <Badge variant="secondary">
              {localeService.t('settings-ui.about.version-app')}
              {' '}
              {currentVersion}
            </Badge>
            <Badge variant="outline">
              License
              {' '}
              {LICENSE_NAME}
            </Badge>
          </div>
        </div>
      </section>

      <section
        className="tm:flex tm:min-h-15 tm:items-center tm:justify-between tm:gap-4 tm:py-3"
      >
        <div className="tm:flex tm:min-w-0 tm:items-center tm:gap-3">
          <span
            aria-hidden
            className={cn('tm:size-2 tm:shrink-0 tm:rounded-full', STATUS_DOT_CLASS[updateState])}
          />
          <div className="tm:min-w-0">
            <p className={cn('tm:text-body/tight tm:font-medium', STATUS_TEXT_CLASS[updateState])}>
              {statusText}
            </p>
            <p className="tm:mt-1 tm:truncate tm:text-small tm:text-fg-subtle">
              {hasUpdate && latestVersion !== '-'
                ? (
                  <>
                    v
                    {currentVersion}
                    {' → '}
                    <span className="tm:text-green">
                      v
                      {latestVersion}
                    </span>
                    {' · '}
                    {localeService.t('settings-ui.about.last-check')}
                    {' '}
                    {lastCheckedText}
                  </>
                )
                : (
                  <>
                    v
                    {currentVersion}
                    {' · '}
                    {localeService.t('settings-ui.about.last-check')}
                    {' '}
                    {lastCheckedText}
                  </>
                )}
            </p>
          </div>
        </div>

        <Button
          variant={hasUpdate ? 'primary' : 'outline'}
          className="tm:shrink-0"
          onClick={hasUpdate
            ? (supportsInAppInstall ? openUpdateDialog : () => openExternal(RELEASES_URL))
            : () => void handleCheckForUpdates()}
          disabled={isChecking}
        >
          {hasUpdate
            ? <Download className="tm:size-3.5" />
            : <RefreshCw className={cn('tm:size-3.5', { 'tm:animate-spin': isChecking })} />}
          {hasUpdate
            ? localeService.t('settings-ui.about.download-now')
            : localeService.t('settings-ui.about.action-check-update')}
        </Button>
      </section>

      <section className="tm:divide-y tm:divide-divider">
        <LinkRow
          title={localeService.t('settings-ui.about.action-release-notes')}
          description={localeService.t('settings-ui.about.action-release-notes-desc')}
          onClick={() => openExternal(RELEASES_URL)}
        />
        <LinkRow
          title={localeService.t('settings-ui.about.action-github')}
          description={localeService.t('settings-ui.about.action-github-desc')}
          onClick={() => openExternal(GITHUB_URL)}
        />
      </section>
    </SettingsPage>
  );
}

interface ILinkRowProps {
  title: string;
  description: string;
  onClick: () => void;
}

function LinkRow({ title, description, onClick }: ILinkRowProps): ReactNode {
  return (
    <button
      type="button"
      onClick={onClick}
      className="
        tm:group tm:flex tm:min-h-15 tm:w-full tm:items-center tm:justify-between tm:gap-4 tm:py-3 tm:text-left
      "
    >
      <span>
        <span className="tm:block tm:text-body tm:font-medium tm:text-fg">{title}</span>
        <span className="tm:mt-0.5 tm:block tm:text-small tm:text-fg-muted">{description}</span>
      </span>
      <ArrowUpRight
        className="
          tm:size-4 tm:text-fg-subtle tm:transition-colors
          tm:group-hover:text-fg
        "
      />
    </button>
  );
}
