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

import type { Ctor, IDisposable } from '../../common/di';
import { skip } from 'rxjs';
import { Inject, Injector } from '../../common/di';
import { Disposable } from '../../common/lifecycle';
import { LifecycleStages } from '../lifecycle/lifecycle';
import { ILifecycleService } from '../lifecycle/lifecycle.service';
import { ILogService } from '../log/log.service';

export const DependentOnSymbol = Symbol('DependentOn');

export type PluginCtor<T extends Plugin = Plugin> = Ctor<T> & {
  pluginName: string;
  [DependentOnSymbol]?: PluginCtor[];
};

export abstract class Plugin extends Disposable {
  static pluginName: string;

  protected abstract _injector: Injector;

  onStarting(): void {
    // empty
  }

  onReady(): void {
    // empty
  }

  onRendered(): void {
    // empty
  }

  onSteady(): void {
    // empty
  }

  getPluginName(): string {
    return (this.constructor as typeof Plugin).pluginName;
  }
}

interface IPluginRegistryItem {
  plugin: PluginCtor<Plugin>;
  options: any;
}

/**
 * Dependencies that are not registered yet are registered automatically with no configuration.
 */
export function DependentOn(...plugins: PluginCtor<Plugin>[]) {
  return function (target: PluginCtor<Plugin>) {
    target[DependentOnSymbol] = plugins;
  };
}

export class PluginService implements IDisposable {
  private readonly _plugins: Plugin[] = [];

  private readonly _seenPlugins = new Set<string>();
  private readonly _loadedPlugins = new Set<string>();

  constructor(
    @Inject(Injector) private readonly _injector: Injector,
    @ILifecycleService private readonly _lifecycleService: ILifecycleService,
    @ILogService private readonly _logService: ILogService
  ) { }

  dispose(): void {
    this._plugins.splice(0).forEach((p) => p.dispose());
  }

  registerPlugin<T extends PluginCtor>(ctor: T, config?: ConstructorParameters<T>[0]): void {
    this._assertPluginValid(ctor);
    this._logService.debug('[PluginService]', `Plugin "${ctor.pluginName}" registered.`);
    this._loadPlugin({ plugin: ctor, options: config });
  }

  private _assertPluginValid(ctor: PluginCtor<Plugin>): void {
    const { pluginName } = ctor;

    if (!pluginName) {
      throw new Error(`[PluginService]: no plugin name for ${ctor.name}. Please assign a "pluginName" to your plugin.`);
    }

    if (this._seenPlugins.has(pluginName)) {
      throw new Error(`[PluginService]: duplicated plugin name for "${pluginName}". Maybe a plugin that dependents on "${pluginName} has already registered it. In that case please register "${pluginName}" before the that plugin.`);
    }

    this._seenPlugins.add(pluginName);
  }

  private _loadPlugin(root: IPluginRegistryItem): void {
    // Topological order: dependencies are instantiated before their dependents.
    const finalPlugins: IPluginRegistryItem[] = [];
    const visited = new Set<string>();
    const dfs = (item: IPluginRegistryItem) => {
      const { pluginName } = item.plugin;
      if (this._loadedPlugins.has(pluginName) || visited.has(pluginName)) {
        return;
      }

      visited.add(pluginName);

      item.plugin[DependentOnSymbol]?.forEach((d) => {
        if (this._seenPlugins.has(d.pluginName)) {
          return;
        }

        this._logService.debug(
          '[PluginService]',
          `Plugin "${pluginName}" depends on "${d.pluginName}" which is not registered. termlnk will automatically register it with default configuration.`
        );
        this._assertPluginValid(d);
        dfs({ plugin: d, options: undefined });
      });

      finalPlugins.push(item);
    };

    dfs(root);

    const pluginInstances = finalPlugins.map((p) => this._initPlugin(p.plugin, p.options));
    this._pluginsRunLifecycle(pluginInstances);
  }

  private _pluginsRunLifecycle(plugins: Plugin[]): void {
    // Let plugins catch up on stages that were already reached.
    const currentStage = this._lifecycleService.getStage();
    for (let stage = LifecycleStages.Starting; stage <= currentStage; stage++) {
      this._runStage(plugins, stage);
    }

    if (currentStage !== LifecycleStages.Steady) {
      const subscription = this._lifecycleService.lifecycle$.pipe(
        skip(1)
      ).subscribe((stage) => {
        this._runStage(plugins, stage);
        if (stage === LifecycleStages.Steady) {
          subscription.unsubscribe();
        }
      });
    }
  }

  private _runStage(plugins: Plugin[], stage: LifecycleStages): void {
    plugins.forEach((p) => {
      switch (stage) {
        case LifecycleStages.Starting:
          p.onStarting();
          break;
        case LifecycleStages.Ready:
          p.onReady();
          break;
        case LifecycleStages.Rendered:
          p.onRendered();
          break;
        case LifecycleStages.Steady:
          p.onSteady();
          break;
      }
    });
  }

  private _initPlugin<T extends Plugin>(plugin: PluginCtor<T>, options: any): Plugin {
    const pluginInstance: Plugin = this._injector.createInstance(plugin as unknown as Ctor<any>, options);
    this._plugins.push(pluginInstance);
    this._loadedPlugins.add(plugin.pluginName);

    this._logService.debug('[PluginService]', `Plugin "${pluginInstance.getPluginName()}" loaded.`);
    return pluginInstance;
  }
}
