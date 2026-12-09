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

import type { IAgentTool, IAgentToolInputSchema, IAgentToolResult } from '@termlnk/agent';
import type { IDisposable } from '@termlnk/core';
import type { IExtensionToolContribution, IExtensionToolResult } from '@termlnk/extension';
import { IAgentToolRegistryService } from '@termlnk/agent';
import { Disposable, Optional } from '@termlnk/core';
import { ExtensionInvocationError, getContributionKey, IExtensionRuntimeService } from '@termlnk/extension';
import { defaultIfEmpty, fromEvent, lastValueFrom, NEVER, takeUntil } from 'rxjs';
import { sanitizeName } from '../common/sanitize-name';

const EXTENSION_TOOL_TIMEOUT_MS = 10 * 60 * 1000;

interface IRegisteredTool {
  readonly fingerprint: string;
  readonly registration: IDisposable;
}

/** Mirrors tools registered by extensions (`ctx.tools.register`) into the agent tool registry. */
export class ExtensionToolController extends Disposable {
  private readonly _registered = new Map<string, IRegisteredTool>();

  constructor(
    @IAgentToolRegistryService private readonly _toolRegistryService: IAgentToolRegistryService,
    @Optional(IExtensionRuntimeService) private readonly _runtimeService: IExtensionRuntimeService | null
  ) {
    super();

    if (this._runtimeService) {
      this.disposeWithMe(this._runtimeService.contributions$.subscribe((contributions) => {
        this._sync(contributions.filter((c): c is IExtensionToolContribution => c.kind === 'tool'));
      }));
    }
  }

  override dispose(): void {
    for (const { registration } of this._registered.values()) {
      registration.dispose();
    }
    this._registered.clear();
    super.dispose();
  }

  private _sync(contributions: ReadonlyArray<IExtensionToolContribution>): void {
    const next = new Map(contributions.map((c) => [getContributionKey(c), c]));

    for (const [key, entry] of this._registered) {
      const contribution = next.get(key);
      if (!contribution || JSON.stringify(contribution) !== entry.fingerprint) {
        entry.registration.dispose();
        this._registered.delete(key);
      }
    }

    for (const [key, contribution] of next) {
      if (!this._registered.has(key)) {
        this._registered.set(key, {
          fingerprint: JSON.stringify(contribution),
          registration: this._toolRegistryService.registerTool(this._toAgentTool(contribution)),
        });
      }
    }
  }

  private _toAgentTool(contribution: IExtensionToolContribution): IAgentTool {
    const { descriptor } = contribution;
    return {
      name: `ext_${sanitizeName(contribution.extensionId)}_${sanitizeName(contribution.id)}`,
      label: descriptor.displayName ?? contribution.id,
      description: descriptor.description,
      inputSchema: descriptor.inputSchema as unknown as IAgentToolInputSchema,
      category: 'other',
      handler: (args, context) => this._invoke(contribution, args, context?.signal),
    };
  }

  private async _invoke(contribution: IExtensionToolContribution, args: Record<string, unknown>, signal?: AbortSignal): Promise<IAgentToolResult> {
    const cancelled = (): ExtensionInvocationError => new ExtensionInvocationError('cancelled', 'Tool call cancelled');
    if (signal?.aborted) {
      throw cancelled();
    }

    const result = await lastValueFrom(this._runtimeService!.invoke(contribution, { args }, { timeoutMs: EXTENSION_TOOL_TIMEOUT_MS }).pipe(
      takeUntil(signal ? fromEvent(signal, 'abort') : NEVER),
      defaultIfEmpty(null)
    )) as IExtensionToolResult | null;

    if (signal?.aborted) {
      throw cancelled();
    }
    return { content: (result?.content ?? []).map((c) => ({ ...c })), isError: result?.isError };
  }
}
