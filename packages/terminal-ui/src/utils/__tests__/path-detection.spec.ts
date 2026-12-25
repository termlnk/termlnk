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

import { posix, win32 } from '@termlnk/core';
import { describe, expect, it } from 'vitest';
import { findPathAt, resolvePath } from '../path-detection';

function pathUnder(text: string, word: string): string | null {
  return findPathAt(text, text.indexOf(word));
}

describe('findPathAt', () => {
  it.each([
    [' M src/server/index.ts', 'server', 'src/server/index.ts'],
    ['src/a.ts:42:7 - error TS2345: nope', 'src', 'src/a.ts'],
    ['src/a.ts(42,7): error', 'a.ts', 'src/a.ts'],
    ['    at run (/app/lib/main.js:10:3)', 'main', '/app/lib/main.js'],
    ['see "~/notes/todo.md".', 'todo', '~/notes/todo.md'],
    ['modified: package.json', 'package', 'package.json'],
    ['-rw-r--r-- 1 me me 0 .gitignore', '.git', '.gitignore'],
    ['app/[slug]/(group)/page.tsx', 'slug', 'app/[slug]/(group)/page.tsx'],
    ['--config=/etc/nginx/nginx.conf', 'nginx', '/etc/nginx/nginx.conf'],
    ['deploy@10.0.0.1:/var/log/app.log', 'var', '/var/log/app.log'],
    ['C:\\Users\\me\\a.txt:3', 'Users', 'C:\\Users\\me\\a.txt'],
    ['文档/说明.txt', '说明', '文档/说明.txt'],
  ])('%s', (text, word, expected) => {
    expect(pathUnder(text, word)).toBe(expected);
  });

  it.each([
    ['open https://vite.dev/guide/', 'vite'],
    ['took 3.21s on 1.2.3', '3.21'],
    ['just some words', 'some'],
    ['a / b', '/'],
    ['src/a.ts  ', '  '],
  ])('ignores %s', (text, word) => {
    expect(pathUnder(text, word)).toBeNull();
  });
});

describe('resolvePath', () => {
  it('resolves against the working directory and home', () => {
    expect(resolvePath('../b.ts', { api: posix, cwd: '/app/src' })).toBe('/app/b.ts');
    expect(resolvePath('/etc//hosts', { api: posix, cwd: '' })).toBe('/etc/hosts');
    expect(resolvePath('~/x', { api: posix, cwd: '/', home: '/home/me' })).toBe('/home/me/x');
    expect(resolvePath('a.txt', { api: win32, cwd: 'C:\\w' })).toBe('C:\\w\\a.txt');
  });

  it('leaves what it cannot know to the caller', () => {
    expect(resolvePath('a.txt', { api: posix, cwd: '' })).toBeNull();
    expect(resolvePath('~/x', { api: posix, cwd: '/' })).toBe('~/x');
  });
});
