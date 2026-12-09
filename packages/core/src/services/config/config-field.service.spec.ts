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

import type { IConfigFieldStorage } from './config-field.service';
import { firstValueFrom, Subject, take, toArray } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ConfigFieldService } from './config-field.service';

interface IFields {
  size: { value: number };
}

const KEY = 'test.config';

function normalize<K extends keyof IFields & string>(_field: K, value: unknown): IFields[K] {
  const raw = (value as { value?: unknown } | null)?.value;
  return { value: typeof raw === 'number' ? Math.min(10, raw) : 1 };
}

class TestFieldService extends ConfigFieldService<IFields> {}

function createTestBed(stored: unknown = null) {
  const changed$ = new Subject<{ key: string; subKey?: string }>();
  const store = new Map<string, unknown>([['size', stored]]);
  const storage: IConfigFieldStorage = {
    getField: vi.fn(async (_key: string, field: string) => store.get(field) ?? null),
    setField: vi.fn(async (_key: string, field: string, value: unknown) => {
      store.set(field, value);
    }),
    changed$,
  };
  const onReadError = vi.fn();
  const service = new TestFieldService(storage, KEY, normalize, onReadError);
  return { service, storage, store, changed$, onReadError };
}

describe('ConfigFieldService', () => {
  it('normalizes stored values and falls back to defaults on read failure', async () => {
    const { service, storage, onReadError } = createTestBed({ value: 42 });
    expect(await service.get('size')).toEqual({ value: 10 });

    vi.mocked(storage.getField).mockRejectedValueOnce(new Error('offline'));
    expect(await service.get('size')).toEqual({ value: 1 });
    expect(onReadError).toHaveBeenCalledOnce();
  });

  it('persists the normalized value under the owning key', async () => {
    const { service, storage } = createTestBed();
    expect(await service.set('size', { value: 99 })).toEqual({ value: 10 });
    expect(storage.setField).toHaveBeenCalledWith(KEY, 'size', { value: 10 });
  });

  it('emits the current value, then re-reads on changes to its field or the whole key', async () => {
    const { service, store, changed$ } = createTestBed({ value: 2 });
    const values = firstValueFrom(service.watch('size').pipe(take(3), toArray()));
    const flush = () => new Promise((resolve) => setTimeout(resolve));

    await flush();
    store.set('size', { value: 3 });
    changed$.next({ key: 'other.config', subKey: 'size' });
    changed$.next({ key: KEY, subKey: 'other' });
    changed$.next({ key: KEY, subKey: 'size' });
    await flush();
    store.set('size', { value: 4 });
    changed$.next({ key: KEY });

    expect(await values).toEqual([{ value: 2 }, { value: 3 }, { value: 4 }]);
  });
});
