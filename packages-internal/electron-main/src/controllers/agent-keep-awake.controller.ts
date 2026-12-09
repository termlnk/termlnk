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

import type { AgentStatus } from '@termlnk/agent';
import type { IDisposable } from '@termlnk/core';
import { IAIAgentService } from '@termlnk/agent';
import { ILifecycleService, ILogService, LifecycleStages, RxDisposable } from '@termlnk/core';
import { IAppSettingsService, IKeepAwakeService } from '@termlnk/electron';
import { combineLatest, distinctUntilChanged, map, takeUntil } from 'rxjs';

const ACTIVE_STATUSES: ReadonlySet<AgentStatus> = new Set([
  'thinking',
  'tool_calling',
  'streaming',
  'compacting',
]);

const ACQUIRE_REASON = 'agent-active';

export class AgentKeepAwakeController extends RxDisposable {
  private _currentHandle: IDisposable | null = null;

  constructor(
    @IAppSettingsService private readonly _appSettingsService: IAppSettingsService,
    @IAIAgentService private readonly _aiAgentService: IAIAgentService,
    @ILifecycleService private readonly _lifecycleService: ILifecycleService,
    @ILogService private readonly _logService: ILogService,
    @IKeepAwakeService private readonly _keepAwakeService: IKeepAwakeService
  ) {
    super();

    this._init();
  }

  override dispose(): void {
    if (this._currentHandle) {
      this._currentHandle.dispose();
      this._currentHandle = null;
    }
    super.dispose();
  }

  private _init(): void {
    void this._onReady().catch((err: any) => {
      this._logService.error(`[AgentKeepAwakeController] Failed to initialize: ${err.message}`);
    });
  }

  private async _onReady(): Promise<void> {
    await this._lifecycleService.onStage(LifecycleStages.Ready);
    this._reactToCondition();
  }

  private _reactToCondition(): void {
    const enabled$ = this._appSettingsService.watch('appSettings').pipe(
      map((settings) => settings.keepAwakeWhileAgentActive),
      distinctUntilChanged()
    );
    const agentActive$ = this._aiAgentService.status$.pipe(
      map((status) => ACTIVE_STATUSES.has(status)),
      distinctUntilChanged()
    );

    combineLatest([enabled$, agentActive$]).pipe(
      map(([enabled, active]) => enabled && active),
      distinctUntilChanged(),
      takeUntil(this.dispose$)
    ).subscribe((shouldHold) => {
      this._applyHold(shouldHold);
    });
  }

  private _applyHold(shouldHold: boolean): void {
    if (shouldHold && !this._currentHandle) {
      this._currentHandle = this._keepAwakeService.acquire(ACQUIRE_REASON);
      return;
    }
    if (!shouldHold && this._currentHandle) {
      this._currentHandle.dispose();
      this._currentHandle = null;
    }
  }
}
