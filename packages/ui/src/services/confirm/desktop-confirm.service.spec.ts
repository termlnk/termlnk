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

import type { Injector } from '@termlnk/core';
import type { IConfirmPartOptions } from '../../views/components/confirm-part/interface';
import type { IUIPartsService } from '../parts/parts.service';
import { toDisposable } from '@termlnk/core';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { DesktopConfirmService } from './desktop-confirm.service';

function createService() {
  const parts = { registerComponent: () => toDisposable(() => {}) } as unknown as IUIPartsService;
  return new DesktopConfirmService({} as Injector, parts);
}

const options = (id: string): IConfirmPartOptions => ({ id, title: { title: id } });

describe('DesktopConfirmService', () => {
  it('delivers a confirm opened before the view subscribes', async () => {
    const service = createService();
    const result = service.confirm(options('a'));

    const [pending] = await firstValueFrom(service.confirmOptions$);
    expect(pending).toMatchObject({ id: 'a', visible: true });

    pending.onConfirm?.();
    await expect(result).resolves.toBe(true);
    await expect(firstValueFrom(service.confirmOptions$)).resolves.toEqual([]);
  });

  it('emits a new list for each change', () => {
    const service = createService();
    const emitted: IConfirmPartOptions[][] = [];
    service.confirmOptions$.subscribe((list) => emitted.push(list));

    service.open(options('a'));
    service.open(options('b'));
    service.close('a');

    expect(new Set(emitted).size).toBe(4);
    expect(emitted.at(-1)?.map(({ id, visible }) => [id, visible])).toEqual([['a', false], ['b', true]]);
  });
});
