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

import type { IExtensionHookService } from '@termlnk/extension';
import type { WindowManagerService } from '../services/window-manager/window-manager.service';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NoopLogService } from './test-helpers';

const openWindows: unknown[] = [];

vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events');
  const app = Object.assign(new EventEmitter(), { quit: vi.fn() });
  return { app, BrowserWindow: { getAllWindows: () => openWindows } };
});

const { app } = await import('electron');
const { AppQuitHookController } = await import('../controllers/app-quit-hook.controller');

const quit = app.quit as unknown as ReturnType<typeof vi.fn>;

function createBed(options: { cancel: boolean; isQuitting?: boolean }) {
  const hooks = {
    hasListeners: () => true,
    notify: vi.fn(),
    intercept: vi.fn(async () => ({ cancel: options.cancel })),
  };
  const windowManager = { isQuitting: options.isQuitting ?? false } as WindowManagerService;
  const controller = new AppQuitHookController(windowManager, new NoopLogService(), hooks as unknown as IExtensionHookService);
  return { hooks, controller };
}

function emitBeforeQuit(): { preventDefault: ReturnType<typeof vi.fn> } {
  const event = { preventDefault: vi.fn() };
  app.emit('before-quit', event);
  return event;
}

describe('AppQuitHookController', () => {
  let controller: { dispose: () => void } | undefined;

  afterEach(() => {
    controller?.dispose();
    openWindows.length = 0;
    quit.mockClear();
  });

  it('holds a quit while a window is open and honours cancel', async () => {
    openWindows.push({});
    const bed = createBed({ cancel: true });
    controller = bed.controller;

    expect(emitBeforeQuit().preventDefault).toHaveBeenCalled();
    await vi.waitFor(() => expect(bed.hooks.intercept).toHaveBeenCalled());
    await Promise.resolve();

    expect(quit).not.toHaveBeenCalled();
  });

  it('resumes the quit once no extension cancels it', async () => {
    openWindows.push({});
    const bed = createBed({ cancel: false });
    controller = bed.controller;

    emitBeforeQuit();
    await vi.waitFor(() => expect(quit).toHaveBeenCalledTimes(1));

    expect(emitBeforeQuit().preventDefault).not.toHaveBeenCalled();
  });

  it.each([
    ['an updater install', { isQuitting: true, windows: 1 }],
    ['the quit after the last window closed', { isQuitting: false, windows: 0 }],
  ])('only announces %s', (_label, { isQuitting, windows }) => {
    for (let i = 0; i < windows; i++) {
      openWindows.push({});
    }
    const bed = createBed({ cancel: true, isQuitting });
    controller = bed.controller;

    expect(emitBeforeQuit().preventDefault).not.toHaveBeenCalled();
    expect(bed.hooks.notify).toHaveBeenCalledWith('app.willQuit', {});
    expect(bed.hooks.intercept).not.toHaveBeenCalled();
  });
});
