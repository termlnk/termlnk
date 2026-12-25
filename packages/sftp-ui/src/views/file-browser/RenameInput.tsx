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

import { LocaleService } from '@termlnk/core';
import { Button, Dialog, DialogBody, Input, useDependency } from '@termlnk/design';
import { useCallback, useState } from 'react';

interface IRenameInputProps {
  currentName: string;
  onSubmit: (newName: string) => void;
  onCancel: () => void;
}

export function RenameInput({ currentName, onSubmit, onCancel }: IRenameInputProps) {
  const localeService = useDependency(LocaleService);
  const [value, setValue] = useState(currentName);

  const handleSubmit = useCallback(() => {
    const trimmed = value.trim();
    if (trimmed && trimmed !== currentName) {
      onSubmit(trimmed);
    } else {
      onCancel();
    }
  }, [value, currentName, onSubmit, onCancel]);

  return (
    <Dialog
      open
      width={400}
      title={localeService.t('sftp-ui.dialog.rename.title')}
      description={currentName}
      onClose={onCancel}
      footer={(
        <>
          <Button variant="outline" onClick={onCancel}>{localeService.t('sftp-ui.action.cancel')}</Button>
          <Button variant="primary" onClick={handleSubmit} disabled={!value.trim()}>
            {localeService.t('sftp-ui.action.rename')}
          </Button>
        </>
      )}
    >
      <DialogBody>
        <Input
          autoFocus
          value={value}
          aria-label={localeService.t('sftp-ui.dialog.rename.label')}
          onChange={(e) => setValue(e.target.value)}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handleSubmit();
            }
          }}
        />
      </DialogBody>
    </Dialog>
  );
}
