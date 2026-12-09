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

import type { IDisposable } from '@termlnk/core';
import type { ICreateWindowOptions, IWindowManagerService, IWindowState } from '@termlnk/electron';
import type { Event } from 'electron';
import type { Observable } from 'rxjs';
import { merge, Platform, platform, RxDisposable, toDisposable, URI } from '@termlnk/core';
import { WindowEvent } from '@termlnk/electron';
import { app, BrowserWindow } from 'electron';
import { filter, map, Subject } from 'rxjs';
import { DEFAULT_WINDOW_OPTIONS } from '../../config/config';

const EVENTS_WITHOUT_STATE = [
  WindowEvent.Focus,
  WindowEvent.Blur,
  WindowEvent.Show,
  WindowEvent.Hide,
  WindowEvent.ReadyToShow,
  WindowEvent.Moved,
  WindowEvent.WillMove,
  WindowEvent.Resized,
];

const EVENTS_WITH_STATE = [
  WindowEvent.Maximize,
  WindowEvent.Unmaximize,
  WindowEvent.Minimize,
  WindowEvent.Restore,
  WindowEvent.Move,
  WindowEvent.Resize,
  WindowEvent.AlwaysOnTopChanged,
];

export class WindowManagerService extends RxDisposable implements IWindowManagerService {
  private readonly _windowMap: Map<number, BrowserWindow> = new Map();
  private readonly _windowDisposable = new Map<number, IDisposable>();

  private readonly _windowEvent$ = new Subject<Map<number, WindowEvent>>();
  readonly windowEvent$ = this._windowEvent$.asObservable();

  private readonly _windowState$ = new Subject<Map<number, IWindowState>>();
  readonly windowState$ = this._windowState$.asObservable();

  private readonly _windowCreated$ = new Subject<number>();
  readonly windowCreated$ = this._windowCreated$.asObservable();

  private readonly _windowClosed$ = new Subject<number>();
  readonly windowClosed$ = this._windowClosed$.asObservable();

  private _closeInterceptor: ((windowId: number) => boolean) | null = null;

  // Lets the close interceptor allow real closes instead of hiding to tray.
  private _isQuitting = false;

  // A quit prevented by another listener (e.g. an extension's app.willQuit) is not a quit.
  private readonly _onBeforeQuit = (event: Electron.Event) => {
    if (!event.defaultPrevented) {
      this.markWillQuit();
    }
  };

  constructor() {
    super();

    app.on('browser-window-created', this._onWindowCreated);
    app.on('before-quit', this._onBeforeQuit);
    this.disposeWithMe(toDisposable(() => {
      app.off('browser-window-created', this._onWindowCreated);
      app.off('before-quit', this._onBeforeQuit);
    }));
  }

  override dispose() {
    super.dispose();
    this._closeInterceptor = null;
    this._windowDisposable.forEach((d) => d.dispose());
    this._windowDisposable.clear();
    this._windowMap.clear();
    this._windowState$.complete();
    this._windowEvent$.complete();
    this._windowCreated$.complete();
    this._windowClosed$.complete();
  }

  setCloseInterceptor(interceptor: (windowId: number) => boolean): IDisposable {
    this._closeInterceptor = interceptor;
    return toDisposable(() => {
      if (this._closeInterceptor === interceptor) {
        this._closeInterceptor = null;
      }
    });
  }

  get isQuitting(): boolean {
    return this._isQuitting;
  }

  // Squirrel.Mac closes all windows before app.quit(), so without this flag the
  // close-to-tray interceptor would hide them and stall the install.
  markWillQuit(): void {
    this._isQuitting = true;
  }

  async getCurrentWindowId(): Promise<number> {
    throw new Error('getCurrentWindowId should be called through RPC context');
  }

  async createWindow(url: string, options?: ICreateWindowOptions): Promise<number> {
    const window = new BrowserWindow(merge({}, DEFAULT_WINDOW_OPTIONS, this._getWindowOptions(), options));
    await this._loadContent(window, url);
    return window.id;
  }

  async hasWindow(id: number): Promise<boolean> {
    return this._windowMap.has(id);
  }

  async showWindow(id: number): Promise<void> {
    this._windowMap.get(id)?.show();
  }

  async hideWindow(id: number): Promise<void> {
    this._windowMap.get(id)?.hide();
  }

  async focusWindow(id: number): Promise<void> {
    const window = this._windowMap.get(id);
    if (!window) {
      return;
    }
    if (window.isMinimized()) {
      window.restore();
    }
    if (!window.isVisible()) {
      window.show();
    }
    window.focus();
  }

  async maximizeWindow(id: number): Promise<void> {
    const window = this._windowMap.get(id);
    if (window && !window.isMaximized()) {
      window.maximize();
    }
  }

  async toggleMaximizeWindow(id: number): Promise<void> {
    const window = this._windowMap.get(id);
    if (!window) {
      return;
    }
    if (window.isMaximized()) {
      window.unmaximize();
    } else {
      window.maximize();
    }
  }

  async toggleFullScreen(id: number): Promise<void> {
    const window = this._windowMap.get(id);
    window?.setFullScreen(!window.isFullScreen());
  }

  async minimizeWindow(id: number): Promise<void> {
    const window = this._windowMap.get(id);
    if (window && !window.isMinimized()) {
      window.minimize();
    }
  }

  async closeWindow(id: number): Promise<void> {
    this._windowMap.get(id)?.close();
  }

  async destroyWindow(id: number): Promise<void> {
    this._windowMap.get(id)?.destroy();
  }

  async setAlwaysOnTop(id: number, flag: boolean): Promise<void> {
    this._windowMap.get(id)?.setAlwaysOnTop(flag);
  }

  async setOpacity(id: number, opacity: number): Promise<void> {
    this._windowMap.get(id)?.setOpacity(Math.min(1, Math.max(0, opacity)));
  }

  async setVibrancy(id: number, type: string | null): Promise<void> {
    this._windowMap.get(id)?.setVibrancy(type as any);
  }

  async setBackgroundMaterial(id: number, material: string): Promise<void> {
    this._windowMap.get(id)?.setBackgroundMaterial(material as any);
  }

  async getWindowState(id: number): Promise<IWindowState> {
    if (!this._windowMap.has(id)) {
      throw new Error(`window ${id} not found`);
    }
    return this._getWindowState(id);
  }

  getWindowState$(id: number): Observable<IWindowState> {
    return this._windowState$.pipe(
      map((m) => m.get(id)),
      filter((state): state is IWindowState => state !== undefined)
    );
  }

  onWindowEvent$(id: number, event?: WindowEvent): Observable<WindowEvent> {
    return this._windowEvent$.pipe(
      map((m) => m.get(id)),
      filter((e): e is WindowEvent => e !== undefined && (!event || e === event))
    );
  }

  private readonly _onWindowCreated = (_event: Event, browserWindow: BrowserWindow): void => {
    const id = browserWindow.id;
    this._windowMap.set(id, browserWindow);
    this._windowDisposable.set(id, this._listenWindowEvent(browserWindow));
    this._windowEvent$.next(new Map([[id, WindowEvent.Created]]));
    this._windowCreated$.next(id);

    if (platform === Platform.Mac) {
      browserWindow.setWindowButtonVisibility(false);
    }
  };

  private _listenWindowEvent(window: BrowserWindow): IDisposable {
    const id = window.id;

    const emit = (event: WindowEvent) => {
      this._windowEvent$.next(new Map([[id, event]]));
    };
    const emitWithState = (event: WindowEvent) => {
      emit(event);
      this._windowState$.next(new Map([[id, this._getWindowState(id)]]));
    };

    const events: Partial<Record<WindowEvent, Function>> = {
      [WindowEvent.Close]: (event: Event) => {
        if (this._closeInterceptor?.(id)) {
          event.preventDefault();
          return;
        }
        this._windowDisposable.get(id)?.dispose();
        emit(WindowEvent.Close);
      },
      [WindowEvent.Closed]: () => {
        this._windowMap.delete(id);
        emit(WindowEvent.Closed);
        this._windowClosed$.next(id);
      },
      [WindowEvent.EnterFullScreen]: () => {
        window.setWindowButtonVisibility(true);
        emitWithState(WindowEvent.EnterFullScreen);
      },
      [WindowEvent.LeaveFullScreen]: () => {
        window.setWindowButtonVisibility(false);
        emitWithState(WindowEvent.LeaveFullScreen);
      },
    };
    for (const event of EVENTS_WITHOUT_STATE) {
      events[event] = () => emit(event);
    }
    for (const event of EVENTS_WITH_STATE) {
      events[event] = () => emitWithState(event);
    }

    for (const [event, handler] of Object.entries(events)) {
      window.on(event as any, handler as any);
    }

    return toDisposable(() => {
      for (const [event, handler] of Object.entries(events)) {
        window.off(event as any, handler as any);
      }
    });
  }

  private _getWindowState(id: number): IWindowState {
    const window = this._windowMap.get(id)!;
    return {
      id,
      fullScreen: window.isFullScreen(),
      focusable: window.isFocusable(),
      minimizable: window.isMinimizable(),
      maximizable: window.isMaximizable(),
      isMaximized: window.isMaximized(),
      alwaysOnTop: window.isAlwaysOnTop(),
      bounds: window.getBounds(),
    };
  }

  // URI.parse treats a Windows drive letter ("C:/foo") as a scheme, so detect paths before parsing.
  private async _loadContent(window: BrowserWindow, url: string): Promise<void> {
    if (/^[a-z]:[/\\]/i.test(url)) {
      await window.loadFile(url);
      return;
    }

    const parsed = URI.parse(url);
    if (parsed.scheme === 'file') {
      await window.loadFile(parsed.fsPath);
    } else if (!parsed.scheme) {
      await window.loadFile(url);
    } else {
      await window.loadURL(url);
    }
  }

  private _getWindowOptions(): ICreateWindowOptions {
    switch (platform) {
      case Platform.Windows:
        return {
          frame: false,
          thickFrame: true,
          backgroundColor: '#101216',
        };
      case Platform.Linux:
        return {
          frame: false,
          // Linux needs native window transparency (plus a compositor) for CSS transparent backgrounds.
          transparent: true,
          backgroundColor: '#00000000',
        };
      case Platform.Mac:
        return {
          titleBarStyle: 'hiddenInset',
          vibrancy: 'sidebar',
          visualEffectState: 'followWindow',
          transparent: true,
        };
      default:
        return {
          frame: false,
        };
    }
  }
}
