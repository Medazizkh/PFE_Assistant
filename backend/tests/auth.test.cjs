const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const argon2 = require('argon2');
const { AuthService } = require('../dist/auth/auth.service');
const { createApp } = require('../dist/app');
const { DatabaseService } = require('../dist/database/database.service');
const { ConversationsService } = require('../dist/conversations/conversations.service');

test('persistent cookie authentication and protected chat', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'pfe-auth-'));
  process.env.DATABASE_PATH = join(directory, 'auth.sqlite');
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  const origin = process.env.FRONTEND_ORIGIN;
  let app = await createApp();
  await app.listen(0, '127.0.0.1');
  let url = await app.getUrl();
  t.after(async () => { await app.close(); rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  const credentials = { name: 'Ali', username: 'Ali_test', password: 'A strong password 123!' };
  const post = (path, body, cookie, requestOrigin = origin) => fetch(`${url}/api${path}`, {
    method: 'POST', headers: {
      'Content-Type': 'application/json', ...(requestOrigin ? { Origin: requestOrigin } : {}), ...(cookie ? { Cookie: cookie } : {}),
    }, body: JSON.stringify(body),
  });
  const me = (cookie) => fetch(`${url}/api/auth/me`, { headers: cookie ? { Cookie: cookie } : {} });
  let cookie;
  let userId;

  await t.test('chat and me reject anonymous clients', async () => {
    assert.equal((await me()).status, 401);
    assert.equal((await post('/chat', { message: 'Bonjour' })).status, 401);
  });
  await t.test('origin checks reject CSRF on login, register and logout', async () => {
    for (const path of ['/auth/login', '/auth/logout']) {
      assert.equal((await post(path, credentials, null, 'https://evil.example')).status, 403);
      assert.equal((await post(path, credentials, null, null)).status, 403);
    }
  });
  await t.test('public registration is disabled and login creates a safe session', async () => {
    assert.equal((await post('/auth/register', credentials)).status, 404);
    await app.get(AuthService).register({ ...credentials, username: 'ali_test', remember: false });
    app.get(DatabaseService).db.prepare('UPDATE users SET must_change_password = 0').run();
    for (const input of [null, {}, { ...credentials, username: 'invalid user' }, { ...credentials, username: 'ab' }, { ...credentials, username: 'test@example.com' }]) {
      assert.equal((await post('/auth/login', input)).status, 400);
    }
    const response = await post('/auth/login', credentials);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.user.username, 'ali_test');
    assert.deepEqual(Object.keys(data.user).sort(), ['id', 'mustChangePassword', 'name', 'role', 'username']);
    userId = data.user.id;
    const setCookie = response.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    assert.doesNotMatch(setCookie, /Max-Age/i);
    cookie = setCookie.split(';')[0];
    const database = app.get(DatabaseService).db;
    const row = database.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    assert.match(row.password_hash, /^\$argon2id\$/);
    assert.equal(await argon2.verify(row.password_hash, credentials.password), true);
    const session = database.prepare('SELECT * FROM sessions WHERE user_id = ?').get(userId);
    assert.equal(session.token_hash, createHash('sha256').update(cookie.split('=')[1]).digest('hex'));
    assert.equal((await me(cookie)).status, 200);
  });
  await t.test('duplicate accounts and wrong passwords are rejected', async () => {
    assert.equal((await post('/auth/register', { ...credentials, username: ' ALI_TEST ' })).status, 404);
    const wrong = await post('/auth/login', { ...credentials, password: 'wrong' });
    const unknown = await post('/auth/login', { ...credentials, username: 'missing_user' });
    assert.equal(wrong.status, 401);
    assert.deepEqual(await wrong.json(), await unknown.json());
  });
  await t.test('users, sessions and conversation messages survive a server restart', async () => {
    const repository = app.get(ConversationsService);
    const conversation = repository.create(userId);
    const lease = repository.acquire(userId, conversation.id);
    repository.saveTurn(userId, conversation.id, lease, 'persisted-request', 'Question persistante', { reply: 'Réponse persistante', model: 'test-model' });
    await app.close();
    app = await createApp();
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
    const response = await me(cookie);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).user.id, userId);
    const saved = await fetch(`${url}/api/conversations/${conversation.id}/messages`, { headers: { Cookie: cookie } });
    assert.equal(saved.status, 200);
    const history = await saved.json();
    assert.deepEqual(history.messages.map((message) => message.content), ['Question persistante', 'Réponse persistante']);
  });
  await t.test('login rotates session and remember-me persists cookie', async () => {
    const response = await post('/auth/login', { ...credentials, remember: true }, cookie);
    assert.equal(response.status, 200);
    const setCookie = response.headers.get('set-cookie');
    assert.match(setCookie, /Max-Age=2592000/);
    assert.equal((await me(cookie)).status, 401);
    cookie = setCookie.split(';')[0];
    assert.equal((await me(cookie)).status, 200);
  });
  await t.test('expired and forged sessions are rejected', async () => {
    assert.equal((await me('pfe_session=' + 'a'.repeat(64))).status, 401);
    const db = app.get(DatabaseService).db;
    db.prepare('UPDATE sessions SET expires_at = ? WHERE user_id = ?').run(Date.now() - 1, userId);
    assert.equal((await me(cookie)).status, 401);
    const response = await post('/auth/login', credentials);
    assert.equal(response.status, 200);
    cookie = response.headers.get('set-cookie').split(';')[0];
  });
  await t.test('logout revokes session server-side', async () => {
    assert.equal((await post('/auth/logout', {}, cookie, 'https://evil.example')).status, 403);
    assert.equal((await me(cookie)).status, 200);
    const response = await post('/auth/logout', {}, cookie);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/);
    assert.equal((await me(cookie)).status, 401);
    assert.equal((await post('/chat', { message: 'Bonjour' }, cookie)).status, 401);
  });
  await t.test('login attempts are rate limited', async () => {
    let status;
    for (let attempt = 0; attempt < 11; attempt++) status = (await post('/auth/login', { ...credentials, password: 'wrong' })).status;
    assert.equal(status, 429);
  });
});

test('production session cookies are Secure and host-only', async (t) => {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  process.env.DATABASE_PATH = ':memory:';
  process.env.FRONTEND_ORIGIN = 'https://pfe.example';
  const app = await createApp();
  await app.listen(0, '127.0.0.1');
  t.after(async () => {
    await app.close();
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  });
  await app.get(AuthService).register({ name: 'Production', username: 'prod_test', password: 'Production password 123!', remember: false });
  const response = await fetch(`${await app.getUrl()}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://pfe.example' },
    body: JSON.stringify({ name: 'Production', username: 'prod_test', password: 'Production password 123!' }),
  });
  assert.equal(response.status, 200);
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /^__Host-pfe_session=/);
  assert.match(cookie, /; Secure/);
  assert.match(cookie, /; HttpOnly/);
  assert.match(cookie, /; Path=\//);
  assert.doesNotMatch(cookie, /Domain=/i);
});
