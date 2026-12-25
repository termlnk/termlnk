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

import { cn, Field, FieldContent, FieldLabel, Input } from '@termlnk/design';

interface ISyncInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  secret?: boolean;
  // Spans both columns of the settings grid.
  wide?: boolean;
}

export function SyncInput({ id, label, value, onChange, placeholder, secret = false, wide = false }: ISyncInputProps) {
  return (
    <Field className={cn({ 'tm:sm:col-span-2': wide })}>
      <FieldLabel htmlFor={id}>
        {label}
      </FieldLabel>
      <FieldContent>
        <Input
          id={id}
          type={secret ? 'password' : 'text'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={secret ? 'new-password' : 'off'}
          spellCheck={false}
        />
      </FieldContent>
    </Field>
  );
}
