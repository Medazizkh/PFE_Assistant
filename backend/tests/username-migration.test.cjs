const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { randomBytes, createHash, randomUUID } = require('node:crypto');
const argon2 = require('argon2');
const { createApp } = require('../dist/app');
const { DatabaseService } = require('../dist/database/database.service');

test('legacy email migration preserves passwords, sessions and history and handles username collisions', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'pfe-usernames-'));
  process.env.DATABASE_PATH = join(directory, 'legacy.sqlite');
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  let app = await createApp();
  t.after(async () => { await app.close(); rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  const db = app.get(DatabaseService).db;
  db.exec('ALTER TABLE users RENAME COLUMN username TO email');
  const password = 'Old-password-2026!';
  const hash = await argon2.hash(password);
  const userId = randomUUID();
  const conversationId = randomUUID();
  const insert = db.prepare('INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)');
  insert.run(userId, 'Compte Test', 'test@pfe.local', hash, '2026-01-01');
  insert.run(randomUUID(), 'Alice', 'alice@one.local', hash, '2026-01-02');
  insert.run(randomUUID(), 'Alice Two', 'alice@two.local', hash, '2026-01-03');
  insert.run(randomUUID(), 'Short', 'ab@pfe.local', hash, '2026-01-04');
  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(createHash('sha256').update(token).digest('hex'), userId, Date.now() + 60000);
  db.prepare('INSERT INTO conversations (id, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(conversationId, userId, 'Existing history', '2026-01-01', '2026-01-01');
  db.prepare('INSERT INTO messages (id, conversation_id, request_id, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(randomUUID(), conversationId, randomUUID(), 'user', 'Saved question', '2026-01-01');
  await app.close();
  app = await createApp();
  await app.listen(0, '127.0.0.1');
  const migrated = app.get(DatabaseService).db;
  assert.deepEqual(migrated.prepare('SELECT username FROM users ORDER BY created_at').all().map((row) => row.username), ['test', 'alice', 'alice-2', 'abx']);
  assert.ok(!migrated.prepare('PRAGMA table_info(users)').all().some((column) => column.name === 'email'));
  const url = await app.getUrl();
  const me = await fetch(`${url}/api/auth/me`, { headers: { Cookie: `pfe_session=${token}` } });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.username, 'test');
  const history = await fetch(`${url}/api/conversations/${conversationId}/messages`, { headers: { Cookie: `pfe_session=${token}` } });
  assert.equal((await history.json()).messages[0].content, 'Saved question');
  const login = await fetch(`${url}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: process.env.FRONTEND_ORIGIN },
    body: JSON.stringify({ username: ' TEST ', password }),
  });
  assert.equal(login.status, 200);
  assert.equal((await login.json()).user.id, userId);
  // Migration is idempotent on subsequent startups.
  await app.close();
  app = await createApp();
  assert.equal(app.get(DatabaseService).db.prepare('SELECT COUNT(*) AS count FROM users').get().count, 4);
});
