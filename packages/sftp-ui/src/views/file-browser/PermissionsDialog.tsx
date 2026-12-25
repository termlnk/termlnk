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
import { Button, Checkbox, Dialog, DialogBody, useDependency } from '@termlnk/design';
import { useCallback, useState } from 'react';

interface IPermissionsDialogProps {
  filename: string;
  currentMode: number;
  onSubmit: (mode: number) => void;
  onCancel: () => void;
}

const PERMISSIONS = ['read', 'write', 'execute'];
const GROUPS = ['owner', 'group', 'others'];

export function PermissionsDialog({ filename, currentMode, onSubmit, onCancel }: IPermissionsDialogProps) {
  const localeService = useDependency(LocaleService);
  const [perms, setPerms] = useState(() => {
    const mode = currentMode & 0o777;
    const bits: boolean[][] = [];
    for (let g = 2; g >= 0; g--) {
      const group: boolean[] = [];
      for (let p = 2; p >= 0; p--) {
        group.push(((mode >> (g * 3 + p)) & 1) === 1);
      }
      bits.push(group);
    }
    return bits;
  });

  const handleToggle = useCallback((groupIdx: number, permIdx: number) => {
    setPerms((prev) => {
      const next = prev.map((g) => [...g]);
      next[groupIdx][permIdx] = !next[groupIdx][permIdx];
      return next;
    });
  }, []);

  const computeMode = useCallback((): number => {
    let mode = 0;
    for (let g = 0; g < 3; g++) {
      for (let p = 0; p < 3; p++) {
        if (perms[g][p]) {
          mode |= 1 << ((2 - g) * 3 + (2 - p));
        }
      }
    }
    return mode;
  }, [perms]);

  const handleSubmit = useCallback(() => {
    onSubmit(computeMode());
  }, [computeMode, onSubmit]);

  const octalValue = computeMode().toString(8).padStart(3, '0');

  return (
    <Dialog
      open
      width={360}
      title={localeService.t('sftp-ui.dialog.permissions.title')}
      description={filename}
      onClose={onCancel}
      footer={(
        <>
          <Button variant="outline" onClick={onCancel}>{localeService.t('sftp-ui.action.cancel')}</Button>
          <Button variant="primary" onClick={handleSubmit}>{localeService.t('sftp-ui.action.apply')}</Button>
        </>
      )}
    >
      <DialogBody className="tm:flex tm:flex-col tm:gap-2.5 tm:text-small">
        {GROUPS.map((group, gi) => (
          <div key={group} className="tm:grid tm:grid-cols-4 tm:items-center tm:gap-3">
            <span className="tm:font-medium tm:text-fg">
              {localeService.t(`sftp-ui.dialog.permissions.${group}`)}
            </span>
            {PERMISSIONS.map((permission, pi) => (
              <label key={permission} className="tm:flex tm:items-center tm:gap-1.5 tm:text-fg-muted">
                <Checkbox checked={perms[gi][pi]} onCheckedChange={() => handleToggle(gi, pi)} />
                {localeService.t(`sftp-ui.dialog.permissions.${permission}`)}
              </label>
            ))}
          </div>
        ))}

        <div className="tm:grid tm:grid-cols-4 tm:gap-3 tm:border-t tm:border-divider tm:pt-2.5">
          <span className="tm:font-medium tm:text-fg">{localeService.t('sftp-ui.dialog.permissions.octal')}</span>
          <span className="tm:font-mono tm:text-fg-muted">{octalValue}</span>
        </div>
      </DialogBody>
    </Dialog>
  );
}
