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

import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeWindowManagerService, NoopLogService } from './test-helpers';

// fromEvent(app, ...) needs a real EventEmitter; `app.dock` mimics macOS so the
// reveal path exercises dock.show() on darwin test runners.
vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events');
  const app = new EventEmitter();
  (app as unknown as { dock: { show: () => Promise<void> } }).dock = { show: () => Promise.resolve() };
  return { app };
});

const { app } = await import('electron');
const { SingleInstanceController } = await import('../controllers/single-instance.controller');

function createBed() {
  const windowManager = new FakeWindowManagerService();
  const controller = new SingleInstanceController(windowManager, new NoopLogService());
  return { windowManager, controller };
}

describe('SingleInstanceController', () => {
  let controller: { dispose: () => void } | undefined;

  afterEach(() => {
    controller?.dispose();
    controller = undefined;
    (app as unknown as { removeAllListeners: () => void }).removeAllListeners();
  });

  it.each(['activate', 'second-instance'])('reveals the main window on %s', async (event) => {
    const bed = createBed();
    controller = bed.controller;
    bed.windowManager.windowCreatedSubject.next(7);

    app.emit(event);
    await vi.waitFor(() => expect(bed.windowManager.focusWindow).toHaveBeenCalledWith(7));
  });

  it('ignores activate before the main window exists', async () => {
    const bed = createBed();
    controller = bed.controller;

    app.emit('activate');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(bed.windowManager.focusWindow).not.toHaveBeenCalled();
  });
});
