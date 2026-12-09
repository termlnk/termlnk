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

import type { IBootThemeConfig, ITheme, IUIConfigFields, ThemeMode } from '@termlnk/core';
import type { Observable } from 'rxjs';
import type { OSColorScheme } from '../color-scheme/color-scheme.service';
import { createIdentifier, DEFAULT_DARK_THEME_NAME, DEFAULT_LIGHT_THEME_NAME, Disposable, ILogService, INotificationService, IThemeService, IUIConfigService, readBootThemeConfig, toDisposable } from '@termlnk/core';
import { BehaviorSubject, combineLatest, distinctUntilChanged, map } from 'rxjs';
import { IColorSchemeService } from '../color-scheme/color-scheme.service';
import { IThemeRegistryService } from '../theme-registry/theme-registry.service';
import { resolveEffectiveThemeName } from './theme-resolver';

export interface IThemeModeService {
  readonly mode$: Observable<ThemeMode>;
  readonly mode: ThemeMode;

  readonly darkThemeName$: Observable<string>;
  readonly darkThemeName: string;

  readonly lightThemeName$: Observable<string>;
  readonly lightThemeName: string;

  readonly effectiveTheme$: Observable<ITheme | null>;

  setMode(mode: ThemeMode): Promise<void>;
  setDarkTheme(themeName: string): Promise<void>;
  setLightTheme(themeName: string): Promise<void>;
}
export const IThemeModeService = createIdentifier<IThemeModeService>('ui.theme-mode-service');

type ThemeField = keyof IBootThemeConfig;

interface IQueuedSetter {
  readonly kind: 'mode' | 'dark' | 'light';
  readonly value: string;
  readonly resolve: () => void;
  readonly reject: (err: Error) => void;
}

export class ThemeModeService extends Disposable implements IThemeModeService {
  private readonly _mode$ = new BehaviorSubject<ThemeMode>('auto');
  readonly mode$: Observable<ThemeMode> = this._mode$.asObservable();
  get mode(): ThemeMode { return this._mode$.getValue(); }

  private readonly _darkThemeName$ = new BehaviorSubject<string>(DEFAULT_DARK_THEME_NAME);
  readonly darkThemeName$: Observable<string> = this._darkThemeName$.asObservable();
  get darkThemeName(): string { return this._darkThemeName$.getValue(); }

  private readonly _lightThemeName$ = new BehaviorSubject<string>(DEFAULT_LIGHT_THEME_NAME);
  readonly lightThemeName$: Observable<string> = this._lightThemeName$.asObservable();
  get lightThemeName(): string { return this._lightThemeName$.getValue(); }

  readonly effectiveTheme$: Observable<ITheme | null>;

  private _initialized = false;
  private readonly _pendingSetters: IQueuedSetter[] = [];

  constructor(
    @IThemeService private readonly _themeService: IThemeService,
    @IColorSchemeService private readonly _colorSchemeService: IColorSchemeService,
    @IThemeRegistryService private readonly _themeRegistry: IThemeRegistryService,
    @IUIConfigService private readonly _uiConfigService: IUIConfigService,
    @ILogService private readonly _logService: ILogService,
    @INotificationService private readonly _notificationService: INotificationService
  ) {
    super();

    // Registry changes re-resolve so an extension theme that disappears falls back immediately.
    this.effectiveTheme$ = combineLatest([
      this._mode$,
      this._colorSchemeService.scheme$,
      this._darkThemeName$,
      this._lightThemeName$,
      this._themeRegistry.themes$,
    ]).pipe(
      map(([mode, scheme, darkName, lightName]) => {
        const themeName = resolveEffectiveThemeName(mode, scheme, darkName, lightName);
        return this._resolveWithFallback(themeName, mode === 'auto' ? scheme : mode);
      }),
      distinctUntilChanged((prev, next) => prev?.name === next?.name)
    );

    void this._initFromConfig();

    this.disposeWithMe(toDisposable(() => {
      this._mode$.complete();
      this._darkThemeName$.complete();
      this._lightThemeName$.complete();
      for (const pending of this._pendingSetters) {
        pending.reject(new Error('ThemeModeService disposed before init'));
      }
      this._pendingSetters.length = 0;
    }));
  }

  async setMode(mode: ThemeMode): Promise<void> {
    if (!this._initialized) {
      return this._enqueue('mode', mode);
    }
    if (this._mode$.getValue() === mode) {
      return;
    }
    this._mode$.next(mode);
    await this._persistField('themeMode', mode);
  }

  setDarkTheme(themeName: string): Promise<void> {
    return this._setSlot('dark', themeName);
  }

  setLightTheme(themeName: string): Promise<void> {
    return this._setSlot('light', themeName);
  }

  private async _setSlot(slot: 'dark' | 'light', themeName: string): Promise<void> {
    if (!this._initialized) {
      return this._enqueue(slot, themeName);
    }
    this._assertSlotType(themeName, slot);
    const subject = slot === 'dark' ? this._darkThemeName$ : this._lightThemeName$;
    if (subject.getValue() === themeName) {
      return;
    }
    subject.next(themeName);
    await this._persistField(slot === 'dark' ? 'darkThemeName' : 'lightThemeName', themeName);
  }

  private _assertSlotType(themeName: string, expected: 'dark' | 'light'): void {
    const theme = this._themeRegistry.resolveTheme(themeName);
    if (!theme) {
      throw new Error(`Unknown theme "${themeName}"`);
    }
    if (theme.type !== expected) {
      throw new Error(`Theme "${themeName}" has type "${theme.type}" but slot expects "${expected}"`);
    }
  }

  private _enqueue(kind: IQueuedSetter['kind'], value: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this._pendingSetters.push({ kind, value, resolve, reject });
    });
  }

  private async _flushPending(): Promise<void> {
    const pending = this._pendingSetters.splice(0);
    for (const setter of pending) {
      try {
        if (setter.kind === 'mode') {
          await this.setMode(setter.value as ThemeMode);
        } else {
          await this._setSlot(setter.kind, setter.value);
        }
        setter.resolve();
      } catch (err) {
        setter.reject(err instanceof Error ? err : new Error(String(err)));
      }
    }
  }

  private async _persistField<K extends ThemeField>(field: K, value: IUIConfigFields[K]): Promise<void> {
    try {
      await this._uiConfigService.set(field, value);
    } catch (err) {
      this._logService.error('[ThemeModeService]', `Failed to persist ${field}=${value}`, err);
      this._notificationService.notify({
        title: 'Theme setting not saved',
        body: `Could not persist "${field}". The change is applied in this session but may revert after restart.`,
        type: 'warning',
        source: 'application',
        transient: false,
      });
      throw err instanceof Error ? err : new Error(String(err));
    }
  }

  /**
   * Order matters: seed subjects, skip setTheme if boot config already applied the theme,
   * subscribe effectiveTheme$, then flip _initialized and flush queued setters.
   */
  private async _initFromConfig(): Promise<void> {
    try {
      const resolved = this._resolvePreferences(await readBootThemeConfig(this._uiConfigService));

      this._mode$.next(resolved.themeMode);
      this._darkThemeName$.next(resolved.darkThemeName);
      this._lightThemeName$.next(resolved.lightThemeName);

      const currentSchemeAtInit = this._colorSchemeService.scheme;
      const effectiveName = resolveEffectiveThemeName(
        resolved.themeMode,
        currentSchemeAtInit,
        resolved.darkThemeName,
        resolved.lightThemeName
      );
      const effectiveTheme = this._resolveWithFallback(effectiveName, resolved.themeMode === 'auto' ? currentSchemeAtInit : resolved.themeMode);

      const alreadyApplied = this._themeService.currentTheme?.name === effectiveTheme?.name;
      if (!alreadyApplied && effectiveTheme) {
        this._themeService.setTheme(effectiveTheme);
      }

      this.disposeWithMe(
        this.effectiveTheme$.subscribe((theme) => {
          if (this._themeService.currentTheme?.name === theme?.name) {
            return;
          }
          this._themeService.setTheme(theme);
        })
      );

      this._initialized = true;
      await this._flushPending();
    } catch (err) {
      this._logService.error('[ThemeModeService]', 'initFromConfig failed', err);
      this._initialized = true;
      for (const pending of this._pendingSetters.splice(0)) {
        pending.reject(err instanceof Error ? err : new Error(String(err)));
      }
    }
  }

  private _resolvePreferences(stored: IBootThemeConfig): IBootThemeConfig {
    return {
      themeMode: stored.themeMode,
      darkThemeName: this._validateSlot(stored.darkThemeName, 'dark', DEFAULT_DARK_THEME_NAME),
      lightThemeName: this._validateSlot(stored.lightThemeName, 'light', DEFAULT_LIGHT_THEME_NAME),
    };
  }

  private _validateSlot(themeName: string, expected: 'dark' | 'light', fallback: string): string {
    const theme = this._themeRegistry.resolveTheme(themeName);
    if (!theme) {
      this._logService.warn('[ThemeModeService]', `Stored ${expected} theme "${themeName}" unavailable; will fall back at resolve time`);
      // Keep the stored name in memory (sticky preference); resolver falls back if still missing at render.
      return themeName;
    }
    if (theme.type !== expected) {
      this._logService.warn('[ThemeModeService]', `Stored ${expected} theme "${themeName}" is type "${theme.type}"; using ${fallback}`);
      return fallback;
    }
    return themeName;
  }

  private _resolveWithFallback(themeName: string, slot: OSColorScheme): ITheme | null {
    const theme = this._themeRegistry.resolveTheme(themeName);
    if (theme) {
      return theme;
    }
    // Do not overwrite the stored slot: extension re-activation picks up the sticky preference.
    const fallbackName = slot === 'dark' ? DEFAULT_DARK_THEME_NAME : DEFAULT_LIGHT_THEME_NAME;
    return this._themeRegistry.resolveTheme(fallbackName);
  }
}
