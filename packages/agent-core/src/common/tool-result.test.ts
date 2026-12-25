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

import { describe, expect, it } from 'vitest';
import { createHookedExecute } from './tool-hooks';
import { toAgentToolResult } from './tool-result';

describe('toAgentToolResult', () => {
  it('keeps images, text resources and the error flag', () => {
    const result = toAgentToolResult({
      content: [
        { type: 'text', text: 'a' },
        { type: 'image', data: 'AAAA', mimeType: 'image/png' },
        { type: 'resource', resource: { uri: 'file:///a', text: 'body' } },
        { type: 'resource', resource: { uri: 'file:///b', mimeType: 'application/zip', blob: 'AAAA' } },
        { type: 'resource_link', uri: 'file:///c', name: 'c' },
      ],
      isError: true,
    });
    expect(result.isError).toBe(true);
    expect(result.content).toEqual([
      { type: 'text', text: 'a' },
      { type: 'image', data: 'AAAA', mimeType: 'image/png' },
      { type: 'text', text: 'body' },
      { type: 'text', text: '[Resource file:///b (application/zip)]' },
      { type: 'text', text: '[Resource file:///c "c"]' },
    ]);
  });

  it('falls back to structured content when there are no blocks', () => {
    expect(toAgentToolResult({ content: [], structuredContent: { a: 1 } }).content).toEqual([{ type: 'text', text: '{"a":1}' }]);
  });
});

describe('createHookedExecute', () => {
  it('reports a thrown error as a failed call', async () => {
    const execute = createHookedExecute('x', async () => {
      throw new Error('boom');
    }, { hookService: null, logService: { error: () => {} } as any, getThreadId: () => null });
    expect(await execute('id', {})).toMatchObject({ isError: true, content: [{ text: 'Error: boom' }] });
  });
});
