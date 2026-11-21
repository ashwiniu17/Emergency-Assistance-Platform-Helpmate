'use strict';
// Test environment must be set BEFORE any app module loads config.
process.env.NODE_ENV = 'test';
process.env.DB_NAME = process.env.TEST_DB_NAME || 'helpmate_test';
process.env.BCRYPT_ROUNDS = '4';
process.env.UPLOAD_DIR = require('path').join(require('os').tmpdir(), 'helpmate-test-uploads');

const config = require('../src/config/env');
const migrate = require('../src/db/migrate');
const db = require('../src/db/pool');
const createApp = require('../src/app');
const emailService = require('../src/services/emailService');

let server; let base;

async function start() {
  await migrate();
  await reset();
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
async function stop() { await new Promise((r) => server.close(r)); await db.close(); }

async function reset() {
  await db.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const t of ['notifications', 'contact_notifications', 'request_messages', 'request_events', 'emergency_requests', 'emergency_contacts', 'email_otps', 'users']) await db.query(`TRUNCATE TABLE ${t}`);
  await db.query('SET FOREIGN_KEY_CHECKS = 1');
  emailService.outbox.length = 0;
}

/** Minimal client that keeps the auth cookie per "session". */
function client() {
  let cookie = '';
  const call = async (method, path, body, headers = {}) => {
    const isForm = body instanceof FormData;
    const res = await fetch(base + path, {
      method, redirect: 'manual',
      headers: { ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
    const set = res.headers.getSetCookie?.() || [];
    for (const c of set) { const [pair] = c.split(';'); if (pair.startsWith(`${config.jwt.cookieName}=`)) cookie = pair.endsWith('=') ? '' : pair; }
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = text; }
    return { status: res.status, body: json, headers: res.headers, setCookie: set };
  };
  return { get: (p, h) => call('GET', p, null, h), post: (p, b, h) => call('POST', p, b ?? {}, h), put: (p, b) => call('PUT', p, b), patch: (p, b) => call('PATCH', p, b), del: (p) => call('DELETE', p) };
}

let counter = 0;
/** Registers + verifies a user via the real API, optionally promotes role, returns a logged-in client. */
async function makeUser({ role = 'user', name, email } = {}) {
  counter += 1;
  const data = { full_name: name || `Test ${role} ${counter}`, email: email || `${role}${counter}-${Date.now()}@example.test`, phone: `+91 90000 ${String(10000 + counter)}`, password: 'Passw0rd!x' };
  const c = client();
  const reg = await c.post('/api/auth/register', data);
  if (reg.status !== 201) throw new Error(`register failed ${JSON.stringify(reg.body)}`);
  const mail = [...emailService.outbox].reverse().find((m) => m.to === data.email);
  const code = mail.text.match(/\b(\d{6})\b/)[1];
  const ver = await c.post('/api/auth/verify-otp', { email: data.email, code });
  if (ver.status !== 200) throw new Error(`verify failed ${JSON.stringify(ver.body)}`);
  const id = ver.body.user.id;
  if (role !== 'user') await db.query('UPDATE users SET role = ? WHERE id = ?', [role, id]);
  return { client: c, id, ...data, role };
}

const sosBody = (over = {}) => ({ category: 'medical', severity: 'high', description: 'Chest pain', shareLocation: true, location: { latitude: 12.97, longitude: 77.59, accuracy: 20 }, notifyContacts: false, ...over });
const waitFor = async (fn, ms = 3000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('waitFor timed out'); await new Promise((r) => setTimeout(r, 50)); } };

const raw = (path, opts) => fetch(base + path, opts);
module.exports = { raw, start, stop, reset, client, makeUser, sosBody, waitFor, db, emailService };
