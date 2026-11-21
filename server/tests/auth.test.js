'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

before(h.start); after(h.stop);

test('register -> OTP -> authenticated session with httpOnly cookie', async () => {
  const c = h.client();
  const email = 'alice@example.test';
  const reg = await c.post('/api/auth/register', { full_name: 'Alice Doe', email: 'Alice@Example.test', phone: '+91 98765 43210', password: 'Secret123' });
  assert.equal(reg.status, 201);
  assert.equal(JSON.stringify(reg.body).includes('password'), false);
  assert.equal((await c.get('/api/auth/me')).status, 401, 'not logged in before verifying');
  const code = h.emailService.outbox.at(-1).text.match(/\b(\d{6})\b/)[1];
  const ver = await c.post('/api/auth/verify-otp', { email, code });
  assert.equal(ver.status, 200);
  assert.ok(ver.setCookie.some((x) => /HttpOnly/i.test(x) && /SameSite=Lax/i.test(x)), 'cookie must be HttpOnly + SameSite');
  const me = await c.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, email);
  assert.equal(me.body.user.role, 'user');
  assert.equal('password_hash' in me.body.user, false);
  await c.post('/api/auth/logout');
  assert.equal((await c.get('/api/auth/me')).status, 401);
  const login = await c.post('/api/auth/login', { email, password: 'Secret123' });
  assert.equal(login.status, 200);
});

test('passwords are stored hashed, never plaintext', async () => {
  const [row] = await h.db.query("SELECT password_hash FROM users WHERE email = 'alice@example.test'");
  assert.match(row.password_hash, /^\$2[aby]\$/);
});

test('validation rejects weak passwords, bad email and bad phone', async () => {
  const c = h.client();
  for (const bad of [
    { full_name: 'Bob', email: 'bob@example.test', phone: '+91 98765 43210', password: 'short1' },
    { full_name: 'Bob', email: 'bob@example.test', phone: '+91 98765 43210', password: 'allletters' },
    { full_name: 'Bob', email: 'not-an-email', phone: '+91 98765 43210', password: 'Secret123' },
    { full_name: 'Bob', email: 'bob@example.test', phone: 'abc', password: 'Secret123' },
  ]) {
    const r = await c.post('/api/auth/register', bad);
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.equal(r.body.error.code, 'validation_error');
  }
});

test('duplicate verified email is rejected; wrong OTP is rejected and locks after 5 attempts', async () => {
  const c = h.client();
  const dup = await c.post('/api/auth/register', { full_name: 'Alice Two', email: 'alice@example.test', phone: '+91 98765 43211', password: 'Secret123' });
  assert.equal(dup.status, 409);

  await c.post('/api/auth/register', { full_name: 'Carl', email: 'carl@example.test', phone: '+91 98765 43212', password: 'Secret123' });
  const code = h.emailService.outbox.at(-1).text.match(/\b(\d{6})\b/)[1];
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await c.post('/api/auth/verify-otp', { email: 'carl@example.test', code: wrong })).status, 400);
  const afterLock = await c.post('/api/auth/verify-otp', { email: 'carl@example.test', code });
  assert.equal(afterLock.status, 400, 'correct code must be refused once attempts are exhausted');
});

test('login: wrong password and unknown email give the same error; unverified cannot log in', async () => {
  const c = h.client();
  const a = await c.post('/api/auth/login', { email: 'alice@example.test', password: 'WrongPass1' });
  const b = await c.post('/api/auth/login', { email: 'nobody@example.test', password: 'WrongPass1' });
  assert.equal(a.status, 401); assert.equal(b.status, 401);
  assert.equal(a.body.error.message, b.body.error.message);
  const unv = await c.post('/api/auth/login', { email: 'carl@example.test', password: 'Secret123' });
  assert.equal(unv.status, 403);
  assert.equal(unv.body.error.code, 'email_not_verified');
});

test('deactivated accounts lose access immediately', async () => {
  const u = await h.makeUser();
  assert.equal((await u.client.get('/api/auth/me')).status, 200);
  await h.db.query('UPDATE users SET is_active = 0 WHERE id = ?', [u.id]);
  assert.equal((await u.client.get('/api/auth/me')).status, 401);
});

test('protected routes require auth; foreign Origin on mutations is blocked', async () => {
  const c = h.client();
  for (const p of ['/api/requests', '/api/contacts', '/api/notifications', '/api/admin/stats', '/api/profile']) assert.equal((await c.get(p)).status, 401, p);
  const u = await h.makeUser();
  const evil = await u.client.post('/api/contacts', { name: 'X', phone: '+91 98765 43210' }, { Origin: 'https://evil.example' });
  assert.equal(evil.status, 403);
});
