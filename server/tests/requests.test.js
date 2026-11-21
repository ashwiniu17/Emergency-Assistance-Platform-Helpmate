'use strict';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

before(h.start); after(h.stop); beforeEach(h.reset);

const setup = async () => ({
  user: await h.makeUser(), other: await h.makeUser(),
  responder: await h.makeUser({ role: 'responder' }), responder2: await h.makeUser({ role: 'responder' }),
  admin: await h.makeUser({ role: 'admin' }),
});

test('create validates input and returns a pending request with permissions', async () => {
  const { user } = await setup();
  for (const bad of [{ category: 'nope' }, { severity: 'extreme' }, { location: { latitude: 200, longitude: 0 } }, { description: 'x'.repeat(1001) }]) {
    const r = await user.client.post('/api/requests', h.sosBody(bad));
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
  const ok = await user.client.post('/api/requests', h.sosBody());
  assert.equal(ok.status, 201);
  assert.equal(ok.body.request.status, 'pending');
  assert.equal(ok.body.request.permissions.canCancel, true);
  assert.equal(ok.body.request.permissions.canClaim, false);
});

test('only one active request per user (DB-enforced, even under a race)', async () => {
  const { user } = await setup();
  const results = await Promise.all([1, 2, 3, 4].map(() => user.client.post('/api/requests', h.sosBody())));
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  assert.equal(results.filter((r) => r.status === 409).length, 3);
  const [{ c }] = await h.db.query('SELECT COUNT(*) c FROM emergency_requests WHERE user_id = ?', [user.id]);
  assert.equal(Number(c), 1);
});

test('location is NOT stored when the user declines to share it', async () => {
  const { user } = await setup();
  const r = await user.client.post('/api/requests', h.sosBody({ shareLocation: false }));
  assert.equal(r.body.request.location, null);
  const [row] = await h.db.query('SELECT latitude, longitude, location_shared FROM emergency_requests');
  assert.equal(row.latitude, null); assert.equal(row.longitude, null); assert.equal(row.location_shared, 0);
});

test('visibility: users see only their own requests; other users get 404 (no IDOR)', async () => {
  const { user, other } = await setup();
  const r = await user.client.post('/api/requests', h.sosBody());
  const id = r.body.request.id;
  assert.equal((await other.client.get(`/api/requests/${id}`)).status, 404);
  assert.equal((await other.client.post(`/api/requests/${id}/cancel`, {})).status, 404);
  assert.equal((await other.client.get(`/api/requests/${id}/messages`)).status, 404);
  assert.equal((await other.client.get('/api/requests')).body.total, 0);
  assert.equal((await user.client.get('/api/requests')).body.total, 1);
});

test('full lifecycle: responder claims -> in progress -> resolved, with timeline and notifications', async () => {
  const { user, responder } = await setup();
  const id = (await user.client.post('/api/requests', h.sosBody())).body.request.id;

  const queue = await responder.client.get('/api/requests?scope=queue');
  assert.equal(queue.body.total, 1);
  assert.equal(queue.body.items[0].requester.phone, undefined, 'unassigned queue view must hide requester phone');

  const claim = await responder.client.post(`/api/requests/${id}/claim`);
  assert.equal(claim.status, 200);
  assert.equal(claim.body.request.status, 'assigned');
  assert.equal(claim.body.request.assignedResponder.id, responder.id);
  assert.ok(claim.body.request.requester.phone, 'assigned responder can see requester phone');

  assert.equal((await responder.client.patch(`/api/requests/${id}/status`, { status: 'in_progress' })).status, 200);
  const done = await responder.client.patch(`/api/requests/${id}/status`, { status: 'resolved', note: 'Patient handed to ambulance' });
  assert.equal(done.body.request.status, 'resolved');
  assert.ok(done.body.request.resolvedAt);

  const detail = (await user.client.get(`/api/requests/${id}`)).body.request;
  assert.deepEqual(detail.timeline.map((e) => e.to).filter(Boolean), ['pending', 'assigned', 'in_progress', 'resolved']);
  const notes = (await user.client.get('/api/notifications')).body;
  assert.ok(notes.unreadCount >= 3);
  const read = await user.client.post('/api/notifications/read-all');
  assert.equal(read.body.unreadCount, 0);
  // Terminal state: no more transitions, and the user can raise a new request.
  assert.equal((await responder.client.patch(`/api/requests/${id}/status`, { status: 'in_progress' })).status, 409);
  assert.equal((await user.client.post('/api/requests', h.sosBody())).status, 201);
});

test('authorization: owner cannot set in_progress; unassigned responder cannot resolve; claim is first-come', async () => {
  const { user, responder, responder2 } = await setup();
  const id = (await user.client.post('/api/requests', h.sosBody())).body.request.id;
  assert.equal((await user.client.patch(`/api/requests/${id}/status`, { status: 'acknowledged' })).status, 403);
  assert.equal((await responder.client.patch(`/api/requests/${id}/status`, { status: 'resolved' })).status, 409, 'pending cannot jump to resolved');
  assert.equal((await responder.client.post(`/api/requests/${id}/claim`)).status, 200);
  assert.equal((await responder2.client.post(`/api/requests/${id}/claim`)).status, 409);
  assert.equal((await responder2.client.get(`/api/requests/${id}`)).status, 404, 'other responders lose visibility once assigned');
  assert.equal((await responder2.client.patch(`/api/requests/${id}/status`, { status: 'resolved' })).status, 404);
  assert.equal((await responder.client.post(`/api/requests/${id}/cancel`, {})).status, 403, 'responders cannot cancel');
});

test('owner can cancel with a reason; admin can assign/reassign; users cannot assign', async () => {
  const { user, other, responder, responder2, admin } = await setup();
  const a = (await user.client.post('/api/requests', h.sosBody())).body.request.id;
  const b = (await other.client.post('/api/requests', h.sosBody({ severity: 'critical' }))).body.request.id;

  assert.equal((await user.client.post(`/api/requests/${b}/assign`, { responderId: responder.id })).status, 403);
  assert.equal((await responder.client.post(`/api/requests/${b}/assign`, { responderId: responder.id })).status, 403);
  assert.equal((await admin.client.post(`/api/requests/${b}/assign`, { responderId: user.id })).status, 400, 'cannot assign a non-responder');
  const asg = await admin.client.post(`/api/requests/${b}/assign`, { responderId: responder.id });
  assert.equal(asg.body.request.status, 'assigned');
  const re = await admin.client.post(`/api/requests/${b}/assign`, { responderId: responder2.id });
  assert.equal(re.body.request.assignedResponder.id, responder2.id);
  assert.ok((await responder.client.get('/api/notifications')).body.items.some((n) => n.type === 'unassigned'));

  const c = await user.client.post(`/api/requests/${a}/cancel`, { reason: 'False alarm' });
  assert.equal(c.body.request.status, 'cancelled');
  assert.equal(c.body.request.cancelReason, 'False alarm');
});

test('list: filtering, search, sorting by priority, pagination; SQL injection in search is harmless', async () => {
  const { user, other, admin } = await setup();
  await user.client.post('/api/requests', h.sosBody({ severity: 'low', category: 'other', description: 'Lost my keys' }));
  await other.client.post('/api/requests', h.sosBody({ severity: 'critical', category: 'fire', description: 'Kitchen fire' }));

  const prio = (await admin.client.get('/api/requests?sort=priority')).body.items;
  assert.deepEqual(prio.map((r) => r.severity), ['critical', 'low']);
  assert.equal((await admin.client.get('/api/requests?category=fire')).body.total, 1);
  assert.equal((await admin.client.get('/api/requests?severity=low&status=active')).body.total, 1);
  assert.equal((await admin.client.get('/api/requests?q=kitchen')).body.total, 1);
  assert.equal((await admin.client.get('/api/requests?pageSize=1&page=2')).body.items.length, 1);
  const inj = await admin.client.get(`/api/requests?q=${encodeURIComponent("' OR 1=1; DROP TABLE users; --")}`);
  assert.equal(inj.status, 200); assert.equal(inj.body.total, 0);
  const pct = await admin.client.get(`/api/requests?q=${encodeURIComponent('%')}`);
  assert.equal(pct.body.total, 0, '% must be treated literally, not as a wildcard');
  assert.equal((await admin.client.get('/api/requests?severity=bogus')).status, 400);
  assert.ok(Number((await h.db.query('SELECT COUNT(*) c FROM users'))[0].c) > 0);
});

test('messaging: only participants, notifications fan out, closed requests reject', async () => {
  const { user, other, responder, admin } = await setup();
  const id = (await user.client.post('/api/requests', h.sosBody())).body.request.id;
  assert.equal((await responder.client.post(`/api/requests/${id}/messages`, { body: 'hi' })).status, 404, 'unassigned responder is not a participant');
  await responder.client.post(`/api/requests/${id}/claim`);
  assert.equal((await responder.client.post(`/api/requests/${id}/messages`, { body: 'On my way, 10 minutes.' })).status, 201);
  assert.equal((await user.client.post(`/api/requests/${id}/messages`, { body: '<img src=x onerror=alert(1)>' })).status, 201);
  assert.equal((await other.client.post(`/api/requests/${id}/messages`, { body: 'x' })).status, 404);
  assert.equal((await user.client.post(`/api/requests/${id}/messages`, { body: '   ' })).status, 400);
  assert.equal((await admin.client.get(`/api/requests/${id}/messages`)).body.items.length, 2);
  const msgs = (await user.client.get(`/api/requests/${id}/messages`)).body.items;
  assert.equal(msgs[0].mine, false); assert.equal(msgs[1].mine, true);
  assert.equal((await user.client.get(`/api/requests/${id}/messages?after=${msgs[0].id}`)).body.items.length, 1);
  assert.ok((await user.client.get('/api/notifications')).body.items.some((n) => n.type === 'message'));
  await user.client.post(`/api/requests/${id}/cancel`, {});
  assert.equal((await user.client.post(`/api/requests/${id}/messages`, { body: 'again' })).status, 409);
});

test('emergency contacts: CRUD is scoped per user; limit and duplicate checks', async () => {
  const { user, other } = await setup();
  const c = await user.client.post('/api/contacts', { name: 'Mom', phone: '+91 98765 00001', email: 'mom@example.test', relation: 'Mother' });
  assert.equal(c.status, 201);
  assert.equal((await user.client.post('/api/contacts', { name: 'Mom2', phone: '+91 98765 00001' })).status, 409, 'duplicate phone');
  const id = c.body.contact.id;
  assert.equal((await other.client.put(`/api/contacts/${id}`, { name: 'Hacked', phone: '+91 98765 00009' })).status, 404);
  assert.equal((await other.client.del(`/api/contacts/${id}`)).status, 404);
  assert.equal((await other.client.get('/api/contacts')).body.items.length, 0);
  assert.equal((await user.client.put(`/api/contacts/${id}`, { name: 'Mother', phone: '+91 98765 00001', email: '' })).body.contact.email, null);
  assert.equal((await user.client.del(`/api/contacts/${id}`)).status, 204);
  for (let i = 0; i < 10; i++) await user.client.post('/api/contacts', { name: `C${i}`, phone: `+91 98765 1000${i}` });
  assert.equal((await user.client.post('/api/contacts', { name: 'Eleven', phone: '+91 98765 20000' })).status, 409);
});

test('SOS emails contacts for real, records delivery honestly, and contact replies via one-time link', async () => {
  const { user } = await setup();
  await user.client.post('/api/contacts', { name: 'Mom', phone: '+91 98765 00001', email: 'mom@example.test' });
  await user.client.post('/api/contacts', { name: 'Dad <b>', phone: '+91 98765 00002' }); // no email
  const created = await user.client.post('/api/requests', h.sosBody({ notifyContacts: true }));
  const id = created.body.request.id;

  const mail = await h.waitFor(() => h.emailService.outbox.find((m) => m.to === 'mom@example.test'));
  assert.match(mail.subject, /may need help/);
  assert.match(mail.text, /openstreetmap\.org/);
  const token = mail.text.match(/\/respond\/([A-Za-z0-9_-]+)/)[1];

  const detail = await h.waitFor(async () => {
    const d = (await user.client.get(`/api/requests/${id}`)).body.request;
    return d.contactNotifications.every((c) => c.deliveryStatus !== 'pending') && d;
  });
  const byName = Object.fromEntries(detail.contactNotifications.map((c) => [c.name, c]));
  assert.equal(byName.Mom.deliveryStatus, 'sent');
  assert.equal(byName['Dad <b>'].deliveryStatus, 'skipped');
  const [{ token_hash }] = await h.db.query('SELECT token_hash FROM contact_notifications LIMIT 1');
  assert.notEqual(token_hash, token, 'tokens are stored hashed');

  const anon = h.client();
  const view = await anon.get(`/api/respond/${token}`);
  assert.equal(view.status, 200);
  assert.equal(view.body.requesterName, user.full_name);
  assert.equal(view.body.response, 'none');
  assert.equal((await anon.get('/api/respond/not-a-real-token')).status, 404);
  assert.equal((await anon.post(`/api/respond/${token}`, { response: 'resolved' })).status, 400, 'contacts cannot resolve the request');
  assert.equal((await anon.post(`/api/respond/${token}`, { response: 'available' })).status, 200);

  const after = (await user.client.get(`/api/requests/${id}`)).body.request;
  assert.equal(after.status, 'pending', 'a contact reply must not change request status');
  assert.equal(after.contactNotifications.find((c) => c.name === 'Mom').response, 'available');
  assert.ok((await user.client.get('/api/notifications')).body.items.some((n) => n.type === 'contact_response'));

  await user.client.post(`/api/requests/${id}/cancel`, {});
  assert.equal((await anon.post(`/api/respond/${token}`, { response: 'unavailable' })).status, 409);
  assert.equal((await anon.get(`/api/respond/${token}`)).body.closed, true);
});

test('email HTML is escaped (no injection through names or descriptions)', async () => {
  const u = await h.makeUser({ name: '<script>alert(1)</script> Eve' });
  await u.client.post('/api/contacts', { name: 'Mom', phone: '+91 98765 00001', email: 'mom@example.test' });
  await u.client.post('/api/requests', h.sosBody({ notifyContacts: true, description: '<img src=x onerror=alert(1)>' }));
  const mail = await h.waitFor(() => h.emailService.outbox.find((m) => m.to === 'mom@example.test'));
  assert.equal(mail.html.includes('<script>'), false);
  assert.equal(mail.html.includes('<img'), false);
  assert.ok(mail.html.includes('&lt;script&gt;'));
});
