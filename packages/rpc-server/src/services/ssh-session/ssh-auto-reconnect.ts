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

import type { SSHSession } from './ssh-session';
import { Disposable } from '@termlnk/core';
import { SSHSessionStatus } from '@termlnk/rpc';

export const RECONNECT_DELAYS_MS = [2_000, 4_000, 8_000, 16_000, 32_000, 60_000] as const;
/** A connection that held this long is healthy again, so the next loss starts over with short delays. */
export const STABLE_CONNECTION_MS = 30_000;

const PROMPT_EVENTS = new Set(['keyboard_interactive', 'change_password', 'host_key_verify']);

export interface ISSHAutoReconnectOptions {
  isEnabled: () => boolean;
  reconnect: () => void;
}

/**
 * Retries a session whose network link broke. Gives up as soon as reconnecting needs a person
 * (rejected credentials, a password or host key prompt): repeating those can lock an account out.
 */
export class SSHAutoReconnect extends Disposable {
  private _isActive = false;
  private _attempts = 0;
  private _readyAt = 0;
  private _timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly _session: SSHSession,
    private readonly _options: ISSHAutoReconnectOptions
  ) {
    super();

    // Emits before the status turns to ERROR, so the first failure already finds the plan active.
    this.disposeWithMe(this._session.connectionLoss$.subscribe((loss) => {
      if (!loss) {
        this._isActive = false;
      } else if (loss.cause === 'network' && !this._isActive && this._session.status === SSHSessionStatus.READY) {
        this._start();
      }
    }));

    this.disposeWithMe(this._session.status$.subscribe((status) => {
      switch (status) {
        case SSHSessionStatus.READY:
          this._readyAt = Date.now();
          break;
        case SSHSessionStatus.ERROR:
          this._scheduleNext();
          break;
        case SSHSessionStatus.AUTH_FAILED:
        case SSHSessionStatus.CLOSED:
          this.stop();
          break;
      }
    }));

    this.disposeWithMe(this._session.event$.subscribe((event) => {
      if (PROMPT_EVENTS.has(event.type)) {
        this.stop();
      }
    }));
  }

  override dispose(): void {
    super.dispose();
    this._clearTimer();
  }

  /** Called for every connection attempt; a manual one takes the place of the scheduled one. */
  beginAttempt(): void {
    this._clearTimer();
    if (this._isActive) {
      this._attempts += 1;
    }
  }

  stop(): void {
    this._clearTimer();
    if (this._isActive) {
      this._isActive = false;
      this._session.setReconnectAttempt(null);
    }
  }

  private _start(): void {
    if (!this._options.isEnabled()) {
      return;
    }
    if (Date.now() - this._readyAt >= STABLE_CONNECTION_MS) {
      this._attempts = 0;
    }
    this._isActive = true;
  }

  private _scheduleNext(): void {
    if (!this._isActive || this._timer) {
      return;
    }
    if (this._attempts >= RECONNECT_DELAYS_MS.length) {
      this.stop();
      return;
    }

    const delay = RECONNECT_DELAYS_MS[this._attempts];
    this._session.setReconnectAttempt({
      attempt: this._attempts + 1,
      maxAttempts: RECONNECT_DELAYS_MS.length,
      startsAt: Date.now() + delay,
    });
    this._timer = setTimeout(() => this._options.reconnect(), delay);
  }

  private _clearTimer(): void {
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
  }
}
