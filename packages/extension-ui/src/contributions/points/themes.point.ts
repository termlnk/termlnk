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

import type { ITheme } from '@termlnk/core';
import type { IContributedTheme, IContributionPoint, IExtensionDescription } from '@termlnk/extension';
import type { z } from 'zod';
import { ILogService, toDisposable } from '@termlnk/core';
import { contributedThemesSchema } from '@termlnk/extension';
import { IExtensionManagementService } from '@termlnk/rpc-client';
import { IThemeRegistryService } from '@termlnk/ui';

/**
 * Adds contributed themes to the app theme registry under `<extensionId>/<themeId>`. Removing a
 * theme that is in use makes the theme-mode service fall back to the default for that slot while
 * keeping the stored preference, so re-enabling the extension restores it.
 */
export class ThemesPoint implements IContributionPoint<IContributedTheme[]> {
  readonly name = 'themes';
  readonly schema: z.ZodType<IContributedTheme[]> = contributedThemesSchema;

  constructor(
    @IExtensionManagementService private readonly _extensionManagementService: IExtensionManagementService,
    @IThemeRegistryService private readonly _themeRegistry: IThemeRegistryService,
    @ILogService private readonly _logService: ILogService
  ) {}

  apply(description: IExtensionDescription, themes: IContributedTheme[]): ReturnType<IContributionPoint<IContributedTheme[]>['apply']> {
    const names = themes.map((theme) => `${description.id}/${theme.id}`);
    let disposed = false;

    themes.forEach((theme, index) => {
      void this._loadTheme(description, theme, names[index]).then((loaded) => {
        if (loaded && !disposed) {
          this._themeRegistry.addTheme(names[index], loaded);
        }
      });
    });

    return toDisposable(() => {
      disposed = true;
      for (const name of names) {
        this._themeRegistry.removeTheme(name);
      }
    });
  }

  private async _loadTheme(description: IExtensionDescription, theme: IContributedTheme, name: string): Promise<ITheme | null> {
    try {
      const raw = await this._extensionManagementService.readExtensionFile(description.id, theme.path);
      const parsed = JSON.parse(raw) as Partial<ITheme>;
      if (typeof parsed.base_30 !== 'object' || parsed.base_30 === null) {
        throw new Error('missing base_30 colors');
      }
      return {
        name,
        displayName: theme.label,
        type: theme.uiTheme ?? (parsed.type === 'light' ? 'light' : 'dark'),
        base_30: parsed.base_30,
        base_16: parsed.base_16 ?? {},
      };
    } catch (err) {
      this._logService.error('[ThemesPoint]', `Failed to load theme "${theme.id}" from ${description.id} (${theme.path})`, err);
      return null;
    }
  }
}
