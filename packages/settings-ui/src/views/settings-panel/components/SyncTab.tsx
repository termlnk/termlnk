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

import type { IS3SyncTarget, ISyncError, ISyncSettings, ISyncSettingsInput, ISyncState, ISyncTarget, IWebDAVSyncTarget, SyncProvider } from '@termlnk/sync';
import { LocaleService } from '@termlnk/core';
import { Badge, Button, Card, CardContent, CardFooter, CardHeader, cn, FieldLabel, Switch, Tabs, TabsList, TabsTrigger, useDependency, useObservable } from '@termlnk/design';
import { DEFAULT_S3_SYNC_TARGET, DEFAULT_WEBDAV_SYNC_TARGET, isSyncTargetComplete, ISyncService, SyncStatus } from '@termlnk/sync';
import { useCallback, useEffect, useState } from 'react';
import { S3Fields } from './sync/S3Fields';
import { SYNC_FIELD_LABEL_CLASS, SyncInput } from './sync/SyncInput';
import { WebDavFields } from './sync/WebDavFields';

interface IFormState {
  provider: SyncProvider;
  webdav: IWebDAVSyncTarget;
  s3: IS3SyncTarget;
  passphrase: string;
}

type ActionStatus = { kind: 'idle' } | { kind: 'busy' } | { kind: 'success'; message: string } | { kind: 'error'; message: string };

const IDLE: ActionStatus = { kind: 'idle' };
const PROVIDERS: readonly { value: SyncProvider; label: string }[] = [
  { value: 'webdav', label: 'WebDAV' },
  { value: 's3', label: 'S3' },
];

function toForm(settings: ISyncSettings): IFormState {
  return { provider: settings.provider, webdav: settings.webdav, s3: settings.s3, passphrase: settings.passphrase };
}

// Secrets keep their whitespace; everything else is trimmed.
function activeTarget(form: IFormState): ISyncTarget {
  if (form.provider === 's3') {
    const { s3 } = form;
    return {
      ...s3,
      endpoint: s3.endpoint.trim(),
      region: s3.region.trim(),
      accountId: s3.accountId.trim(),
      bucket: s3.bucket.trim(),
      prefix: s3.prefix.trim(),
      accessKeyId: s3.accessKeyId.trim(),
    };
  }
  const { webdav } = form;
  return { ...webdav, url: webdav.url.trim(), username: webdav.username.trim(), remoteDir: webdav.remoteDir.trim() };
}

// The passphrase is only sent when edited, so saving other fields never touches encryption.
function toInput(form: IFormState, settings: ISyncSettings | null): ISyncSettingsInput {
  return {
    target: activeTarget(form),
    passphrase: settings && form.passphrase !== settings.passphrase ? form.passphrase : undefined,
  };
}

function isDirty(form: IFormState, settings: ISyncSettings): boolean {
  if (form.provider !== settings.provider || form.passphrase !== settings.passphrase) {
    return true;
  }
  const target = activeTarget(form) as unknown as Record<string, unknown>;
  const saved = settings[form.provider] as unknown as Record<string, unknown>;
  return Object.keys(target).some((key) => target[key] !== saved[key]);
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
  const [form, setForm] = useState<IFormState>({ provider: 'webdav', webdav: DEFAULT_WEBDAV_SYNC_TARGET, s3: DEFAULT_S3_SYNC_TARGET, passphrase: '' });
  const [actionStatus, setActionStatus] = useState<ActionStatus>(IDLE);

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
    setActionStatus(IDLE);
  };

  const dirty = !!settings && isDirty(form, settings);
  const complete = isSyncTargetComplete(activeTarget(form));
  const enabled = state ? state.status !== SyncStatus.Disabled : !!settings?.enabled;
  const busy = actionStatus.kind === 'busy';

  const run = async (action: () => Promise<ActionStatus>) => {
    setActionStatus({ kind: 'busy' });
    try {
      setActionStatus(await action());
    } catch (err) {
      setActionStatus({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleSave = () => run(async () => {
    const error = await syncService.saveSettings(toInput(form, settings));
    await reload();
    return error
      ? { kind: 'error', message: errorText(error) }
      : { kind: 'success', message: localeService.t('settings-ui.sync.saved') };
  });

  const handleTest = () => run(async () => {
    const result = await syncService.testConnection(activeTarget(form));
    return result.ok
      ? { kind: 'success', message: localeService.t('settings-ui.sync.test-success') }
      : { kind: 'error', message: errorText(result.error) };
  });

  const handleToggle = async (checked: boolean) => {
    try {
      if (checked && dirty) {
        await syncService.saveSettings(toInput(form, settings));
      }
      await syncService.setEnabled(checked);
      await reload();
    } catch (err) {
      setActionStatus({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <Card className="tm:gap-0 tm:py-0">
      <CardHeader className="tm:border-b tm:border-border tm:py-3">
        <div className="tm:flex tm:items-center tm:justify-between tm:gap-4">
          <FieldLabel htmlFor="settings-sync-enabled" className="tm:text-body tm:font-semibold tm:text-fg">
            {localeService.t('settings-ui.sync.title')}
          </FieldLabel>
          <Switch
            id="settings-sync-enabled"
            checked={enabled}
            disabled={!settings || (!enabled && !complete)}
            onCheckedChange={(checked) => void handleToggle(checked)}
          />
        </div>
      </CardHeader>

      <CardContent
        className="
          tm:grid tm:grid-cols-1 tm:gap-4 tm:py-4
          tm:sm:grid-cols-2
        "
      >
        <div className="tm:flex tm:flex-col tm:gap-3">
          <span className={SYNC_FIELD_LABEL_CLASS}>{localeService.t('settings-ui.sync.protocol')}</span>
          <Tabs value={form.provider} onValueChange={(provider) => updateForm({ provider: provider as SyncProvider })}>
            <TabsList className="tm:h-8 tm:w-full tm:border tm:border-border tm:bg-black tm:p-0.5">
              {PROVIDERS.map(({ value, label }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className={cn(`
                    tm:flex-1 tm:py-0 tm:text-small tm:text-fg-muted
                    tm:data-[state=active]:bg-blue/15 tm:data-[state=active]:text-fg tm:data-[state=active]:shadow-none
                  `)}
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
        {form.provider === 's3'
          ? <S3Fields value={form.s3} onChange={(patch) => updateForm({ s3: { ...form.s3, ...patch } })} />
          : <WebDavFields value={form.webdav} onChange={(patch) => updateForm({ webdav: { ...form.webdav, ...patch } })} />}
      </CardContent>

      <CardContent className="tm:border-t tm:border-border tm:py-4">
        <SyncInput
          id="settings-sync-passphrase"
          label={localeService.t('settings-ui.sync.passphrase')}
          value={form.passphrase}
          onChange={(passphrase) => updateForm({ passphrase })}
          placeholder={localeService.t('settings-ui.sync.passphrase-placeholder')}
          secret
        />
      </CardContent>

      <CardFooter className="tm:flex-wrap tm:justify-between tm:gap-3 tm:py-3">
        <div className="tm:flex tm:min-w-0 tm:items-center tm:gap-3">
          <Button
            variant="primary"
            className="tm:h-8 tm:px-3 tm:text-small"
            disabled={!dirty || !complete || busy}
            onClick={() => void handleSave()}
          >
            {localeService.t('settings-ui.sync.save')}
          </Button>
          <Button
            variant="outline"
            className="tm:h-8 tm:px-3 tm:text-small"
            disabled={!complete || busy}
            onClick={() => void handleTest()}
          >
            {localeService.t('settings-ui.sync.test')}
          </Button>
          <ActionMessage status={actionStatus} />
        </div>
        {enabled && state && <SyncStatusBar state={state} />}
      </CardFooter>
    </Card>
  );
}

function SyncStatusBar({ state }: { state: ISyncState }) {
  const localeService = useDependency(LocaleService);
  const syncService = useDependency(ISyncService);
  const errorText = useErrorText();

  const locked = state.status === SyncStatus.Locked;
  const syncing = state.status === SyncStatus.Syncing;
  const failed = state.status === SyncStatus.Error;

  let statusText: string;
  if (syncing) {
    statusText = localeService.t('settings-ui.sync.status-syncing');
  } else if (locked) {
    statusText = localeService.t('settings-ui.sync.status-locked');
  } else if (failed) {
    statusText = errorText(state.error);
  } else if (state.lastSyncedAt) {
    statusText = localeService.t('settings-ui.sync.status-synced', new Date(state.lastSyncedAt).toLocaleString());
  } else {
    statusText = localeService.t('settings-ui.sync.status-never');
  }

  return (
    <div className="tm:flex tm:min-w-0 tm:items-center tm:gap-3">
      {!state.atomicWrites && (
        <Badge variant="outline" className="tm:border-yellow/50 tm:text-caption tm:font-normal tm:text-yellow">
          {localeService.t('settings-ui.sync.non-atomic')}
        </Badge>
      )}
      <span
        className={cn('tm:truncate tm:text-caption', {
          'tm:text-red': failed,
          'tm:text-yellow': locked,
          'tm:text-fg-subtle': !failed && !locked,
        })}
      >
        {statusText}
      </span>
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
  );
}
