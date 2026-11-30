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

import type { IAccessor, IDisposable } from '../../common/di';
import { removeAt } from '../../common/array';
import { createIdentifier, Inject, Injector } from '../../common/di';
import { CustomCommandExecutionError } from '../../common/error';
import { Disposable, DisposableCollection, toDisposable } from '../../common/lifecycle';
import { sequence, sequenceAsync } from '../../common/sequence';
import { IContextService } from '../context/context.service';
import { ILogService } from '../log/log.service';

export interface ICommand<P extends object = object, R = boolean> {
  /**
   * Unique unless it is a {@link IMultiCommand}. Pattern: `<namespace>.<type>.<command-name>`.
   */
  readonly id: string;

  /**
   * Params should be serializable. Returns whether the command executed successfully by default.
   */
  handler(accessor: IAccessor, params?: P, options?: IExecutionOptions): Promise<R> | R;
}

/**
 * A command with multiple implementations, selected by `priority` and `preconditions`.
 */
export interface IMultiCommand<P extends object = object, R = boolean> extends ICommand<P, R> {
  name: string;

  /** @ignore */
  multi: true;

  /** Implementation with higher priority will be checked first. */
  priority: number;

  preconditions?: (contextService: IContextService) => boolean;
}

export interface IMutationCommonParams {
  /** Which command triggered the mutation. */
  trigger?: string;
}

export interface ICommandInfo<T extends object = object> {
  id: string;

  params?: T;
}

export interface IExecutionOptions {
  /** This mutation should only be executed on the local machine, and should not be synced to replicas. */
  onlyLocal?: boolean;
  /** This command is from collaboration peers. */
  fromCollab?: boolean;
  /** @deprecated */
  fromChangeset?: boolean;
  [key: PropertyKey]: string | number | boolean | undefined;
}

export type CommandListener = (commandInfo: Readonly<ICommandInfo>, options?: IExecutionOptions) => void;

export const ICommandService = createIdentifier<ICommandService>('core.command-service');

export interface ICommandService {
  disposed(): boolean;

  hasCommand(commandId: string): boolean;

  registerCommand(command: ICommand<object, unknown>): IDisposable;

  unregisterCommand(commandId: string): void;

  registerMultipleCommand(command: ICommand<object, unknown>): IDisposable;

  executeCommand<P extends object = object, R = boolean>(
    id: string,
    params?: P,
    options?: IExecutionOptions
  ): Promise<R>;

  syncExecuteCommand<P extends object = object, R = boolean>(id: string, params?: P, options?: IExecutionOptions): R;

  onCommandExecuted(listener: CommandListener): IDisposable;

  beforeCommandExecuted(listener: CommandListener): IDisposable;
}

class CommandRegistry {
  private readonly _commands = new Map<string, ICommand>();

  registerCommand(command: ICommand): IDisposable {
    if (this._commands.has(command.id)) {
      throw new Error(`[CommandRegistry]: command "${command.id}" has been registered before.`);
    }

    this._commands.set(command.id, command);

    return toDisposable(() => {
      this.unregisterCommand(command.id);
    });
  }

  unregisterCommand(commandId: string): void {
    this._commands.delete(commandId);
  }

  hasCommand(id: string): boolean {
    return this._commands.has(id);
  }

  getCommand(id: string): [ICommand] | null {
    if (!this._commands.has(id)) {
      return null;
    }

    return [this._commands.get(id)!];
  }
}

interface ICommandExecutionStackItem extends ICommandInfo { }

export const NilCommand: ICommand = {
  id: 'nil',
  handler: () => true,
};

export class CommandService extends Disposable implements ICommandService {
  protected readonly _commandRegistry: CommandRegistry;

  private readonly _beforeCommandExecutionListeners: CommandListener[] = [];
  private readonly _commandExecutedListeners: CommandListener[] = [];

  private _multiCommandDisposables = new Map<string, IDisposable>();

  private _commandExecutingLevel = 0;

  private _commandExecutionStack: ICommandExecutionStackItem[] = [];

  constructor(
    @Inject(Injector) private readonly _injector: Injector,
    @ILogService private readonly _logService: ILogService
  ) {
    super();

    this._commandRegistry = new CommandRegistry();
    this.registerCommand(NilCommand);
  }

  override dispose(): void {
    super.dispose();

    this._commandExecutedListeners.length = 0;
    this._beforeCommandExecutionListeners.length = 0;
  }

  disposed(): boolean {
    return this._disposed;
  }

  private _warnCommandSkippedAfterDisposed(id: string): void {
    this._logService.warn('[CommandService]', `command "${id}" skipped because CommandService is disposed.`);
  }

  hasCommand(commandId: string): boolean {
    return this._commandRegistry.hasCommand(commandId);
  }

  registerCommand(command: ICommand): IDisposable {
    return this._commandRegistry.registerCommand(command);
  }

  unregisterCommand(commandId: string): void {
    this._commandRegistry.unregisterCommand(commandId);
    this._multiCommandDisposables.get(commandId)?.dispose();
  }

  registerMultipleCommand(command: ICommand): IDisposable {
    return this._registerMultiCommand(command);
  }

  beforeCommandExecuted(listener: CommandListener): IDisposable {
    if (!this._beforeCommandExecutionListeners.includes(listener)) {
      this._beforeCommandExecutionListeners.push(listener);

      return toDisposable(() => {
        const index = this._beforeCommandExecutionListeners.indexOf(listener);
        this._beforeCommandExecutionListeners.splice(index, 1);
      });
    }

    throw new Error('[CommandService]: could not add a listener twice.');
  }

  onCommandExecuted(listener: (commandInfo: ICommandInfo) => void): IDisposable {
    if (!this._commandExecutedListeners.includes(listener)) {
      this._commandExecutedListeners.push(listener);

      return toDisposable(() => {
        const index = this._commandExecutedListeners.indexOf(listener);
        this._commandExecutedListeners.splice(index, 1);
      });
    }

    throw new Error('[CommandService]: could not add a listener twice.');
  }

  async executeCommand<P extends object = object, R = boolean>(
    id: string,
    params?: P,
    options?: IExecutionOptions
  ): Promise<R> {
    if (this._disposed) {
      this._warnCommandSkippedAfterDisposed(id);
      return false as R;
    }

    try {
      const item = this._commandRegistry.getCommand(id);
      if (item) {
        const [command] = item;
        const commandInfo: ICommandInfo = {
          id: command.id,
          params,
        };

        const stackItemDisposable = this._pushCommandExecutionStack(commandInfo);
        const _options = options ?? {};

        this._beforeCommandExecutionListeners.forEach((listener) => listener(commandInfo, _options));
        if (this._disposed) {
          stackItemDisposable.dispose();
          this._warnCommandSkippedAfterDisposed(id);
          return false as R;
        }

        const result = await this._execute<P, R>(command as ICommand<P, R>, params, _options);
        this._commandExecutedListeners.forEach((listener) => listener(commandInfo, _options));

        stackItemDisposable.dispose();

        return result;
      }

      throw new Error(`[CommandService]: command "${id}" is not registered.`);
    } catch (error) {
      if (error instanceof CustomCommandExecutionError) {
        return false as R;
      } else {
        throw error;
      }
    }
  }

  syncExecuteCommand<P extends object = object, R = boolean>(
    id: string,
    params?: P | undefined,
    options?: IExecutionOptions
  ): R {
    if (this._disposed) {
      this._warnCommandSkippedAfterDisposed(id);
      return false as R;
    }

    try {
      const item = this._commandRegistry.getCommand(id);
      if (item) {
        const [command] = item;
        const commandInfo: ICommandInfo = {
          id: command.id,
          params,
        };

        const stackItemDisposable = this._pushCommandExecutionStack(commandInfo);
        const _options = options ?? {};

        this._beforeCommandExecutionListeners.forEach((listener) => listener(commandInfo, _options));
        if (this._disposed) {
          stackItemDisposable.dispose();
          this._warnCommandSkippedAfterDisposed(id);
          return false as R;
        }

        const result = this._syncExecute<P, R>(command as ICommand<P, R>, params, _options);
        this._commandExecutedListeners.forEach((listener) => listener(commandInfo, _options));

        stackItemDisposable.dispose();

        return result;
      }

      throw new Error(`[CommandService]: command "${id}" is not registered.`);
    } catch (error) {
      if (error instanceof CustomCommandExecutionError) {
        return false as R;
      } else {
        throw error;
      }
    }
  }

  private _pushCommandExecutionStack(stackItem: ICommandExecutionStackItem): IDisposable {
    this._commandExecutionStack.push(stackItem);
    return toDisposable(() => removeAt(this._commandExecutionStack, stackItem));
  }

  private _registerMultiCommand(command: ICommand): IDisposable {
    const registry = this._commandRegistry.getCommand(command.id);
    let multiCommand: MultiCommand;

    if (!registry) {
      multiCommand = new MultiCommand(command.id);

      const disposableCollection = new DisposableCollection();
      disposableCollection.add(this._commandRegistry.registerCommand(multiCommand));
      disposableCollection.add(
        toDisposable(() => {
          this._multiCommandDisposables.delete(command.id);
        })
      );

      this._multiCommandDisposables.set(command.id, disposableCollection);
    } else {
      if ((registry[0] as Record<string, any>).multi !== true) {
        throw new Error('Command has registered as a single command.');
      } else {
        multiCommand = registry[0] as MultiCommand;
      }
    }

    const implementationDisposable = multiCommand.registerImplementation(command as IMultiCommand);
    return toDisposable(() => {
      implementationDisposable.dispose();
      if (!multiCommand.hasImplementations()) {
        this._multiCommandDisposables.get(command.id)?.dispose();
      }
    });
  }

  private async _execute<P extends object, R = boolean>(command: ICommand<P, R>, params?: P, options?: IExecutionOptions): Promise<R> {
    this._logService.debug(
      '[CommandService]',
      `${'|-'.repeat(Math.max(this._commandExecutingLevel, 0))}executing command "${command.id}"`
    );

    this._commandExecutingLevel++;
    let result: R | boolean;
    try {
      result = await this._injector.invoke(command.handler, params, options);
      this._commandExecutingLevel--;
    } catch (e) {
      result = false;
      this._commandExecutingLevel = 0;
      throw e;
    }

    return result;
  }

  private _syncExecute<P extends object, R = boolean>(command: ICommand<P, R>, params?: P, options?: IExecutionOptions): R {
    this._logService.debug('[CommandService]', `${'|-'.repeat(Math.max(0, this._commandExecutingLevel))}executing command "${command.id}".`);

    this._commandExecutingLevel++;
    let result: R | boolean;
    try {
      result = this._injector.invoke(command.handler, params, options) as R;
      if (result instanceof Promise) {
        throw new TypeError('[CommandService]: Command handler should not return a promise.');
      }

      this._commandExecutingLevel--;
    } catch (e) {
      result = false;
      this._commandExecutingLevel = 0;
      throw e;
    }

    return result;
  }
}

class MultiCommand implements IMultiCommand {
  readonly name: string;

  readonly multi = true;

  readonly priority: number = 0;

  private readonly _implementations: Array<{ command: IMultiCommand }> = [];

  constructor(readonly id: string) {
    this.name = id;
  }

  registerImplementation(implementation: IMultiCommand): IDisposable {
    const registry = { command: implementation };
    this._implementations.push(registry);
    this._implementations.sort((a, b) => b.command.priority - a.command.priority);

    return toDisposable(() => {
      const index = this._implementations.indexOf(registry);
      this._implementations.splice(index, 1);
    });
  }

  hasImplementations(): boolean {
    return this._implementations.length > 0;
  }

  handler = async (accessor: IAccessor, params?: object | undefined): Promise<boolean> => {
    if (!this._implementations.length) {
      return false;
    }

    const logService = accessor.get(ILogService);
    const contextService = accessor.get(IContextService);
    const injector = accessor.get(Injector);

    for (const item of this._implementations) {
      const preconditions = item.command.preconditions;
      if (!preconditions || (preconditions && preconditions(contextService))) {
        logService.debug('[MultiCommand]', `executing implementation "${item.command.name}".`);
        const result = await injector.invoke(item.command.handler, params);
        if (result) {
          return true;
        }
      }
    }

    return false;
  };
}

export function sequenceExecute(tasks: ICommandInfo[], commandService: ICommandService, options?: IExecutionOptions) {
  const taskFns = tasks.map((task) => () => commandService.syncExecuteCommand(task.id, task.params, options));
  return sequence(taskFns);
}

export function sequenceExecuteAsync(tasks: ICommandInfo[], commandService: ICommandService, options?: IExecutionOptions) {
  const promises = tasks.map((task) => () => commandService.executeCommand(task.id, task.params, options));
  return sequenceAsync(promises);
}
