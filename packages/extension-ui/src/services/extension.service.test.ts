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

import type { IDisposable, ILogService } from '@termlnk/core';
import type { ExtensionPermission, IActivatedExtension, IContributionRegistry, IExtensionCatalog, IExtensionCatalogService, IExtensionDataService, IExtensionDescription, IExtensionHostService, IExtensionPermissionChange, PermissionGrant } from '@termlnk/extension';
import { toDisposable } from '@termlnk/core';
import { ExtensionLifecycleService, ExtensionStatus, PermissionService } from '@termlnk/extension';
import { asyncScheduler, BehaviorSubject, observeOn, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ExtensionRuntimeService } from './extension-runtime.service';
import { ExtensionService } from './extension.service';

const EXTENSION_ID = 'acme.widgets';
const PERMISSIONS: ExtensionPermission[] = ['ui:statusBar', 'ui:components', 'tools:register'];

const DESCRIPTION: IExtensionDescription = {
  id: EXTENSION_ID,
  extensionPath: '/ext/acme.widgets',
  status: ExtensionStatus.Discovered,
  manifest: {
    id: EXTENSION_ID,
    name: 'Widgets',
    version: '1.0.0',
    main: './index.js',
    engines: { termlnk: '*' },
    activationEvents: ['*'],
    permissions: PERMISSIONS,
    contributes: { themes: [] },
  },
};

/** Stands in for a loaded module: registers what its permissions allow, like `PluginContext` does. */
class FakeHost implements IExtensionHostService {
  readonly statusBarItems = new Set<string>();
  readonly components = new Set<string>();
  activations = 0;
  private _registrations: IDisposable[] = [];

  constructor(private readonly _permissions: PermissionService, private readonly _runtime: ExtensionRuntimeService) {}

  get isActive(): boolean {
    return this._registrations.length > 0;
  }

  async activateExtension(desc: IExtensionDescription): Promise<IActivatedExtension> {
    this.activations++;
    this._tryRegister('ui:statusBar', () => this._track(this.statusBarItems, 'status'));
    this._tryRegister('ui:components', () => this._track(this.components, 'panel'));
    this._tryRegister('tools:register', () => this._runtime.register(
      { kind: 'tool', extensionId: desc.id, id: 'count', descriptor: { description: 'Count', inputSchema: { type: 'object' } } },
      async () => 'ok'
    ));
    return { id: desc.id, exports: {}, context: {}, module: {} } as unknown as IActivatedExtension;
  }

  async deactivateExtension(): Promise<void> {
    for (const registration of this._registrations.splice(0)) {
      registration.dispose();
    }
  }

  private _tryRegister(permission: ExtensionPermission, register: () => IDisposable): void {
    try {
      this._permissions.require(EXTENSION_ID, permission);
      this._registrations.push(register());
    } catch {
      // Extensions are expected to degrade when a permission is denied.
    }
  }

  private _track(set: Set<string>, id: string): IDisposable {
    set.add(id);
    return toDisposable(() => set.delete(id));
  }
}

/** Main's permission store; like the tRPC subscription, changes reach clients asynchronously and in order. */
class FakeDataService {
  readonly decisions = new Map<ExtensionPermission, PermissionGrant>();
  readonly permissionChanged = new Subject<IExtensionPermissionChange>();
  readonly permissionChanged$ = this.permissionChanged.pipe(observeOn(asyncScheduler));

  async getPermissionDecisions(): Promise<Partial<Record<ExtensionPermission, PermissionGrant>>> {
    return Object.fromEntries(this.decisions);
  }

  async setPermissionDecision(extensionId: string, permission: ExtensionPermission, decision: PermissionGrant): Promise<void> {
    const before = this.decisions.get(permission) ?? 'granted';
    this.decisions.set(permission, decision);
    if (before !== decision) {
      this.permissionChanged.next({ extensionId, permission, decision });
    }
  }

  async clear(extensionId: string): Promise<void> {
    for (const [permission, decision] of this.decisions) {
      if (decision === 'denied') {
        this.permissionChanged.next({ extensionId, permission, decision: 'granted' });
      }
    }
    this.decisions.clear();
  }
}

/** Main's catalog: mutations resolve with the new catalog, the stream reaches clients asynchronously. */
class FakeCatalogService implements IExtensionCatalogService {
  private readonly _installed = new Map<string, IExtensionDescription>();
  private readonly _disabled = new Set<string>();
  private _revision = 0;
  private readonly _catalog$ = new BehaviorSubject<IExtensionCatalog>(this._snapshot());
  readonly catalog$ = this._catalog$.pipe(observeOn(asyncScheduler));

  constructor(private readonly _data: FakeDataService) {}

  async install(): Promise<IExtensionCatalog> {
    this._installed.set(EXTENSION_ID, DESCRIPTION);
    this._disabled.delete(EXTENSION_ID);
    return this._publish();
  }

  async uninstall(extensionId: string): Promise<IExtensionCatalog> {
    this._installed.delete(extensionId);
    const catalog = this._publish();
    await this._data.clear(extensionId);
    return catalog;
  }

  async enable(extensionId: string): Promise<IExtensionCatalog> {
    this._disabled.delete(extensionId);
    return this._publish();
  }

  async disable(extensionId: string): Promise<IExtensionCatalog> {
    this._disabled.add(extensionId);
    return this._publish();
  }

  async rescan(): Promise<IExtensionCatalog> {
    return this._catalog$.getValue();
  }

  addDevExtension(): Promise<IExtensionCatalog> {
    throw new Error('unused');
  }

  removeDevExtension(): Promise<IExtensionCatalog> {
    throw new Error('unused');
  }

  private _publish(): IExtensionCatalog {
    const catalog = this._snapshot();
    this._catalog$.next(catalog);
    return catalog;
  }

  private _snapshot(): IExtensionCatalog {
    return {
      epoch: 'main',
      revision: ++this._revision,
      extensions: [...this._installed.values()].map((description) => ({
        description: structuredClone(description),
        enabled: !this._disabled.has(description.id),
      })),
    };
  }
}

interface IClient {
  readonly service: ExtensionService;
  readonly host: FakeHost;
  readonly permissions: PermissionService;
  readonly runtime: ExtensionRuntimeService;
  readonly contributions: Set<string>;
  dispose(): void;
}

const logService = { log: () => {}, warn: () => {}, error: () => {}, debug: () => {} } as unknown as ILogService;

async function createClient(catalog: FakeCatalogService, data: FakeDataService): Promise<IClient> {
  const permissions = new PermissionService();
  const runtime = new ExtensionRuntimeService(permissions);
  const host = new FakeHost(permissions, runtime);
  const contributions = new Set<string>();
  const contributionRegistry = {
    registerContributions: (desc: IExtensionDescription) => {
      contributions.add(desc.id);
      return toDisposable(() => contributions.delete(desc.id));
    },
    unregisterContributions: (id: string) => contributions.delete(id),
  } as unknown as IContributionRegistry;

  const service = new ExtensionService(
    logService,
    catalog,
    host,
    contributionRegistry,
    new ExtensionLifecycleService(),
    permissions,
    data as unknown as IExtensionDataService
  );
  await service.initialize();

  return {
    service,
    host,
    permissions,
    runtime,
    contributions,
    dispose: () => {
      service.dispose();
      runtime.dispose();
      permissions.dispose();
    },
  };
}

/** Lets in-flight catalog and permission messages reach every client and their reconciliation finish. */
function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

describe('ExtensionService permission changes', () => {
  let data: FakeDataService;
  let client: IClient;

  beforeEach(async () => {
    data = new FakeDataService();
    const catalog = new FakeCatalogService(data);
    await catalog.install();
    client = await createClient(catalog, data);
  });

  afterEach(() => {
    client.dispose();
  });

  it('rebuilds everything the extension registered when a permission is revoked and restored', async () => {
    const { service, host, runtime, contributions } = client;
    expect(host.statusBarItems).toEqual(new Set(['status']));
    expect(host.components).toEqual(new Set(['panel']));
    expect(runtime.getContributions().map((c) => c.id)).toEqual(['count']);

    await service.setPermission(EXTENSION_ID, 'ui:statusBar', 'denied');
    await service.setPermission(EXTENSION_ID, 'tools:register', 'denied');

    expect(host.activations).toBe(3);
    expect(host.statusBarItems.size).toBe(0);
    expect(host.components).toEqual(new Set(['panel']));
    expect(runtime.getContributions()).toEqual([]);
    expect(contributions).toEqual(new Set([EXTENSION_ID]));
    expect(service.getExtension(EXTENSION_ID)?.status).toBe(ExtensionStatus.Activated);

    await service.setPermission(EXTENSION_ID, 'ui:statusBar', 'granted');

    expect(host.statusBarItems).toEqual(new Set(['status']));
    expect(runtime.getContributions()).toEqual([]);
  });

  it('applies decisions made in another client and ignores the echo of its own', async () => {
    const { host, permissions } = client;
    data.permissionChanged.next({ extensionId: EXTENSION_ID, permission: 'ui:components', decision: 'denied' });
    await settle();

    expect(permissions.check(EXTENSION_ID, 'ui:components')).toBe('denied');
    expect(host.components.size).toBe(0);
    expect(host.activations).toBe(2);

    data.permissionChanged.next({ extensionId: EXTENSION_ID, permission: 'ui:components', decision: 'denied' });
    await settle();

    expect(host.activations).toBe(2);
  });

  it('only records the decision for an extension that is not running', async () => {
    const { service, host, permissions } = client;
    await service.disableExtension(EXTENSION_ID);
    const activations = host.activations;

    await service.setPermission(EXTENSION_ID, 'ui:statusBar', 'denied');

    expect(permissions.check(EXTENSION_ID, 'ui:statusBar')).toBe('denied');
    expect(host.activations).toBe(activations);
  });
});

describe('ExtensionService across clients', () => {
  let data: FakeDataService;
  let catalog: FakeCatalogService;
  let a: IClient;
  let b: IClient;

  beforeEach(async () => {
    data = new FakeDataService();
    catalog = new FakeCatalogService(data);
    a = await createClient(catalog, data);
    b = await createClient(catalog, data);
  });

  afterEach(() => {
    a.dispose();
    b.dispose();
  });

  it('applies install, disable, enable and uninstall made in one client to the other', async () => {
    await a.service.installRemoteExtension({ extensionId: EXTENSION_ID, npmPackage: 'acme-widgets', version: '1.0.0' });
    expect(a.service.getExtension(EXTENSION_ID)?.status).toBe(ExtensionStatus.Activated);
    await settle();
    expect(b.service.getExtension(EXTENSION_ID)?.status).toBe(ExtensionStatus.Activated);
    expect(b.host.isActive).toBe(true);
    expect(b.contributions).toEqual(new Set([EXTENSION_ID]));

    await a.service.disableExtension(EXTENSION_ID);
    await settle();
    expect(b.service.getExtension(EXTENSION_ID)?.status).toBe(ExtensionStatus.Disabled);
    expect(b.host.isActive).toBe(false);
    expect(b.contributions.size).toBe(0);

    await a.service.enableExtension(EXTENSION_ID);
    await settle();
    expect(b.service.getExtension(EXTENSION_ID)?.status).toBe(ExtensionStatus.Activated);
    expect(b.host.activations).toBe(2);

    await a.service.uninstallExtension(EXTENSION_ID);
    expect(a.service.getExtension(EXTENSION_ID)).toBeUndefined();
    await settle();
    expect(b.service.getExtension(EXTENSION_ID)).toBeUndefined();
    expect(b.host.isActive).toBe(false);
    expect(b.contributions.size).toBe(0);
    expect(b.permissions.getDeclared(EXTENSION_ID)).toEqual([]);
  });

  it('does not restart an extension whose permissions were reset by its uninstall', async () => {
    await a.service.installRemoteExtension({ extensionId: EXTENSION_ID, npmPackage: 'acme-widgets', version: '1.0.0' });
    await a.service.setPermission(EXTENSION_ID, 'ui:statusBar', 'denied');
    await settle();
    expect(b.permissions.check(EXTENSION_ID, 'ui:statusBar')).toBe('denied');
    const activations = b.host.activations;

    await a.service.uninstallExtension(EXTENSION_ID);
    await settle();

    expect(b.host.activations).toBe(activations);
    expect(b.host.isActive).toBe(false);
    expect(b.service.getExtension(EXTENSION_ID)).toBeUndefined();
  });
});
