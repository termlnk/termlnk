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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from './dialog';

function setViewportSize(width: number, height: number) {
  for (const [target, w, h] of [[window, 'innerWidth', 'innerHeight'], [document.documentElement, 'clientWidth', 'clientHeight']] as const) {
    Object.defineProperty(target, w, { configurable: true, value: width });
    Object.defineProperty(target, h, { configurable: true, value: height });
  }
}

function createDomRect(width: number, height: number): DOMRect {
  return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: height, width, height, toJSON: () => ({}) } as DOMRect;
}

function mockDialogContentRect(getRect: (el: HTMLElement) => DOMRect = () => createDomRect(960, 500)) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.dataset.slot === 'dialog-content' ? getRect(this) : createDomRect(0, 0);
  });
}

function getDialogContent(): HTMLDivElement | null {
  return document.body.querySelector('[data-slot="dialog-content"]');
}

describe('Dialog', () => {
  let container: HTMLDivElement;
  let root: Root;

  function renderDialog(open: boolean, title?: string) {
    act(() => {
      root.render(
        <Dialog open={open} draggable title={title} width={960}>
          <div>content</div>
        </Dialog>
      );
    });
  }

  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    setViewportSize(1200, 700);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps draggable dialogs inside the viewport after resize while closed', () => {
    mockDialogContentRect((el) => (el.isConnected ? createDomRect(960, 500) : createDomRect(0, 0)));

    renderDialog(true);
    expect(getDialogContent()?.style.left).toBe('120px');
    expect(getDialogContent()?.style.top).toBe('100px');

    renderDialog(false);
    setViewportSize(800, 600);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    renderDialog(true);

    expect(getDialogContent()?.style.left).toBe('16px');
    expect(getDialogContent()?.style.top).toBe('50px');
  });

  it('centers draggable dialogs in the full viewport regardless of workbench-content', () => {
    const workbenchContent = document.createElement('section');
    workbenchContent.dataset.uComp = 'workbench-content';
    document.body.appendChild(workbenchContent);
    Object.defineProperty(workbenchContent, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ ...createDomRect(1200, 662), top: 38, bottom: 700 }),
    });
    mockDialogContentRect();

    renderDialog(true);

    expect(getDialogContent()?.style.left).toBe('120px');
    expect(getDialogContent()?.style.top).toBe('100px');

    workbenchContent.remove();
  });

  it('detaches drag listeners and disconnects the resize observer when closed', () => {
    class MockResizeObserver {
      static instances: MockResizeObserver[] = [];
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      constructor() {
        MockResizeObserver.instances.push(this);
      }
    }
    vi.stubGlobal('ResizeObserver', MockResizeObserver);
    const addSpy = vi.spyOn(document, 'addEventListener');
    mockDialogContentRect();

    renderDialog(true);

    expect(addSpy.mock.calls.some(([type]) => type === 'mousemove')).toBe(false);
    expect(MockResizeObserver.instances.length).toBeGreaterThan(0);

    renderDialog(false);

    // A live observer would keep the detached dialog DOM tree alive.
    for (const instance of MockResizeObserver.instances) {
      expect(instance.disconnect).toHaveBeenCalled();
    }
  });

  it('restores userSelect on unmount mid-drag', () => {
    mockDialogContentRect();
    renderDialog(true, 'drag me');

    const handle = document.body.querySelector<HTMLElement>('[data-drag-handle="true"]');
    expect(handle).not.toBeNull();

    act(() => {
      handle?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: 200, clientY: 120 }));
    });
    expect(document.body.style.userSelect).toBe('none');

    // mouseup never reaches endDrag after unmount, so the effect teardown must restore it.
    act(() => {
      root.render(null);
    });
    expect(document.body.style.userSelect).toBe('');
  });
});
