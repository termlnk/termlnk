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

import type { Root } from 'react-dom/client';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Tabs, TabsList, TabsTrigger } from './tabs';

describe('TabsTrigger', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root.render(
        <Tabs defaultValue="a">
          <TabsList>
            <TabsTrigger value="a">A</TabsTrigger>
            <TabsTrigger value="b">B</TabsTrigger>
          </TabsList>
        </Tabs>
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function press(init: MouseEventInit): string | null {
    const second = container.querySelectorAll('[role="tab"]')[1];
    act(() => {
      second.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, ...init }));
    });
    return second.getAttribute('aria-selected');
  }

  it('activates on a primary press only', () => {
    expect(press({ button: 2 })).toBe('false');
    expect(press({ button: 0, ctrlKey: true })).toBe('false');
    expect(press({ button: 0 })).toBe('true');
  });
});
