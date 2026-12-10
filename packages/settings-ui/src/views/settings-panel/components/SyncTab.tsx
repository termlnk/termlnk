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

import type { ISyncError, ISyncSettings, ISyncSettingsInput, ISyncState } from '@termlnk/sync';
import { LocaleService } from '@termlnk/core';
import { Button, Card, CardContent, CardDescription, CardHeader, cn, Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, Input, Switch, useDependency, useObservable } from '@termlnk/design';
import { DEFAULT_SYNC_REMOTE_DIR, ISyncService, SyncStatus } from '@termlnk/sync';
import { useCallback, useEffect, useState } from 'react';

interface IFormState {
  url: string;
  username: string;
  password: string;
  remoteDir: string;
  passphrase: string;
}

type ActionStatus = { kind: 'idle' } | { kind: 'busy' } | { kind: 'success'; message: string } | { kind: 'error'; message: string };

const IDLE: ActionStatus = { kind: 'idle' };

const FIELD_LABEL_CLASS = 'tm:text-small tm:font-medium tm:text-fg';
const INPUT_CLASS = 'tm:h-8 tm:px-2 tm:py-1 tm:text-small';

function toForm(settings: ISyncSettings): IFormState {
  return { url: settings.url, username: settings.username, password: settings.password, remoteDir: settings.remoteDir, passphrase: settings.passphrase };
}

// The passphrase is only sent when edited, so saving other fields never touches encryption.
function toInput(form: IFormState, settings: ISyncSettings | null): ISyncSettingsInput {
  return {
    url: form.url.trim(),
    username: form.username.trim(),
    password: form.password,
    remoteDir: form.remoteDir.trim(),
    passphrase: settings && form.passphrase !== settings.passphrase ? form.passphrase : undefined,
  };
}

function useErrorText(): (error: ISyncError | null | undefined) => string {
  const localeService = useDependency(LocaleService);
  return useCallback((error) => {
    if (!error) {
      return '';
    }
    if (error.code === 'unknown') {
      return error.message;
    }
    return localeService.t(`settings-ui.sync.error.${error.code}`);
  }, [localeService]);
}

function ActionMessage({ status }: { status: ActionStatus }) {
  if (status.kind !== 'success' && status.kind !== 'error') {
    return null;
  }
  return (
    <span
      className={cn('tm:text-small', {
        'tm:text-green': status.kind === 'success',
        'tm:text-red': status.kind === 'error',
      })}
    >
      {status.message}
    </span>
  );
}

export function SyncTab() {
  const localeService = useDependency(LocaleService);
  const syncService = useDependency(ISyncService);
  const state = useObservable<ISyncState | null>(syncService.state$, null);
  const errorText = useErrorText();

  const [settings, setSettings] = useState<ISyncSettings | null>(null);
  const [form, setForm] = useState<IFormState>({ url: '', username: '', password: '', remoteDir: DEFAULT_SYNC_REMOTE_DIR, passphrase: '' });
  const [connectionStatus, setConnectionStatus] = useState<ActionStatus>(IDLE);

  const reload = useCallback(async () => {
    const next = await syncService.getSettings();
    setSettings(next);
    setForm(toForm(next));
  }, [syncService]);

  useEffect(() => {
    void reload().catch(() => {});
  }, [reload]);

  const updateForm = (patch: Partial<IFormState>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setConnectionStatus(IDLE);
  };

  const dirty = !!settings && (
    form.url.trim() !== settings.url
    || form.username.trim() !== settings.username
    || form.remoteDir.trim() !== settings.remoteDir
    || form.password !== settings.password
    || form.passphrase !== settings.passphrase
  );
  const hasUrl = /^https?:\/\//i.test(form.url.trim());
  const enabled = state ? state.status !== SyncStatus.Disabled : !!settings?.enabled;

  const handleTest = async () => {
    setConnectionStatus({ kind: 'busy' });
    try {
      const result = await syncService.testConnection(toInput(form, settings));
      setConnectionStatus(result.ok
        ? { kind: 'success', message: localeService.t('settings-ui.sync.test-success') }
        : { kind: 'error', message: errorText(result.error) });
    } catch (err) {
      setConnectionStatus({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleSave = async () => {
    setConnectionStatus({ kind: 'busy' });
    try {
      const error = await syncService.saveSettings(toInput(form, settings));
      await reload();
      setConnectionStatus(error
        ? { kind: 'error', message: errorText(error) }
        : { kind: 'success', message: localeService.t('settings-ui.sync.saved') });
    } catch (err) {
      setConnectionStatus({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleToggle = async (checked: boolean) => {
    try {
      if (checked && dirty) {
        await syncService.saveSettings(toInput(form, settings));
      }
      await syncService.setEnabled(checked);
      await reload();
    } catch (err) {
      setConnectionStatus({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <FieldGroup className="tm:gap-5">
      <Card className="tm:gap-0 tm:py-0">
        <CardHeader className="tm:border-b tm:border-border tm:py-3">
          <div className="tm:flex tm:min-w-0 tm:flex-col tm:gap-1.5">
            <div className="tm:flex tm:items-start tm:justify-between tm:gap-4">
              <FieldLabel htmlFor="settings-sync-enabled" className="tm:text-body tm:font-semibold tm:text-fg">
                {localeService.t('settings-ui.sync.enable')}
              </FieldLabel>
              <Switch
                id="settings-sync-enabled"
                checked={enabled}
                disabled={!settings || (!enabled && !hasUrl)}
                onCheckedChange={(checked) => void handleToggle(checked)}
              />
            </div>
            <CardDescription className="tm:text-small">
              {localeService.t('settings-ui.sync.description')}
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <FieldGroup className="tm:my-4 tm:gap-4">
            <Field>
              <FieldLabel htmlFor="settings-sync-url" className={FIELD_LABEL_CLASS}>
                {localeService.t('settings-ui.sync.url')}
              </FieldLabel>
              <FieldContent>
                <Input
                  id="settings-sync-url"
                  className={INPUT_CLASS}
                  value={form.url}
                  onChange={(e) => updateForm({ url: e.target.value })}
                  placeholder="https://dav.example.com/remote.php/dav/files/me"
                  spellCheck={false}
                />
              </FieldContent>
            </Field>

            <div
              className="
                tm:grid tm:grid-cols-1 tm:gap-4
                tm:sm:grid-cols-2
              "
            >
              <Field>
                <FieldLabel htmlFor="settings-sync-username" className={FIELD_LABEL_CLASS}>
                  {localeService.t('settings-ui.sync.username')}
                </FieldLabel>
                <FieldContent>
                  <Input
                    id="settings-sync-username"
                    className={INPUT_CLASS}
                    value={form.username}
                    onChange={(e) => updateForm({ username: e.target.value })}
                    autoComplete="off"
                    spellCheck={false}
                  />
                </FieldContent>
              </Field>

              <Field>
                <FieldLabel htmlFor="settings-sync-password" className={FIELD_LABEL_CLASS}>
                  {localeService.t('settings-ui.sync.password')}
                </FieldLabel>
                <FieldContent>
                  <Input
                    id="settings-sync-password"
                    className={INPUT_CLASS}
                    type="password"
                    value={form.password}
                    onChange={(e) => updateForm({ password: e.target.value })}
                    autoComplete="new-password"
                  />
                </FieldContent>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="settings-sync-remote-dir" className={FIELD_LABEL_CLASS}>
                {localeService.t('settings-ui.sync.remote-dir')}
              </FieldLabel>
              <FieldContent>
                <Input
                  id="settings-sync-remote-dir"
                  className={INPUT_CLASS}
                  value={form.remoteDir}
                  onChange={(e) => updateForm({ remoteDir: e.target.value })}
                  placeholder={DEFAULT_SYNC_REMOTE_DIR}
                  spellCheck={false}
                />
              </FieldContent>
            </Field>

            <Field>
              <FieldLabel htmlFor="settings-sync-passphrase" className={FIELD_LABEL_CLASS}>
                {localeService.t('settings-ui.sync.passphrase')}
              </FieldLabel>
              <FieldContent>
                <Input
                  id="settings-sync-passphrase"
                  className={INPUT_CLASS}
                  type="password"
                  value={form.passphrase}
                  onChange={(e) => updateForm({ passphrase: e.target.value })}
                  placeholder={localeService.t('settings-ui.sync.passphrase-placeholder')}
                  autoComplete="new-password"
                />
                <FieldDescription className="tm:text-small">
                  {localeService.t('settings-ui.sync.passphrase-description')}
                </FieldDescription>
              </FieldContent>
            </Field>

            <div
              className="
                tm:flex tm:flex-col tm:items-start tm:gap-3
                tm:sm:flex-row tm:sm:items-center
              "
            >
              <Button
                variant="outline"
                className="tm:h-8 tm:px-3 tm:text-small"
                disabled={!hasUrl || connectionStatus.kind === 'busy'}
                onClick={() => void handleTest()}
              >
                {localeService.t('settings-ui.sync.test')}
              </Button>
              <Button
                className="tm:h-8 tm:px-3 tm:text-small"
                disabled={!dirty || !hasUrl || connectionStatus.kind === 'busy'}
                onClick={() => void handleSave()}
              >
                {localeService.t('settings-ui.sync.save')}
              </Button>
              <ActionMessage status={connectionStatus} />
            </div>
          </FieldGroup>
        </CardContent>
      </Card>

      {enabled && state && <SyncStatusCard state={state} />}
    </FieldGroup>
  );
}

function SyncStatusCard({ state }: { state: ISyncState }) {
  const localeService = useDependency(LocaleService);
  const syncService = useDependency(ISyncService);
  const errorText = useErrorText();

  const locked = state.status === SyncStatus.Locked;
  const syncing = state.status === SyncStatus.Syncing;

  let statusText: string;
  if (syncing) {
    statusText = localeService.t('settings-ui.sync.status-syncing');
  } else if (locked) {
    statusText = localeService.t('settings-ui.sync.status-locked');
  } else if (state.status === SyncStatus.Error) {
    statusText = errorText(state.error);
  } else if (state.lastSyncedAt) {
    statusText = localeService.t('settings-ui.sync.status-synced', new Date(state.lastSyncedAt).toLocaleString());
  } else {
    statusText = localeService.t('settings-ui.sync.status-never');
  }

  return (
    <Card className="tm:gap-0 tm:py-0">
      <CardHeader className="tm:py-3">
        <div className="tm:flex tm:items-center tm:justify-between tm:gap-4">
          <div className="tm:flex tm:min-w-0 tm:flex-col tm:gap-1">
            <span className="tm:text-body tm:font-semibold tm:text-fg">
              {localeService.t('settings-ui.sync.status')}
            </span>
            <span
              className={cn('tm:text-small', {
                'tm:text-red': state.status === SyncStatus.Error,
                'tm:text-yellow': locked,
                'tm:text-fg-muted': state.status !== SyncStatus.Error && !locked,
              })}
            >
              {statusText}
            </span>
          </div>
          {!locked && (
            <Button
              variant="outline"
              className="tm:h-8 tm:shrink-0 tm:px-3 tm:text-small"
              disabled={syncing}
              onClick={() => void syncService.syncNow()}
            >
              {localeService.t('settings-ui.sync.sync-now')}
            </Button>
          )}
        </div>
      </CardHeader>
    </Card>
  );
}
