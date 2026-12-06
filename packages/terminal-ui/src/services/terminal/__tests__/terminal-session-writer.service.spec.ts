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

import type { Nullable } from '@termlnk/core';
import { describe, expect, it, vi } from 'vitest';
import { TerminalSessionWriterService } from '../terminal-session-writer.service';
import { TerminalUIService } from '../terminal-ui.service';

function createTestBed() {
  const terminalUIService = new TerminalUIService();
  const writerService = new TerminalSessionWriterService(terminalUIService);
  return { terminalUIService, writerService };
}

describe('terminalSessionWriterService', () => {
  it('exposes the active session only once it is ready and its type has a writer', () => {
    const { terminalUIService, writerService } = createTestBed();
    const seen: Nullable<string>[] = [];
    const sub = writerService.writableActiveSessionId$.subscribe((id) => seen.push(id));

    terminalUIService.addSession({ id: 's1', type: 'local', hostId: '', hostName: 'Local' });
    const writer = writerService.registerWriter('local', vi.fn(async () => {}));
    terminalUIService.updateSessionStatus('s1', 'ready');
    writer.dispose();

    expect(seen).toEqual([null, 's1', null]);
    sub.unsubscribe();
    writerService.dispose();
  });

  it('ignores active sessions whose type has no writer', () => {
    const { terminalUIService, writerService } = createTestBed();
    writerService.registerWriter('local', vi.fn(async () => {}));
    terminalUIService.addSession({ id: 'other', type: 'custom', hostId: '', hostName: 'Other', status: 'ready' });

    expect(writerService.getWritableActiveSessionId()).toBeNull();
    writerService.dispose();
  });

  it('routes writes to the writer of the session type', async () => {
    const { terminalUIService, writerService } = createTestBed();
    const ssh = vi.fn(async () => {});
    const local = vi.fn(async () => {});
    writerService.registerWriter('ssh', ssh);
    writerService.registerWriter('local', local);
    terminalUIService.addSession({ id: 's1', type: 'ssh', hostId: 'h1', hostName: 'h1', status: 'ready' });

    await writerService.write('s1', 'ls\r');

    expect(ssh).toHaveBeenCalledWith('s1', 'ls\r');
    expect(local).not.toHaveBeenCalled();
    await expect(writerService.write('missing', 'ls\r')).rejects.toThrow();
    writerService.dispose();
  });

  it('keeps a replacement writer when the replaced registration is disposed', () => {
    const { terminalUIService, writerService } = createTestBed();
    terminalUIService.addSession({ id: 's1', type: 'local', hostId: '', hostName: 'Local', status: 'ready' });
    const first = writerService.registerWriter('local', vi.fn(async () => {}));
    writerService.registerWriter('local', vi.fn(async () => {}));

    first.dispose();

    expect(writerService.getWritableActiveSessionId()).toBe('s1');
    writerService.dispose();
  });

  it('resolves whenWritable once the session becomes ready', async () => {
    const { terminalUIService, writerService } = createTestBed();
    writerService.registerWriter('ssh', vi.fn(async () => {}));
    terminalUIService.addSession({ id: 's1', type: 'ssh', hostId: 'h1', hostName: 'h1' });

    const writable = writerService.whenWritable('s1');
    terminalUIService.updateSessionStatus('s1', 'auth_failed');
    terminalUIService.updateSessionStatus('s1', 'ready');

    await expect(writable).resolves.toBe(true);
    writerService.dispose();
  });

  it('resolves whenWritable to false when the tab closes first or has no writer', async () => {
    const { terminalUIService, writerService } = createTestBed();
    writerService.registerWriter('ssh', vi.fn(async () => {}));
    terminalUIService.addSession({ id: 's1', type: 'ssh', hostId: 'h1', hostName: 'h1' });
    terminalUIService.addSession({ id: 'other', type: 'custom', hostId: '', hostName: 'Other', status: 'ready' });

    const closed = writerService.whenWritable('s1');
    terminalUIService.removeSession('s1');

    await expect(closed).resolves.toBe(false);
    await expect(writerService.whenWritable('other')).resolves.toBe(false);
    writerService.dispose();
  });
});
