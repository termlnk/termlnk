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

import { Buffer } from 'node:buffer';
import { Readable, Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { TrafficMeter } from './traffic-meter';

function inertReadable(): Readable {
  return new Readable({
    read() {},
  });
}

function inertWritable(): Writable {
  return new Writable({
    write(_chunk, _enc, cb) { cb(); },
  });
}

function makeDuplex(): { duplex: Readable & Writable; emit: (chunk: Buffer) => void } {
  const readSide = inertReadable();
  const writeSink = inertWritable();
  const duplex = Object.assign(readSide as Readable & Writable, {
    write: writeSink.write.bind(writeSink),
    end: writeSink.end.bind(writeSink),
  });
  return {
    duplex,
    emit: (chunk) => readSide.push(chunk),
  };
}

function attachMeter(): { meter: TrafficMeter; local: ReturnType<typeof makeDuplex>; upstream: ReturnType<typeof makeDuplex> } {
  const meter = new TrafficMeter(0);
  const local = makeDuplex();
  const upstream = makeDuplex();
  meter.attach(local.duplex as never, upstream.duplex as never);
  return { meter, local, upstream };
}

const flush = (): Promise<void> => new Promise<void>((r) => setImmediate(r));

describe('TrafficMeter', () => {
  it('counts upstream-sourced bytes as bytesIn', async () => {
    const { meter, upstream } = attachMeter();

    upstream.emit(Buffer.alloc(123));
    await flush();

    const snap = meter.snapshot(1000);
    expect(snap.bytesIn).toBe(123);
    expect(snap.bytesOut).toBe(0);
  });

  it('counts local-sourced bytes as bytesOut', async () => {
    const { meter, local } = attachMeter();

    local.emit(Buffer.alloc(77));
    await flush();

    const snap = meter.snapshot(1000);
    expect(snap.bytesOut).toBe(77);
    expect(snap.bytesIn).toBe(0);
  });

  it('EMA-smooths the bytesInRate across snapshots', async () => {
    const { meter, upstream } = attachMeter();

    upstream.emit(Buffer.alloc(10240));
    await flush();
    // 0.7 * 0 + 0.3 * 10240
    expect(meter.snapshot(1000).bytesInRate).toBeCloseTo(3072, 0);
    expect(meter.snapshot(2000).bytesInRate).toBeCloseTo(0.7 * 3072, 0);
  });

  it('reset() zeroes counters and rates', async () => {
    const { meter, local, upstream } = attachMeter();
    upstream.emit(Buffer.alloc(100));
    local.emit(Buffer.alloc(50));
    await flush();
    meter.snapshot(1000);

    meter.reset(2000);

    expect(meter.snapshot(3000)).toEqual({
      bytesIn: 0,
      bytesOut: 0,
      bytesInRate: 0,
      bytesOutRate: 0,
    });
  });
});
