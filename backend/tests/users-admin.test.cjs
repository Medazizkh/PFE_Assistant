const test = require('node:test');
const assert = require('node:assert/strict');
const { AuthService } = require('../dist/auth/auth.service');
const { createApp } = require('../dist/app');
const { DatabaseService } = require('../dist/database/database.service');
const { Workbook } = require('exceljs');

test('administration, session revocation and atomic Excel import', async t => {
  process.env.DATABASE_PATH = ':memory:';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  const app = await createApp();
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const url = await app.getUrl();
  const db = app.get(DatabaseService).db;
  const request = (path, method = 'GET', body, cookie) => fetch(url + '/api' + path, {
    method, headers: { Origin: process.env.FRONTEND_ORIGIN, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const credentials = { name: 'Admin', username: 'admin_test', password: 'Administration-2026!' };
  assert.equal((await request('/auth/register', 'POST', { ...credentials, role: 'admin' })).status, 404);
  await app.get(AuthService).register({ ...credentials, remember: false });
  db.prepare('UPDATE users SET must_change_password = 0').run();
  let response = await request('/auth/login', 'POST', credentials);
  let adminCookie = response.headers.get('set-cookie').split(';')[0];
  const admin = (await response.json()).user;
  assert.equal(admin.role, 'user', 'public registration cannot grant admin privileges');
  assert.equal((await request('/users', 'GET', undefined, adminCookie)).status, 403);
  assert.equal((await request('/users')).status, 401);
  db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(admin.id);

  response = await request('/users', 'POST', { name: 'Reader', username: 'reader', password: 'Reader-2026-password' }, adminCookie);
  assert.equal(response.status, 201);
  const reader = await response.json();
  assert.equal(reader.role, 'user');
  assert.equal(reader.password_hash, undefined);
  response = await request('/auth/login', 'POST', { username: 'reader', password: 'Reader-2026-password' });
  let readerCookie = response.headers.get('set-cookie').split(';')[0];
  for (const [path, method, body] of [
    ['/users', 'GET'], ['/users', 'POST', credentials],
    ['/users/' + admin.id, 'DELETE'], ['/users/' + admin.id + '/status', 'PATCH', { isActive: false }],
    ['/users/import', 'POST', { rows: [credentials] }], ['/users/import/template', 'GET'],
    ['/users/import/preview', 'POST', {}],
  ]) assert.equal((await request(path, method, body, readerCookie)).status, 403, path);

  assert.equal((await request('/users/' + admin.id, 'DELETE', undefined, adminCookie)).status, 409);
  assert.equal((await request('/users/' + admin.id + '/status', 'PATCH', { isActive: false }, adminCookie)).status, 409);
  assert.equal((await request('/users/' + reader.id + '/status', 'PATCH', { isActive: false }, adminCookie)).status, 200);
  assert.equal((await request('/auth/me', 'GET', undefined, readerCookie)).status, 401);
  assert.equal((await request('/auth/login', 'POST', { username: 'reader', password: 'Reader-2026-password' })).status, 401);
  assert.equal((await request('/users/' + reader.id + '/status', 'PATCH', { isActive: true }, adminCookie)).status, 200);

  const template = await request('/users/import/template', 'GET', undefined, adminCookie);
  assert.equal(template.status, 200);
  const workbook = new Workbook();
  await workbook.xlsx.load(Buffer.from(await template.arrayBuffer()));
  workbook.worksheets[0].addRow(['Premier', 'excel_one', '1']);
  workbook.worksheets[0].addRow(['Deuxième', 'excel_two', 'Excel-password-2026!']);
  const form = new FormData();
  form.append('file', new Blob([await workbook.xlsx.writeBuffer()]), 'users.xlsx');
  response = await fetch(url + '/api/users/import/preview', {
    method: 'POST', headers: { Origin: process.env.FRONTEND_ORIGIN, Cookie: adminCookie }, body: form,
  });
  assert.equal(response.status, 201);
  const preview = await response.json();
  assert.equal(preview.valid, 2);
  assert.equal(db.prepare("SELECT id FROM users WHERE username = 'excel_one'").get(), undefined);
  response = await request('/users/import', 'POST', { rows: preview.rows.map(row => ({ ...row, role: 'admin' })) }, adminCookie);
  assert.equal(response.status, 201);
  assert.equal((await response.json()).created, 2);
  assert.equal(db.prepare("SELECT role FROM users WHERE username = 'excel_one'").get().role, 'user');
  response = await request('/users/import', 'POST', { rows: [
    { name: 'New', username: 'never_created', password: 'Excel-password-2026!' },
    { name: 'Duplicate', username: 'EXCEL_ONE', password: 'Excel-password-2026!' },
  ] }, adminCookie);
  assert.equal(response.status, 400);
  assert.equal(db.prepare("SELECT id FROM users WHERE username = 'never_created'").get(), undefined);
  const shortResponse = await request('/users', 'POST', { ...credentials, username: 'short_password', password: '1' }, adminCookie);
  assert.equal(shortResponse.status, 201);
  const shortAccount = await shortResponse.json();
  assert.equal(shortAccount.mustChangePassword, true);
  assert.equal((await request('/users', 'POST', { ...credentials, username: 'empty_password', password: '' }, adminCookie)).status, 400);
  assert.equal((await request('/users', 'POST', { ...credentials, username: 'long_password', password: 'x'.repeat(129) }, adminCookie)).status, 400);
  assert.equal((await request('/users/' + shortAccount.id, 'DELETE', undefined, adminCookie)).status, 200);
  response = await request('/auth/login', 'POST', { username: 'reader', password: 'Reader-2026-password' });
  readerCookie = response.headers.get('set-cookie').split(';')[0];
  assert.equal((await response.json()).user.mustChangePassword, true);
  assert.equal((await request('/conversations', 'GET', undefined, readerCookie)).status, 403);
  assert.equal((await request('/auth/password', 'POST', { currentPassword: 'wrong', password: 'Personal-new-password-2026!' }, readerCookie)).status, 401);
  assert.equal((await request('/auth/password', 'POST', { currentPassword: 'Reader-2026-password', password: 'short' }, readerCookie)).status, 400);
  assert.equal((await request('/auth/password', 'POST', { currentPassword: 'Reader-2026-password', password: 'Reader-2026-password' }, readerCookie)).status, 400);
  assert.equal((await request('/auth/password', 'POST', { currentPassword: 'Reader-2026-password', password: 'Personal-new-password-2026!' }, readerCookie)).status, 201);
  assert.equal((await request('/auth/me', 'GET', undefined, readerCookie)).status, 401);
  assert.equal((await request('/auth/login', 'POST', { username: 'reader', password: 'Reader-2026-password' })).status, 401);
  response = await request('/auth/login', 'POST', { username: 'reader', password: 'Personal-new-password-2026!' });
  assert.equal((await response.json()).user.mustChangePassword, false);
  readerCookie = response.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('/conversations', 'GET', undefined, readerCookie)).status, 200);
  // An established account can change its own password again, independently of first login.
  const secondLogin = await request('/auth/login', 'POST', { username: 'reader', password: 'Personal-new-password-2026!' });
  const secondCookie = secondLogin.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('/auth/password', 'POST', {
    currentPassword: 'Personal-new-password-2026!', password: 'Another-personal-password-2026!', userId: admin.id,
  }, readerCookie)).status, 201);
  assert.equal((await request('/auth/me', 'GET', undefined, readerCookie)).status, 401);
  assert.equal((await request('/auth/me', 'GET', undefined, secondCookie)).status, 401);
  assert.equal((await request('/auth/login', 'POST', { username: 'reader', password: 'Personal-new-password-2026!' })).status, 401);
  assert.equal((await request('/auth/login', 'POST', { username: 'reader', password: 'Another-personal-password-2026!' })).status, 200);
  assert.equal((await request('/auth/me', 'GET', undefined, adminCookie)).status, 200);
  assert.equal((await request('/users/' + reader.id, 'DELETE', undefined, adminCookie)).status, 200);
  assert.equal(db.prepare('SELECT id FROM users WHERE id = ?').get(reader.id), undefined);
  const listing = await (await request('/users', 'GET', undefined, adminCookie)).json();
  assert.equal(listing.users.length, 3);
  assert.ok(listing.users.every(user => !('password_hash' in user)));
  assert.equal(listing.users.find(user => user.id === admin.id).hasSession, true);
});
