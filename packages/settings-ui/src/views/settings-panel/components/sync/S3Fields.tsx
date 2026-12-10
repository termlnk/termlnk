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

import type { IS3SyncTarget, S3Preset } from '@termlnk/sync';
import { LocaleService } from '@termlnk/core';
import { cn, Field, FieldContent, FieldLabel, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch, useDependency } from '@termlnk/design';
import { DEFAULT_S3_PREFIX, S3_PRESET_SPECS, S3_PRESETS } from '@termlnk/sync';
import { SYNC_CONTROL_CLASS, SYNC_FIELD_LABEL_CLASS, SyncInput } from './SyncInput';

const ENDPOINT_PLACEHOLDER: Partial<Record<S3Preset, string>> = {
  minio: 'http://minio.example.com:9000',
  other: 'https://s3.example.com',
};

interface IS3FieldsProps {
  value: IS3SyncTarget;
  onChange: (patch: Partial<IS3SyncTarget>) => void;
}

// Grid cells following the protocol selector in the sync settings grid. The preset decides
// which of endpoint / account / region / path-style are asked for.
export function S3Fields({ value, onChange }: IS3FieldsProps) {
  const localeService = useDependency(LocaleService);
  const spec = S3_PRESET_SPECS[value.preset];
  const has = (field: (typeof spec.fields)[number]) => spec.fields.includes(field);

  const changePreset = (preset: S3Preset) => {
    // A region of one service is meaningless for another.
    onChange({ preset, region: '', pathStyle: S3_PRESET_SPECS[preset].defaultPathStyle });
  };

  return (
    <>
      <Field>
        <FieldLabel htmlFor="settings-sync-s3-preset" className={SYNC_FIELD_LABEL_CLASS}>
          {localeService.t('settings-ui.sync.provider')}
        </FieldLabel>
        <FieldContent>
          <Select value={value.preset} onValueChange={(preset) => changePreset(preset as S3Preset)}>
            <SelectTrigger id="settings-sync-s3-preset" className={cn(SYNC_CONTROL_CLASS, 'tm:w-full')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {S3_PRESETS.map((preset) => (
                <SelectItem key={preset} value={preset}>
                  {localeService.t(`settings-ui.sync.preset.${preset}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FieldContent>
      </Field>

      {has('endpoint') && (
        <SyncInput
          id="settings-sync-s3-endpoint"
          label={localeService.t('settings-ui.sync.endpoint')}
          value={value.endpoint}
          onChange={(endpoint) => onChange({ endpoint })}
          placeholder={ENDPOINT_PLACEHOLDER[value.preset]}
          wide
        />
      )}
      {has('accountId') && (
        <SyncInput
          id="settings-sync-s3-account-id"
          label={localeService.t('settings-ui.sync.account-id')}
          value={value.accountId}
          onChange={(accountId) => onChange({ accountId })}
          wide
        />
      )}
      {has('region') && (
        <SyncInput
          id="settings-sync-s3-region"
          label={localeService.t('settings-ui.sync.region')}
          value={value.region}
          onChange={(region) => onChange({ region })}
          placeholder={spec.defaultRegion}
          wide
        />
      )}

      <SyncInput
        id="settings-sync-s3-bucket"
        label={localeService.t('settings-ui.sync.bucket')}
        value={value.bucket}
        onChange={(bucket) => onChange({ bucket })}
      />
      <SyncInput
        id="settings-sync-s3-prefix"
        label={localeService.t('settings-ui.sync.prefix')}
        value={value.prefix}
        onChange={(prefix) => onChange({ prefix })}
        placeholder={DEFAULT_S3_PREFIX}
      />
      <SyncInput
        id="settings-sync-s3-access-key-id"
        label={localeService.t('settings-ui.sync.access-key-id')}
        value={value.accessKeyId}
        onChange={(accessKeyId) => onChange({ accessKeyId })}
      />
      <SyncInput
        id="settings-sync-s3-secret-access-key"
        label={localeService.t('settings-ui.sync.secret-access-key')}
        value={value.secretAccessKey}
        onChange={(secretAccessKey) => onChange({ secretAccessKey })}
        secret
      />

      {has('pathStyle') && (
        <Field
          orientation="horizontal"
          className="
            tm:items-center
            tm:sm:col-span-2
          "
        >
          <Switch
            id="settings-sync-s3-path-style"
            checked={value.pathStyle}
            onCheckedChange={(pathStyle) => onChange({ pathStyle })}
          />
          <FieldLabel htmlFor="settings-sync-s3-path-style" className={SYNC_FIELD_LABEL_CLASS}>
            {localeService.t('settings-ui.sync.path-style')}
          </FieldLabel>
        </Field>
      )}
    </>
  );
}
