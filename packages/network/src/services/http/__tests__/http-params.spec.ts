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

import { describe, expect, it } from 'vitest';
import { HTTPParams } from '../params';

describe('test class HTTPParams', () => {
  it.each([
    [undefined, ''],
    [{ key: 'value' }, 'key=value'],
    [{ key1: 'value1', key2: 'value2' }, 'key1=value1&key2=value2'],
    [{ key: ['value1', 'value2'] }, 'key=value1&key=value2'],
  ])('serializes %j as %j', (input, expected) => {
    expect(new HTTPParams(input).toString()).toBe(expected);
  });
});
