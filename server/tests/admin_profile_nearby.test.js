'use strict';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const h = require('./helpers');
const nearby = require('../src/services/nearbyService');

before(h.start); after(h.stop); beforeEach(h.reset);

test('admin endpoints are admin-only', async () => {
  const user = await h.makeUser(); const resp = await h.makeUser({ role: 'responder' }); const admin = await h.makeUser({ role: 'admin' });
  for (const p of ['/api/admin/stats', '/api/admin/users', '/api/admin/responders']) {
    assert.equal((await user.client.get(p)).status, 403, `user ${p}`);
    assert.equal((await resp.client.get(p)).status, 403, `responder ${p}`);
    assert.equal((await admin.client.get(p)).status, 200, `admin ${p}`);
  }
});

test('admin stats reflect real data', async () => {
  const user = await h.makeUser(); const resp = await h.makeUser({ role: 'responder' }); const admin = await h.makeUser({ role: 'admin' });
  const id = (await user.client.post('/api/requests', h.sosBody({ category: 'fire', severity: 'critical' }))).body.request.id;
  await resp.client.post(`/api/requests/${id}/claim`);
  const s = (await admin.client.get('/api/admin/stats')).body;
  assert.equal(s.totals.all, 1); assert.equal(s.totals.active, 1);
  assert.equal(s.byCategory.fire, 1); assert.equal(s.bySeverity.critical, 1); assert.equal(s.byStatus.assigned, 1);
  assert.equal(s.last7Days.length, 7); assert.equal(s.last7Days[6].count, 1);
  assert.equal(s.responders.find((r) => r.id === resp.id).openRequests, 1);
  assert.equal(s.averageMinutesToAcknowledge, 0);
});

test('admin can promote users, search users; cannot demote/deactivate self or last admin', async () => {
  const user = await h.makeUser({ name: 'Zed Searchable' }); const admin = await h.makeUser({ role: 'admin' });
  assert.equal((await admin.client.get('/api/admin/users?q=Searchable')).body.total, 1);
  assert.equal((await admin.client.get('/api/admin/users?role=admin')).body.total, 1);
  const up = await admin.client.patch(`/api/admin/users/${user.id}`, { role: 'responder' });
  assert.equal(up.body.user.role, 'responder');
  assert.equal((await user.client.get('/api/admin/stats')).status, 403, 'user (now responder) still not admin');
  assert.equal((await admin.client.patch(`/api/admin/users/${admin.id}`, { role: 'user' })).status, 409);
  assert.equal((await admin.client.patch(`/api/admin/users/${admin.id}`, { is_active: false })).status, 409);
  assert.equal((await admin.client.patch(`/api/admin/users/${user.id}`, { role: 'superuser' })).status, 400);
  assert.equal((await admin.client.patch(`/api/admin/users/${user.id}`, { password_hash: 'x' })).status, 400, 'unknown fields rejected');
  assert.equal((await admin.client.patch('/api/admin/users/999999', { role: 'user' })).status, 404);
  await admin.client.patch(`/api/admin/users/${user.id}`, { is_active: false });
  assert.equal((await user.client.get('/api/auth/me')).status, 401);
});

test('profile: update, mass-assignment is blocked, password change, account deletion cascades', async () => {
  const u = await h.makeUser();
  const up = await u.client.patch('/api/profile', { city: 'Bengaluru', blood_group: 'O+', medical_notes: 'Asthma', share_location_default: false });
  assert.equal(up.body.user.city, 'Bengaluru'); assert.equal(up.body.user.shareLocationDefault, false);
  assert.equal((await u.client.patch('/api/profile', { role: 'admin' })).status, 400, 'cannot self-promote');
  assert.equal((await u.client.patch('/api/profile', { blood_group: 'Z+' })).status, 400);

  assert.equal((await u.client.post('/api/profile/password', { current_password: 'wrong', new_password: 'NewPassw0rd' })).status, 400);
  assert.equal((await u.client.post('/api/profile/password', { current_password: u.password, new_password: 'weak' })).status, 400);
  assert.equal((await u.client.post('/api/profile/password', { current_password: u.password, new_password: 'NewPassw0rd' })).status, 200);
  const fresh = h.client();
  assert.equal((await fresh.post('/api/auth/login', { email: u.email, password: u.password })).status, 401);
  assert.equal((await fresh.post('/api/auth/login', { email: u.email, password: 'NewPassw0rd' })).status, 200);

  await u.client.post('/api/contacts', { name: 'Mom', phone: '+91 98765 00001' });
  await u.client.post('/api/requests', h.sosBody());
  assert.equal((await u.client.post('/api/profile/delete', { password: 'wrong' })).status, 400);
  assert.equal((await u.client.post('/api/profile/delete', { password: 'NewPassw0rd' })).status, 200);
  for (const t of ['users', 'emergency_contacts', 'emergency_requests', 'request_events']) assert.equal(Number((await h.db.query(`SELECT COUNT(*) c FROM ${t}`))[0].c), 0, t);
});

test('the only admin cannot delete their account', async () => {
  const admin = await h.makeUser({ role: 'admin' });
  assert.equal((await admin.client.post('/api/profile/delete', { password: admin.password })).status, 409);
});

test('avatar upload checks real file contents, size and replaces the old file', async () => {
  const u = await h.makeUser();
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  const form = (buf, name, type) => { const f = new FormData(); f.append('avatar', new Blob([buf], { type }), name); return f; };

  const fake = await u.client.post('/api/profile/avatar', form(Buffer.from('<?php echo 1; ?>'), 'evil.png', 'image/png'));
  assert.equal(fake.status, 400, 'spoofed MIME type + extension must be rejected by signature check');
  const big = await u.client.post('/api/profile/avatar', form(Buffer.concat([png, Buffer.alloc(2.5 * 1024 * 1024)]), 'big.png', 'image/png'));
  assert.equal(big.status, 400);

  const ok = await u.client.post('/api/profile/avatar', form(png, 'me.png', 'image/png'));
  assert.equal(ok.status, 200);
  const url = ok.body.user.profileImage;
  assert.match(url, /^\/uploads\/avatars\/[A-Za-z0-9_-]+\.png$/);
  const file = `${process.env.UPLOAD_DIR}/avatars/${url.split('/').pop()}`;
  assert.ok(fs.existsSync(file));
  const ok2 = await u.client.post('/api/profile/avatar', form(png, 'me2.png', 'image/png'));
  assert.equal(fs.existsSync(file), false, 'old avatar file removed');
  const rm = await u.client.del('/api/profile/avatar');
  assert.equal(rm.body.user.profileImage, null);
  assert.equal(fs.existsSync(`${process.env.UPLOAD_DIR}/avatars/${ok2.body.user.profileImage.split('/').pop()}`), false);
});

test('nearby: parses Overpass data, sorts by distance, drops unnamed, caches, validates input, handles upstream failure', async () => {
  const u = await h.makeUser();
  let calls = 0;
  nearby._clearCache();
  nearby._setFetch(async (_url, opts) => {
    calls += 1;
    assert.match(decodeURIComponent(opts.body), /around:3000,12.97,77.59/);
    return { ok: true, json: async () => ({ elements: [
      { type: 'node', id: 1, lat: 12.99, lon: 77.60, tags: { amenity: 'hospital', name: 'Far Hospital', phone: '+91 80 1' } },
      { type: 'way', id: 2, center: { lat: 12.971, lon: 77.591 }, tags: { amenity: 'police', name: 'Near Police Station' } },
      { type: 'node', id: 3, lat: 12.972, lon: 77.592, tags: { amenity: 'pharmacy' } },
      { type: 'node', id: 4, lat: 12.98, lon: 77.60, tags: { healthcare: 'blood_donation', name: 'City Blood Bank' } },
      { type: 'node', id: 5, lat: 12.98, lon: 77.60, tags: { amenity: 'cafe', name: 'Cafe' } },
    ] }) };
  });
  const r = await u.client.get('/api/nearby?lat=12.97&lng=77.59&radius=3000');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.places.map((p) => p.name), ['Near Police Station', 'City Blood Bank', 'Far Hospital']);
  assert.deepEqual(r.body.places.map((p) => p.type), ['police', 'blood_bank', 'hospital']);
  assert.ok(r.body.places[0].distanceKm < 1);
  const again = await u.client.get('/api/nearby?lat=12.97&lng=77.59&radius=3000');
  assert.equal(again.body.cached, true); assert.equal(calls, 1);

  assert.equal((await u.client.get('/api/nearby?lat=999&lng=0')).status, 400);
  assert.equal((await u.client.get('/api/nearby?lat=abc&lng=0')).status, 400);
  assert.equal((await h.client().get('/api/nearby?lat=1&lng=1')).status, 401);

  nearby._setFetch(async () => ({ ok: false, status: 429 }));
  const fail = await u.client.get('/api/nearby?lat=40&lng=40&radius=1000');
  assert.equal(fail.status, 502);
  assert.equal(fail.body.error.code, 'upstream_unavailable');
});

test('health endpoint, unknown API route 404 JSON, malformed JSON 400, errors never leak stack traces', async () => {
  const c = h.client();
  assert.equal((await c.get('/api/health')).body.status, 'ok');
  const nf = await c.get('/api/does-not-exist');
  assert.equal(nf.status, 404); assert.equal(nf.body.error.code, 'not_found');
  const bad = await h.raw('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json' });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error.code, 'bad_json');
  const huge = await h.raw('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'a@b.co', password: 'x'.repeat(100000) }) });
  assert.equal(huge.status, 413);
  const u = await h.makeUser();
  const headers = (await u.client.get('/api/auth/me')).headers;
  assert.equal(headers.get('x-powered-by'), null);
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.match(headers.get('content-security-policy'), /default-src 'self'/);
});
