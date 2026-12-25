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

import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import BetterSqlite3 from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterEach, describe, expect, it } from 'vitest';
import { ChatRepository } from './chat';

const MIGRATIONS = join(process.cwd(), 'src/migrations');
const CHAT_MIGRATION = readdirSync(MIGRATIONS).find((name) => name.endsWith('_chat_agent_messages'))!;
const NOW = '2026-01-01T00:00:00.000Z';

function open() {
  const client = new BetterSqlite3(':memory:');
  client.pragma('foreign_keys = ON');
  return { client, db: drizzle({ client }) };
}

describe('chat_agent_messages migration', () => {
  const earlier = mkdtempSync(join(tmpdir(), 'termlnk-migrations-'));
  afterEach(() => rmSync(earlier, { recursive: true, force: true }));

  it('keeps visible messages and removes the hidden summary rows', async () => {
    cpSync(MIGRATIONS, earlier, { recursive: true, filter: (source) => !source.includes(CHAT_MIGRATION) });
    const { client, db } = open();
    migrate(db, { migrationsFolder: earlier });
    client.prepare('INSERT INTO chat_session (id, accessed_at, created_at, updated_at) VALUES (?, ?, ?, ?)').run('s', NOW, NOW, NOW);
    const insert = client.prepare('INSERT INTO chat_message (id, session_id, role, parts, hidden_in_ui, sort_order, accessed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insert.run('visible', 's', 'user', '[{"type":"text","text":"hi"}]', null, 0, NOW, NOW, NOW);
    insert.run('hidden', 's', 'user', '[]', 1, 1, NOW, NOW, NOW);

    migrate(db, { migrationsFolder: MIGRATIONS });

    const rows = await new ChatRepository({ db } as any).getMessages('s');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'visible', parts: [{ type: 'text', text: 'hi' }], agentMessages: [] });
  });
});

describe('ChatRepository', () => {
  it('round-trips the model-facing messages', async () => {
    const { db } = open();
    migrate(db, { migrationsFolder: MIGRATIONS });
    const repository = new ChatRepository({ db } as any);
    await repository.createSession({ id: 's' });
    const agentMessages = [{ role: 'assistant', content: [{ type: 'thinking', thinking: '', thinkingSignature: 'sig' }] }];

    await repository.addMessage({ id: 'm', sessionId: 's', role: 'assistant', parts: [], agentMessages, sortOrder: 0 });

    expect((await repository.getMessages('s'))[0].agentMessages).toEqual(agentMessages);
  });
});
