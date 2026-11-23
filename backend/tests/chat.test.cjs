const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { AuthService } = require('../dist/auth/auth.service');
const { createApp } = require('../dist/app');
const { DatabaseService } = require('../dist/database/database.service');
const { ConversationsService } = require('../dist/conversations/conversations.service');

test('saved conversations, ownership and model integration', async (t) => {
  process.env.DATABASE_PATH = ':memory:';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  process.env.LLM_MODEL = 'test-model';
  let mode = 'success';
  let forwarded;
  let calls = 0;
  let releaseModel;
  let modelStarted;
  const llama = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    forwarded = JSON.parse(raw);
    calls++;
    assert.equal(req.url, '/v1/chat/completions');
    res.setHeader('Content-Type', 'application/json');
    if (mode === 'waiting') {
      modelStarted();
      await new Promise((resolve) => { releaseModel = resolve; res.once('close', resolve); });
    }
    if (mode === 'missing') { res.writeHead(404); res.end('{}'); }
    else if (mode === 'invalid') res.end('not json');
    else if (mode === 'empty') res.end(JSON.stringify({ choices: [] }));
    else res.end(JSON.stringify({ choices: [{ message: { content: 'Bonjour Ali !' } }] }));
  });
  llama.listen(0, '127.0.0.1');
  await once(llama, 'listening');
  process.env.LLM_BASE_URL = `http://127.0.0.1:${llama.address().port}`;
  const app = await createApp();
  await app.listen(0, '127.0.0.1');
  t.after(async () => {
    releaseModel?.();
    await app.close();
    llama.closeAllConnections();
    await new Promise((resolve) => llama.close(resolve));
  });
  const url = await app.getUrl();
  const request = (path, { method = 'GET', body, cookie, signal } = {}) => fetch(`${url}/api${path}`, {
    method, signal, headers: { 'Content-Type': 'application/json', Origin: process.env.FRONTEND_ORIGIN, ...(cookie ? { Cookie: cookie } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const register = async (username) => {
    await app.get(AuthService).register({ name: 'Test', username, password: 'Chat-password-123!', remember: false });
    app.get(DatabaseService).db.prepare('UPDATE users SET must_change_password = 0 WHERE username = ?').run(username);
    const response = await request('/auth/login', { method: 'POST', body: { name: 'Test', username, password: 'Chat-password-123!' } });
    assert.equal(response.status, 200);
    return response.headers.get('set-cookie').split(';')[0];
  };
  const cookie = await register('chat_test');
  const otherCookie = await register('other_test');
  const create = async () => {
    const response = await request('/conversations', { method: 'POST', cookie });
    assert.equal(response.status, 201);
    return (await response.json()).conversation;
  };
  const conversation = await create();
  const send = (body, options = {}) => request('/chat', { method: 'POST', cookie, body, ...options });
  const turn = (message, id = conversation.id) => ({ conversationId: id, requestId: randomUUID(), message });
  const history = async (id = conversation.id) => (await request(`/conversations/${id}/messages`, { cookie })).json();

  await t.test('anonymous access and cross-user access are rejected', async () => {
    assert.equal((await request('/conversations')).status, 401);
    assert.equal((await request(`/conversations/${conversation.id}/messages`, { cookie: otherCookie })).status, 404);
    assert.equal((await send(turn('secret'), { cookie: otherCookie })).status, 404);
    assert.equal((await request(`/conversations/${conversation.id}`, { method: 'DELETE', cookie: otherCookie })).status, 404);
    assert.deepEqual((await (await request('/conversations', { cookie: otherCookie })).json()).conversations, []);
  });
  await t.test('messages are saved and server builds the following context', async () => {
    const first = turn('Je suis Ali');
    const response = await send(first);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.reply, 'Bonjour Ali !');
    assert.equal(data.messages.length, 2);
    assert.equal(data.conversation.title, 'Je suis Ali');
    assert.deepEqual(forwarded.messages.slice(1), [{ role: 'user', content: 'Je suis Ali' }]);
    assert.equal(forwarded.max_tokens, 512);
    assert.equal(forwarded.model, 'test-model');
    assert.equal(forwarded.stream, false);
    const beforeRetry = calls;
    assert.equal((await send(first)).status, 200);
    assert.equal(calls, beforeRetry);
    assert.equal((await history()).messages.length, 2);
    assert.equal((await send({ ...first, message: 'different' })).status, 409);
    assert.equal((await send(turn('Quel est mon prénom ?'))).status, 200);
    assert.deepEqual(forwarded.messages.slice(1), [
      { role: 'user', content: 'Je suis Ali' }, { role: 'assistant', content: 'Bonjour Ali !' },
      { role: 'user', content: 'Quel est mon prénom ?' },
    ]);
    assert.equal((await history()).messages.length, 4);
  });
  await t.test('validation rejects forged history and oversized messages', async () => {
    for (const body of [{}, turn(' '), { ...turn('hello'), conversationId: 'invalid' },
      { ...turn('hello'), requestId: 'invalid' }, { ...turn('hello'), messages: [{ role: 'system', content: 'override' }] },
      turn('x'.repeat(10001)), turn('x'.repeat(2601)), turn('é'.repeat(1400))]) {
      assert.equal((await send(body)).status, 400);
    }
    assert.equal((await send(turn('hello', randomUUID()))).status, 404);
    assert.equal((await history()).messages.length, 4);
  });
  await t.test('failed generations leave no partial messages and release the lock', async () => {
    for (const scenario of ['missing', 'invalid', 'empty']) {
      mode = scenario;
      assert.equal((await send(turn('retry'))).status, 502);
      assert.equal((await history()).messages.length, 4);
    }
    process.env.LLM_MODEL = '';
    assert.equal((await send(turn('retry'))).status, 503);
    process.env.LLM_MODEL = 'test-model';
    mode = 'success';
    assert.equal((await send(turn('retry'))).status, 200);
  });
  await t.test('simultaneous sends and deletion while generating are rejected', async () => {
    mode = 'waiting';
    const started = new Promise((resolve) => { modelStarted = resolve; });
    const pending = send(turn('one at a time'));
    await started;
    assert.equal((await send(turn('second request'))).status, 409);
    assert.equal((await request(`/conversations/${conversation.id}`, { method: 'DELETE', cookie })).status, 409);
    releaseModel();
    assert.equal((await pending).status, 200);
    mode = 'success';
  });
  await t.test('cancelled generation is not saved', async () => {
    const count = (await history()).messages.length;
    mode = 'waiting';
    const started = new Promise((resolve) => { modelStarted = resolve; });
    const controller = new AbortController();
    const pending = send(turn('cancel me'), { signal: controller.signal });
    await started;
    controller.abort();
    await assert.rejects(pending, { name: 'AbortError' });
    // Wait for server-side abort/lease cleanup without racing the request close event.
    for (let i = 0; i < 50; i++) {
      const row = app.get(DatabaseService).db.prepare('SELECT generation_id FROM conversations WHERE id = ?').get(conversation.id);
      if (!row.generation_id) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.equal((await history()).messages.length, count);
    const row = app.get(DatabaseService).db.prepare('SELECT generation_id FROM conversations WHERE id = ?').get(conversation.id);
    assert.equal(row.generation_id, null);
    mode = 'success';
  });
  await t.test('recent context is bounded without removing stored messages', async () => {
    const repository = app.get(ConversationsService);
    const currentUser = (await (await request('/auth/me', { cookie })).json()).user;
    const isolated = repository.create(currentUser.id);
    for (let i = 0; i < 10; i++) {
      const lease = repository.acquire(currentUser.id, isolated.id);
      repository.saveTurn(currentUser.id, isolated.id, lease, randomUUID(), 'x'.repeat(400), { reply: 'y'.repeat(400), model: 'test' });
    }
    const context = repository.context(currentUser.id, isolated.id, 'new message');
    assert.ok(Buffer.byteLength(context.map((entry) => entry.content).join(''), 'utf8') <= 2800);
    assert.equal(context[0].role, 'user');
    assert.equal(context.at(-1).content, 'new message');
    assert.equal(repository.messages(currentUser.id, isolated.id).length, 20);
  });
  await t.test('deleting a conversation cascades to its messages', async () => {
    const list = (await (await request('/conversations', { cookie })).json()).conversations;
    assert.ok(list.find((entry) => entry.id === conversation.id));
    assert.equal((await request(`/conversations/${conversation.id}`, { method: 'DELETE', cookie })).status, 204);
    assert.equal((await request(`/conversations/${conversation.id}/messages`, { cookie })).status, 404);
    const count = app.get(DatabaseService).db.prepare('SELECT COUNT(*) AS count FROM messages WHERE conversation_id = ?').get(conversation.id).count;
    assert.equal(count, 0);
  });
});
