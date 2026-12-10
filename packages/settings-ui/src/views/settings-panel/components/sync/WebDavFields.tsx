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

import type { IWebDAVSyncTarget } from '@termlnk/sync';
import { LocaleService } from '@termlnk/core';
import { useDependency } from '@termlnk/design';
import { DEFAULT_SYNC_REMOTE_DIR } from '@termlnk/sync';
import { SyncInput } from './SyncInput';

interface IWebDavFieldsProps {
  value: IWebDAVSyncTarget;
  onChange: (patch: Partial<IWebDAVSyncTarget>) => void;
}

// Grid cells following the protocol selector in the sync settings grid.
export function WebDavFields({ value, onChange }: IWebDavFieldsProps) {
  const localeService = useDependency(LocaleService);
  return (
    <>
      <SyncInput
        id="settings-sync-remote-dir"
        label={localeService.t('settings-ui.sync.remote-dir')}
        value={value.remoteDir}
        onChange={(remoteDir) => onChange({ remoteDir })}
        placeholder={DEFAULT_SYNC_REMOTE_DIR}
      />
      <SyncInput
        id="settings-sync-url"
        label={localeService.t('settings-ui.sync.url')}
        value={value.url}
        onChange={(url) => onChange({ url })}
        placeholder="https://dav.example.com/remote.php/dav/files/me"
        wide
      />
      <SyncInput
        id="settings-sync-username"
        label={localeService.t('settings-ui.sync.username')}
        value={value.username}
        onChange={(username) => onChange({ username })}
      />
      <SyncInput
        id="settings-sync-password"
        label={localeService.t('settings-ui.sync.password')}
        value={value.password}
        onChange={(password) => onChange({ password })}
        secret
      />
    </>
  );
}
