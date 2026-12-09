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

import type { IConfigFieldService } from '@termlnk/core';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Optimistic local state over one persisted config field; watch updates are held back while writes are in flight. */
export function useConfigField<TFields extends object, K extends keyof TFields & string>(
  service: IConfigFieldService<TFields>,
  field: K,
  initial: TFields[K]
): [TFields[K], (next: TFields[K]) => void] {
  const [value, setValue] = useState<TFields[K]>(initial);
  const pendingWritesRef = useRef(0);

  useEffect(() => {
    const sub = service.watch(field).subscribe((stored) => {
      if (pendingWritesRef.current === 0) {
        setValue(() => stored);
      }
    });
    return () => sub.unsubscribe();
  }, [service, field]);

  const update = useCallback((next: TFields[K]) => {
    setValue(() => next);
    pendingWritesRef.current += 1;
    void service.set(field, next)
      .catch(() => service.get(field))
      .then((stored) => {
        pendingWritesRef.current -= 1;
        if (pendingWritesRef.current === 0) {
          setValue(() => stored);
        }
      });
  }, [service, field]);

  return [value, update];
}
