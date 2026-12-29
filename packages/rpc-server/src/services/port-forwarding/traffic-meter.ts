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

import type { Buffer } from 'node:buffer';
import type { Duplex } from 'node:stream';
import { PassThrough } from 'node:stream';

export interface ITrafficSnapshot {
  bytesIn: number;
  bytesOut: number;
  bytesInRate: number;
  bytesOutRate: number;
}

// EMA-smoothed so the rate curve does not jitter on connection-burst arrivals.
export class TrafficMeter {
  // End-user oriented: "I just downloaded N bytes" → bytesIn.
  private _bytesIn = 0;
  private _bytesOut = 0;
  private _sinceSampleIn = 0;
  private _sinceSampleOut = 0;
  private _bytesInRate = 0;
  private _bytesOutRate = 0;
  private _lastSampledAt: number;

  constructor(initialTime: number) {
    this._lastSampledAt = initialTime;
  }

  // local → upstream counts as bytesOut; upstream → local counts as bytesIn.
  attach(local: Duplex, upstream: Duplex): { localSide: Duplex; upstreamSide: Duplex } {
    const localToUpstream = new PassThrough();
    const upstreamToLocal = new PassThrough();
    localToUpstream.on('data', (chunk: Buffer) => {
      this._bytesOut += chunk.length;
      this._sinceSampleOut += chunk.length;
    });
    upstreamToLocal.on('data', (chunk: Buffer) => {
      this._bytesIn += chunk.length;
      this._sinceSampleIn += chunk.length;
    });
    local.pipe(localToUpstream).pipe(upstream);
    upstream.pipe(upstreamToLocal).pipe(local);
    return { localSide: local, upstreamSide: upstream };
  }

  snapshot(now: number): ITrafficSnapshot {
    const dtSec = Math.max(0.001, (now - this._lastSampledAt) / 1000);
    const sampleInRate = this._sinceSampleIn / dtSec;
    const sampleOutRate = this._sinceSampleOut / dtSec;
    // Converges to a step change in ~3 samples while smoothing single-tick spikes.
    this._bytesInRate = 0.7 * this._bytesInRate + 0.3 * sampleInRate;
    this._bytesOutRate = 0.7 * this._bytesOutRate + 0.3 * sampleOutRate;
    this._sinceSampleIn = 0;
    this._sinceSampleOut = 0;
    this._lastSampledAt = now;
    return {
      bytesIn: this._bytesIn,
      bytesOut: this._bytesOut,
      bytesInRate: this._bytesInRate,
      bytesOutRate: this._bytesOutRate,
    };
  }

  reset(now: number): void {
    this._bytesIn = 0;
    this._bytesOut = 0;
    this._sinceSampleIn = 0;
    this._sinceSampleOut = 0;
    this._bytesInRate = 0;
    this._bytesOutRate = 0;
    this._lastSampledAt = now;
  }
}
