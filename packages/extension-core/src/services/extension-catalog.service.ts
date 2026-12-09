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

import type { IExtensionCatalog, IExtensionCatalogService, IExtensionDescription, IExtensionInstallRequest } from '@termlnk/extension';
import type { Observable } from 'rxjs';
import { Disposable, generateRandomId, ILogService } from '@termlnk/core';
import { IExtensionDataService, IExtensionStateService, IExtensionStorageService } from '@termlnk/extension';
import { BehaviorSubject, combineLatest, filter } from 'rxjs';
import { IExtensionInstallService } from './extension-install.service';

type InstalledExtensions = ReadonlyMap<string, IExtensionDescription>;

export class ExtensionCatalogService extends Disposable implements IExtensionCatalogService {
  private readonly _epoch = generateRandomId();
  private _revision = 0;

  private readonly _installed$ = new BehaviorSubject<InstalledExtensions | null>(null);
  private readonly _catalog$ = new BehaviorSubject<IExtensionCatalog | null>(null);
  readonly catalog$: Observable<IExtensionCatalog> = this._catalog$.pipe(filter((catalog) => catalog !== null));

  private readonly _loaded: Promise<void>;

  constructor(
    @ILogService private readonly _logService: ILogService,
    @IExtensionStorageService private readonly _storageService: IExtensionStorageService,
    @IExtensionInstallService private readonly _installService: IExtensionInstallService,
    @IExtensionStateService private readonly _stateService: IExtensionStateService,
    @IExtensionDataService private readonly _dataService: IExtensionDataService
  ) {
    super();

    this.disposeWithMe(combineLatest([
      this._installed$.pipe(filter((installed) => installed !== null)),
      this._stateService.disabledExtensions$,
    ]).subscribe(([installed, disabled]) => {
      this._catalog$.next({
        epoch: this._epoch,
        revision: ++this._revision,
        extensions: [...installed.values()].map((description) => ({ description, enabled: !disabled.has(description.id) })),
      });
    }));

    this._loaded = this._load();
  }

  override dispose(): void {
    super.dispose();
    this._installed$.complete();
    this._catalog$.complete();
  }

  async install(request: IExtensionInstallRequest): Promise<IExtensionCatalog> {
    await this._loaded;
    const { extensionId, npmPackage, version } = request;
    await this._installService.npmInstall(npmPackage, version, extensionId);
    const description = (await this._storageService.scanExtensions()).find((d) => d.id === extensionId);
    if (!description) {
      throw new Error(`Installed extension not found after rescan: ${extensionId}`);
    }
    await this._stateService.enable(extensionId);
    this._update((installed) => installed.set(extensionId, description));
    return this._current();
  }

  async uninstall(extensionId: string): Promise<IExtensionCatalog> {
    await this._loaded;
    const description = this._installed().get(extensionId);
    if (!description) {
      return this._current();
    }

    if (description.isDev) {
      await this._stateService.removeDevExtensionPath(description.extensionPath);
    } else {
      await this._installService.removeExtension(extensionId);
    }
    this._update((installed) => installed.delete(extensionId));

    // After the catalog update, so clients drop the extension before the cleared permissions arrive.
    try {
      await this._dataService.clear(extensionId);
    } catch (err) {
      this._logService.error('[ExtensionCatalogService]', `Failed to clear stored data for ${extensionId}`, err);
    }
    return this._current();
  }

  async addDevExtension(path: string): Promise<IExtensionCatalog> {
    await this._loaded;
    const description = await this._storageService.scanLocalExtension(path);
    const existing = this._installed().get(description.id);
    if (existing && !existing.isDev) {
      throw new Error(`Extension ${description.id} is already installed`);
    }

    if (existing && existing.extensionPath !== description.extensionPath) {
      await this._stateService.removeDevExtensionPath(existing.extensionPath);
    }
    await this._stateService.addDevExtensionPath(description.extensionPath);
    await this._stateService.enable(description.id);
    this._update((installed) => installed.set(description.id, description));
    return this._current();
  }

  async removeDevExtension(extensionId: string): Promise<IExtensionCatalog> {
    await this._loaded;
    const description = this._installed().get(extensionId);
    if (description?.isDev) {
      await this._stateService.removeDevExtensionPath(description.extensionPath);
      this._update((installed) => installed.delete(extensionId));
    }
    return this._current();
  }

  async enable(extensionId: string): Promise<IExtensionCatalog> {
    await this._loaded;
    await this._stateService.enable(extensionId);
    return this._current();
  }

  async disable(extensionId: string): Promise<IExtensionCatalog> {
    await this._loaded;
    await this._stateService.disable(extensionId);
    return this._current();
  }

  async rescan(extensionId: string): Promise<IExtensionCatalog> {
    await this._loaded;
    const existing = this._installed().get(extensionId);
    if (!existing) {
      return this._current();
    }

    const description = existing.isDev
      ? await this._storageService.scanLocalExtension(existing.extensionPath)
      : (await this._storageService.scanExtensions()).find((d) => d.id === extensionId);
    this._update((installed) => {
      installed.delete(extensionId);
      if (description) {
        installed.set(description.id, description);
      }
    });
    return this._current();
  }

  private async _load(): Promise<void> {
    await this._stateService.load();

    const installed = new Map<string, IExtensionDescription>();
    for (const description of await this._storageService.scanExtensions()) {
      installed.set(description.id, description);
    }

    for (const devPath of this._stateService.getDevExtensionPaths()) {
      try {
        const description = await this._storageService.scanLocalExtension(devPath);
        if (installed.has(description.id)) {
          this._logService.warn('[ExtensionCatalogService]', `Ignoring dev extension ${description.id} at ${devPath}: already installed`);
          continue;
        }
        installed.set(description.id, description);
      } catch (err) {
        this._logService.warn('[ExtensionCatalogService]', `Failed to scan dev extension at ${devPath}`, err);
        await this._stateService.removeDevExtensionPath(devPath)
          .catch((removeErr) => this._logService.error('[ExtensionCatalogService]', `Failed to forget dev path ${devPath}`, removeErr));
      }
    }

    this._installed$.next(installed);
  }

  private _installed(): InstalledExtensions {
    return this._installed$.getValue() ?? new Map();
  }

  private _update(mutate: (installed: Map<string, IExtensionDescription>) => void): void {
    const next = new Map(this._installed());
    mutate(next);
    this._installed$.next(next);
  }

  private _current(): IExtensionCatalog {
    const catalog = this._catalog$.getValue();
    if (!catalog) {
      throw new Error('Extension catalog is not loaded');
    }
    return catalog;
  }
}
