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

import type { IDisposable, ILogService, Injector } from '@termlnk/core';
import type {
  IComponentRegistration,
  IConfirmDialogOptions,
  IExtensionContext,
  IExtensionDataService,
  IExtensionHookInvocation,
  IExtensionLogger,
  IExtensionMemento,
  IExtensionProviderInvocation,
  IExtensionToolInvocation,
  IInputBoxOptions,
  IPermissionService,
  IPluginCommandsAPI,
  IPluginEventsAPI,
  IPluginProviderDefinition,
  IPluginProvidersAPI,
  IPluginSettingsAPI,
  IPluginToolsAPI,
  IPluginUIAPI,
  IPluginWorkspaceAPI,
  IProgress,
  IProgressOptions,
  IQuickPickItem,
  IQuickPickOptions,
  ISecretStorage,
  IShowMessageOptions,
  IStatusBarItemHandle,
  IStatusBarItemOptions,
  IToolDefinition,
  MessageType,
  PermissionManifest,
  PluginProviderChatResponse,
} from '@termlnk/extension';
import type { Observable } from 'rxjs';
import { generateRandomId, ICommandService, IConfigService, IConfirmService, INotificationService, toDisposable } from '@termlnk/core';
import { createGatedAPI, ExtensionDisposableScope, IExtensionHookService, IPermissionService as IPermissionServiceId, normalizeToolResult } from '@termlnk/extension';
import { IStatusBarService, IUIPartsService } from '@termlnk/ui';
import { from, of, switchMap } from 'rxjs';
import { ExtensionPromptService } from '../services/extension-prompt.service';
import { ExtensionRuntimeService } from '../services/extension-runtime.service';

export interface IPluginContextOptions {
  extensionId: string;
  extensionPath: string;
  storagePath: string;
  injector: Injector;
  logger: IExtensionLogger;
  globalState: IExtensionMemento;
  secrets: ISecretStorage;
}

type HookListenerFn = (input: unknown, output: Record<string, unknown>) => void | Promise<void>;

interface IHookEntry {
  readonly listener: HookListenerFn;
  readonly priority: number;
}

interface IHookGroup {
  readonly entries: IHookEntry[];
  priority: number;
  registration: IDisposable | null;
}

/**
 * Every disposable returned from any API slice is registered into the extension's
 * `ExtensionDisposableScope`, so deactivation rolls back all host-side side-effects.
 */
export class PluginContext implements IExtensionContext {
  readonly subscriptions: IDisposable[] = [];
  readonly extensionId: string;
  readonly extensionPath: string;
  readonly logger: IExtensionLogger;
  readonly globalState: IExtensionMemento;
  readonly secrets: ISecretStorage;

  readonly commands: IPluginCommandsAPI;
  readonly ui: IPluginUIAPI;
  readonly events: IPluginEventsAPI;
  readonly tools: IPluginToolsAPI;
  readonly providers: IPluginProvidersAPI;
  readonly settings: IPluginSettingsAPI;
  readonly workspace: IPluginWorkspaceAPI;

  private readonly _injector: Injector;
  private readonly _storagePath: string;
  private readonly _scope: ExtensionDisposableScope;
  private readonly _permissionService: IPermissionService;
  private readonly _hooks = new Map<string, IHookGroup>();
  private _disposed = false;

  constructor(options: IPluginContextOptions) {
    this.extensionId = options.extensionId;
    this.extensionPath = options.extensionPath;
    this._storagePath = options.storagePath;
    this._injector = options.injector;
    this.logger = options.logger;
    this.globalState = options.globalState;
    this.secrets = options.secrets;
    this._scope = new ExtensionDisposableScope(this.extensionId);
    this._permissionService = options.injector.get(IPermissionServiceId);

    this.commands = this._gate(this._createCommandsAPI(), {
      register: 'commands',
      execute: 'commands',
    });
    this.ui = this._gate(this._createUIAPI(), {
      showNotification: 'notifications',
      showQuickPick: 'ui:dialogs',
      showInputBox: 'ui:dialogs',
      showConfirmDialog: 'ui:dialogs',
      withProgress: 'ui:notifications',
      createStatusBarItem: 'ui:statusBar',
      registerComponent: 'ui:components',
    });
    this.events = this._createEventsAPI();
    this.tools = this._gate(this._createToolsAPI(), {
      register: 'tools:register',
    });
    this.providers = this._gate(this._createProvidersAPI(), {
      register: 'providers:manage',
    });
    this.settings = this._createSettingsAPI();
    this.workspace = this._createWorkspaceAPI();
  }

  private _gate<T extends object>(
    raw: T,
    manifest: PermissionManifest<T>
  ): T {
    return createGatedAPI(raw, manifest, this._permissionService, this.extensionId);
  }

  dispose(): void {
    if (this._disposed) {
      return;
    }
    this._disposed = true;

    for (const sub of this.subscriptions.splice(0)) {
      try {
        sub.dispose();
      } catch {
        // swallow — extensions must not break the host on dispose
      }
    }

    this._scope.dispose();
    this._hooks.clear();
  }

  private _createCommandsAPI(): IPluginCommandsAPI {
    const injector = this._injector;
    const scope = this._scope;
    const permissionService = this._permissionService;
    const extensionId = this.extensionId;
    return {
      register: <TArgs extends unknown[] = unknown[], TResult = unknown>(
        commandId: string,
        handler: (...args: TArgs) => TResult | Promise<TResult>
      ): IDisposable => {
        const commandService = injector.get(ICommandService);
        return scope.track(commandService.registerCommand({
          id: commandId,
          handler: (_accessor, params) => {
            // Re-checked per run so revoking the permission disables already registered commands.
            permissionService.require(extensionId, 'commands');
            const args = params === undefined ? [] : [params];
            return handler(...(args as TArgs)) as ReturnType<typeof handler>;
          },
        }));
      },

      execute: async <TResult = unknown, TArgs extends unknown[] = unknown[]>(
        commandId: string,
        ...args: TArgs
      ): Promise<TResult> => {
        const commandService = injector.get(ICommandService);
        return commandService.executeCommand(commandId, args[0] as object | undefined) as Promise<TResult>;
      },
    };
  }

  private _createUIAPI(): IPluginUIAPI {
    const injector = this._injector;
    const extensionId = this.extensionId;
    const scope = this._scope;

    return {
      async showNotification(
        type: MessageType,
        message: string,
        options?: IShowMessageOptions
      ): Promise<string | undefined> {
        injector.get(INotificationService).notify({
          title: message,
          body: options?.detail,
          type: type === 'success' ? 'info' : type,
          source: 'extension',
          groupId: extensionId,
        });
        return undefined;
      },

      async showQuickPick<T>(
        items: ReadonlyArray<IQuickPickItem<T>>,
        options?: IQuickPickOptions
      ): Promise<IQuickPickItem<T> | ReadonlyArray<IQuickPickItem<T>> | undefined> {
        const canPickMany = options?.canPickMany === true;
        const picked = await injector.get(ExtensionPromptService).pick({
          kind: 'quickPick',
          title: options?.title ?? extensionId,
          placeholder: options?.placeholder,
          canPickMany,
          items: items.map(({ label, description, detail, picked }) => ({ label, description, detail, picked })),
        });
        if (!picked) {
          return undefined;
        }
        const selection = picked.map((index) => items[index]);
        return canPickMany ? selection : selection[0];
      },

      showInputBox(options?: IInputBoxOptions): Promise<string | undefined> {
        return injector.get(ExtensionPromptService).input({
          kind: 'input',
          title: options?.title ?? extensionId,
          prompt: options?.prompt,
          placeholder: options?.placeholder,
          value: options?.value ?? '',
          password: options?.password === true,
          validate: options?.validate,
        });
      },

      showConfirmDialog(options: IConfirmDialogOptions): Promise<boolean> {
        return injector.get(IConfirmService).confirm({
          id: `ext.${extensionId}.confirm.${generateRandomId(8)}`,
          title: { title: options.title },
          description: options.message ? { title: options.message } : undefined,
          confirmText: options.confirmText,
          cancelText: options.cancelText,
          confirmVariant: options.destructive ? 'destructive' : undefined,
        });
      },

      async withProgress<T>(options: IProgressOptions, task: (progress: IProgress) => Promise<T>): Promise<T> {
        const statusBarService = injector.get(IStatusBarService);
        const id = `ext.${extensionId}.progress.${generateRandomId(8)}`;
        let percent = 0;
        const item = statusBarService.registerItem({ id, text: options.title, tooltip: extensionId, alignment: 'left' });
        const progress: IProgress = {
          report: ({ message, increment }) => {
            percent = Math.min(100, percent + (increment ?? 0));
            const suffix = percent > 0 ? ` ${Math.round(percent)}%` : '';
            statusBarService.updateItem(id, { text: `${options.title}${message ? `: ${message}` : ''}${suffix}` });
          },
        };
        try {
          return await task(progress);
        } finally {
          item.dispose();
        }
      },

      createStatusBarItem(options: IStatusBarItemOptions): IStatusBarItemHandle {
        const statusBarService = injector.get(IStatusBarService);
        const namespacedId = options.id.startsWith(`ext.${extensionId}.`)
          ? options.id
          : `ext.${extensionId}.${options.id}`;
        const normalized: IStatusBarItemOptions = { ...options, id: namespacedId };
        const disposable = scope.track(statusBarService.registerItem(normalized));
        return {
          id: namespacedId,
          update: (patch) => statusBarService.updateItem(namespacedId, patch),
          dispose: () => disposable.dispose(),
        };
      },

      registerComponent(options: IComponentRegistration) {
        const partsService = injector.get(IUIPartsService);
        // The extension contract types `component` as `unknown` to stay framework-agnostic.
        type ReactLikeComponent = Parameters<typeof partsService.registerComponent>[1];
        const factory = options.component as ReactLikeComponent;
        return scope.track(partsService.registerComponent(options.part, factory));
      },
    };
  }

  private _createEventsAPI(): IPluginEventsAPI {
    const injector = this._injector;

    // TS cannot infer variance across the two `on` overloads, so implement untyped and assert.
    const onImpl = (hookId: string, listener: HookListenerFn, options?: { priority?: number }): IDisposable => {
      const group = this._hooks.get(hookId) ?? { entries: [], priority: 0, registration: null };
      this._hooks.set(hookId, group);

      const entry: IHookEntry = { listener, priority: options?.priority ?? 0 };
      group.entries.push(entry);
      group.entries.sort((a, b) => b.priority - a.priority);
      this._syncHook(hookId, group);

      return this._scope.track(toDisposable(() => {
        const index = group.entries.indexOf(entry);
        if (index !== -1) {
          group.entries.splice(index, 1);
          this._syncHook(hookId, group);
        }
      }));
    };

    return {
      on: onImpl as IPluginEventsAPI['on'],
      emit<TPayload>(eventId: string, payload: TPayload): void {
        injector.get(IExtensionHookService).notify(eventId, payload);
      },
    };
  }

  /** One runtime contribution per (extension, hook), ranked by this extension's highest listener priority. */
  private _syncHook(hookId: string, group: IHookGroup): void {
    if (group.entries.length === 0) {
      group.registration?.dispose();
      this._hooks.delete(hookId);
      return;
    }

    const priority = group.entries[0].priority;
    if (group.registration && group.priority === priority) {
      return;
    }

    const previous = group.registration;
    group.priority = priority;
    group.registration = this._injector.get(ExtensionRuntimeService).register(
      { kind: 'hook', extensionId: this.extensionId, id: hookId, descriptor: { priority } },
      async (payload) => {
        const { input, output } = payload as IExtensionHookInvocation;
        const next = { ...output };
        for (const entry of [...group.entries]) {
          await entry.listener(input, next);
          if (next.cancel === true) {
            break;
          }
        }
        return next;
      }
    );
    previous?.dispose();
  }

  private _createToolsAPI(): IPluginToolsAPI {
    const injector = this._injector;
    const extensionId = this.extensionId;
    const scope = this._scope;

    return {
      register: <TParams = Record<string, unknown>, TResult = unknown>(
        definition: IToolDefinition<TParams, TResult>
      ): IDisposable => {
        return scope.track(injector.get(ExtensionRuntimeService).register(
          {
            kind: 'tool',
            extensionId,
            id: definition.id,
            descriptor: {
              displayName: definition.displayName,
              description: definition.description ?? definition.displayName ?? definition.id,
              inputSchema: definition.schema ?? { type: 'object', properties: {} },
            },
          },
          async (payload, signal) => {
            const { args } = payload as IExtensionToolInvocation;
            return normalizeToolResult(await definition.handler(args as TParams, { signal }));
          }
        ));
      },
    };
  }

  private _createProvidersAPI(): IPluginProvidersAPI {
    const injector = this._injector;
    const extensionId = this.extensionId;
    const scope = this._scope;
    const logger = this.logger;

    return {
      register: (definition: IPluginProviderDefinition): IDisposable => {
        // Model ids are addressed as `<providerId>/<modelId>`.
        if (definition.id.includes('/')) {
          throw new Error(`Provider id "${definition.id}" must not contain "/"`);
        }
        let registration: IDisposable | null = null;
        let disposed = false;

        void (async () => {
          try {
            await definition.initialize?.();
            const models = await definition.getModels();
            if (disposed) {
              return;
            }
            registration = injector.get(ExtensionRuntimeService).register(
              {
                kind: 'provider',
                extensionId,
                id: definition.id,
                descriptor: {
                  name: definition.name,
                  icon: definition.icon,
                  models: models.map(({ id, name, contextWindow, maxTokens }) => ({ id, name, contextWindow, maxTokens })),
                },
              },
              (payload, signal) => streamChatCompletion(definition, payload as IExtensionProviderInvocation, signal)
            );
          } catch (err) {
            logger.error(`Failed to register provider "${definition.id}"`, err);
          }
        })();

        return scope.track(toDisposable(() => {
          disposed = true;
          registration?.dispose();
        }));
      },
    };
  }

  private _createSettingsAPI(): IPluginSettingsAPI {
    const injector = this._injector;
    const scope = this._scope;
    const prefix = `ext.${this.extensionId}.`;

    return {
      get: <T>(section: string, defaultValue?: T): T | undefined => {
        const configService = injector.get(IConfigService);
        return configService.getConfig<T>(`${prefix}${section}`, defaultValue) ?? defaultValue;
      },

      update: (section, value) => {
        const configService = injector.get(IConfigService);
        configService.setConfig(`${prefix}${section}`, value);
      },

      onDidChange: (listener) => {
        const configService = injector.get(IConfigService);
        const sub = configService.configChanged$.subscribe((changed) => {
          for (const key of Object.keys(changed)) {
            if (key.startsWith(prefix)) {
              listener({ section: key.slice(prefix.length) });
            }
          }
        });
        return scope.track(toDisposable(sub));
      },
    };
  }

  private _createWorkspaceAPI(): IPluginWorkspaceAPI {
    const extensionPath = this.extensionPath;
    const storagePath = this._storagePath;
    return {
      get extensionPath() { return extensionPath; },
      get storagePath() { return storagePath; },
      resolvePath(relative: string): string {
        return `${extensionPath}/${relative.replace(/^\.\//, '')}`;
      },
    };
  }
}

function streamChatCompletion(definition: IPluginProviderDefinition, invocation: IExtensionProviderInvocation, signal: AbortSignal): Observable<string> {
  return from(definition.createChatCompletion({ ...invocation, signal })).pipe(
    switchMap((response: PluginProviderChatResponse): Observable<string> => {
      if (response instanceof ReadableStream) {
        return from(response as unknown as AsyncIterable<string>);
      }
      if (Symbol.asyncIterator in response) {
        return from(response);
      }
      return of(response.content);
    })
  );
}

export function createExtensionLogger(extensionId: string, logService: ILogService): IExtensionLogger {
  const tag = `[ext:${extensionId}]`;
  return {
    info: (message, ...args) => logService.log(tag, message, ...args),
    warn: (message, ...args) => logService.warn(tag, message, ...args),
    error: (message, ...args) => logService.error(tag, message, ...args),
    debug: (message, ...args) => logService.debug(tag, message, ...args),
  };
}

/** Reads from the snapshot loaded before activation; writes go through to the main process. */
export class PersistentMemento implements IExtensionMemento {
  private readonly _data: Map<string, unknown>;

  constructor(
    private readonly _extensionId: string,
    initial: Record<string, unknown>,
    private readonly _dataService: IExtensionDataService
  ) {
    this._data = new Map(Object.entries(initial));
  }

  get<T>(key: string, defaultValue?: T): T | undefined {
    return this._data.has(key) ? this._data.get(key) as T : defaultValue;
  }

  async set(key: string, value: unknown): Promise<void> {
    if (value === undefined) {
      this._data.delete(key);
    } else {
      this._data.set(key, value);
    }
    await this._dataService.setGlobalState(this._extensionId, key, value);
  }

  keys(): readonly string[] {
    return [...this._data.keys()];
  }
}

/** Values are encrypted at rest by the main process and never synced. */
export class ExtensionSecretStorage implements ISecretStorage {
  constructor(
    private readonly _extensionId: string,
    private readonly _dataService: IExtensionDataService
  ) {}

  async get(key: string): Promise<string | undefined> {
    return (await this._dataService.getSecret(this._extensionId, key)) ?? undefined;
  }

  store(key: string, value: string): Promise<void> {
    return this._dataService.storeSecret(this._extensionId, key, value);
  }

  delete(key: string): Promise<void> {
    return this._dataService.deleteSecret(this._extensionId, key);
  }
}
