'use strict';
const config = require('../config/env');
const logger = require('../utils/logger');
const AppError = require('../utils/AppError');
const { query, withTransaction } = require('../db/pool');
const { uuid, randomToken, sha256 } = require('../utils/crypto');
const { PRIORITY, ACTIVE_STATUSES, TRANSITIONS } = require('../config/constants');
const notifications = require('./notificationService');
const emailService = require('./emailService');

const label = (r) => `${r.category.replace(/_/g, ' ')} (${r.severity})`;
const mapUrl = (lat, lng) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
const isActive = (r) => ACTIVE_STATUSES.includes(r.status);

const BASE_SELECT = `SELECT r.*, u.full_name AS owner_name, u.phone AS owner_phone, u.blood_group AS owner_blood_group,
  u.medical_notes AS owner_medical_notes, resp.full_name AS responder_name
  FROM emergency_requests r JOIN users u ON u.id = r.user_id LEFT JOIN users resp ON resp.id = r.assigned_responder_id`;

/** What the viewer may do right now. Single source of truth, used by both the API checks and the UI. */
function permissionsFor(viewer, r) {
  const isOwner = viewer.id === r.user_id;
  const isAdmin = viewer.role === 'admin';
  const isResponder = viewer.role === 'responder';
  const isAssigned = isResponder && r.assigned_responder_id === viewer.id;
  const open = isActive(r);
  const unassigned = !r.assigned_responder_id;
  return {
    isOwner, isAssignedResponder: isAssigned,
    canCancel: open && (isOwner || isAdmin),
    canResolve: open && (isOwner || isAdmin || isAssigned),
    canAcknowledge: r.status === 'pending' && (isAdmin || (isResponder && unassigned)),
    canClaim: isResponder && unassigned && ['pending', 'acknowledged'].includes(r.status),
    canStart: ['assigned', 'acknowledged'].includes(r.status) && (isAdmin || isAssigned) && !!r.assigned_responder_id,
    canAssign: isAdmin && ['pending', 'acknowledged', 'assigned', 'in_progress'].includes(r.status),
    canMessage: open && (isOwner || isAdmin || isAssigned),
  };
}

function canView(viewer, r) {
  if (viewer.role === 'admin' || viewer.id === r.user_id) return true;
  if (viewer.role === 'responder') return r.assigned_responder_id === viewer.id || (!r.assigned_responder_id && ['pending', 'acknowledged'].includes(r.status));
  return false;
}

function shape(r, viewer) {
  const perms = permissionsFor(viewer, r);
  const sensitiveOk = perms.isOwner || viewer.role === 'admin' || perms.isAssignedResponder;
  return {
    id: r.public_id, category: r.category, severity: r.severity, status: r.status, description: r.description,
    location: r.latitude != null ? { latitude: r.latitude, longitude: r.longitude, accuracy: r.location_accuracy_m, mapUrl: mapUrl(r.latitude, r.longitude) } : null,
    locationShared: !!r.location_shared,
    requester: { name: r.owner_name, ...(sensitiveOk ? { phone: r.owner_phone, bloodGroup: r.owner_blood_group, medicalNotes: r.owner_medical_notes } : {}) },
    assignedResponder: r.assigned_responder_id ? { id: r.assigned_responder_id, name: r.responder_name } : null,
    cancelReason: r.cancel_reason,
    createdAt: r.created_at, acknowledgedAt: r.acknowledged_at, assignedAt: r.assigned_at, resolvedAt: r.resolved_at, updatedAt: r.updated_at,
    permissions: perms,
  };
}

const addEvent = (conn, requestId, actor, eventType, { from = null, to = null, note = null } = {}) =>
  query('INSERT INTO request_events (request_id, actor_user_id, actor_type, event_type, from_status, to_status, note) VALUES (?,?,?,?,?,?,?)',
    [requestId, actor?.id ?? null, actor?.role ?? 'system', eventType, from, to, note], conn);

const lockByPublicId = async (conn, publicId) => {
  const r = (await query('SELECT * FROM emergency_requests WHERE public_id = ? FOR UPDATE', [publicId], conn))[0];
  return r;
};

// ---------------------------------------------------------------- create
async function create(user, input) {
  const shared = input.shareLocation && input.location;
  const publicId = uuid();
  const contactJobs = [];

  const request = await withTransaction(async (conn) => {
    let res;
    try {
      res = await query(
        `INSERT INTO emergency_requests (public_id, user_id, category, severity, priority_score, description, latitude, longitude, location_accuracy_m, location_shared)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [publicId, user.id, input.category, input.severity, PRIORITY[input.severity], input.description,
          shared ? input.location.latitude : null, shared ? input.location.longitude : null,
          shared && input.location.accuracy != null ? Math.round(input.location.accuracy) : null, shared ? 1 : 0], conn);
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY' && /one_active/.test(err.message)) throw AppError.conflict('You already have an active emergency request', 'active_request_exists');
      throw err;
    }
    const requestId = res.insertId;
    await addEvent(conn, requestId, { id: user.id, role: 'user' }, 'created', { to: 'pending' });

    if (input.notifyContacts) {
      const contacts = await query('SELECT * FROM emergency_contacts WHERE user_id = ?', [user.id], conn);
      for (const c of contacts) {
        const token = randomToken(24);
        const hasEmail = !!c.email;
        const r = await query(
          'INSERT INTO contact_notifications (request_id, contact_id, contact_name, contact_email, token_hash, delivery_status, delivery_error) VALUES (?,?,?,?,?,?,?)',
          [requestId, c.id, c.name, c.email, sha256(token), hasEmail ? 'pending' : 'skipped', hasEmail ? null : 'No email address saved for this contact'], conn);
        if (hasEmail) contactJobs.push({ notificationId: r.insertId, contact: c, token });
      }
    }
    await notifications.notifyStaff({ requestId, type: 'new_request', title: `New ${input.severity} ${input.category.replace(/_/g, ' ')} request`, body: `${user.full_name} needs assistance.` }, conn, user.id);
    await notifications.notifyUsers([user.id], { requestId, type: 'request_created', title: 'Request received', body: 'Your request is in the queue. A responder will pick it up as soon as possible.' }, conn);
    return (await query(`${BASE_SELECT} WHERE r.id = ?`, [requestId], conn))[0];
  });

  // Email contacts after commit so a slow/failed mail server never blocks or rolls back the SOS.
  const emailJob = sendContactEmails(request, user, contactJobs).catch((err) => logger.error('Contact email job failed', { err }));
  return { request: shape(request, user), emailJob };
}

async function sendContactEmails(request, user, jobs) {
  await Promise.all(jobs.map(async ({ notificationId, contact, token }) => {
    const result = await emailService.sendContactAlert({
      contact, user, request,
      respondUrl: `${config.appUrl}/respond/${token}`,
      mapUrl: request.location_shared && request.latitude != null ? mapUrl(request.latitude, request.longitude) : null,
    });
    await query('UPDATE contact_notifications SET delivery_status = ?, delivery_error = ?, sent_at = ? WHERE id = ?',
      [result.delivered ? 'sent' : 'failed', result.delivered ? null : result.error, result.delivered ? new Date() : null, notificationId]);
  }));
}

// ---------------------------------------------------------------- read
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

async function list(viewer, f) {
  const where = []; const params = [];
  if (viewer.role === 'user') { where.push('r.user_id = ?'); params.push(viewer.id); }
  else if (viewer.role === 'responder') {
    const mine = 'r.assigned_responder_id = ?';
    const queue = "(r.assigned_responder_id IS NULL AND r.status IN ('pending','acknowledged'))";
    if (f.scope === 'mine') { where.push(mine); params.push(viewer.id); }
    else if (f.scope === 'queue') where.push(queue);
    else { where.push(`(${mine} OR ${queue})`); params.push(viewer.id); }
  }
  if (f.status === 'active') where.push(`r.status IN (${ACTIVE_STATUSES.map(() => '?').join(',')})`), params.push(...ACTIVE_STATUSES);
  else if (f.status === 'closed') where.push("r.status IN ('resolved','cancelled')");
  else if (f.status) where.push('r.status = ?'), params.push(f.status);
  if (f.severity) where.push('r.severity = ?'), params.push(f.severity);
  if (f.category) where.push('r.category = ?'), params.push(f.category);
  if (f.q) {
    const like = `%${escapeLike(f.q)}%`;
    where.push('(r.description LIKE ? OR u.full_name LIKE ? OR r.public_id LIKE ?)');
    params.push(like, like, `${escapeLike(f.q)}%`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const order = { newest: 'r.created_at DESC, r.id DESC', oldest: 'r.created_at ASC, r.id ASC', priority: 'r.priority_score DESC, r.created_at ASC' }[f.sort];
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM emergency_requests r JOIN users u ON u.id = r.user_id ${clause}`, params);
  const rows = await query(`${BASE_SELECT} ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`, [...params, f.pageSize, (f.page - 1) * f.pageSize]);
  return { items: rows.map((r) => shape(r, viewer)), page: f.page, pageSize: f.pageSize, total: Number(total) };
}

async function getRow(publicId) {
  return (await query(`${BASE_SELECT} WHERE r.public_id = ?`, [publicId]))[0];
}

async function getDetail(viewer, publicId) {
  const row = await getRow(publicId);
  if (!row || !canView(viewer, row)) throw AppError.notFound('Request not found'); // 404, not 403: do not reveal existence
  const events = await query(
    `SELECT e.*, u.full_name AS actor_name FROM request_events e LEFT JOIN users u ON u.id = e.actor_user_id WHERE e.request_id = ? ORDER BY e.id`, [row.id]);
  const detail = shape(row, viewer);
  detail.timeline = events.map((e) => ({ id: e.id, type: e.event_type, actorType: e.actor_type, actorName: e.actor_name, from: e.from_status, to: e.to_status, note: e.note, createdAt: e.created_at }));
  if (detail.permissions.isOwner || viewer.role === 'admin') {
    const cns = await query('SELECT * FROM contact_notifications WHERE request_id = ? ORDER BY id', [row.id]);
    detail.contactNotifications = cns.map((c) => ({ id: c.id, name: c.contact_name, deliveryStatus: c.delivery_status, deliveryError: c.delivery_error, sentAt: c.sent_at, response: c.response, respondedAt: c.responded_at }));
  }
  return detail;
}

async function getActiveForUser(user) {
  const row = (await query(`${BASE_SELECT} WHERE r.user_id = ? AND r.status IN (${ACTIVE_STATUSES.map(() => '?').join(',')}) LIMIT 1`, [user.id, ...ACTIVE_STATUSES]))[0];
  return row ? shape(row, user) : null;
}

// ---------------------------------------------------------------- transitions
function authorizeTransition(actor, r, to) {
  const p = permissionsFor(actor, r);
  const allowed = {
    cancelled: p.canCancel,
    resolved: p.canResolve,
    acknowledged: p.canAcknowledge,
    assigned: p.canClaim || (actor.role === 'admin' && !!r.assigned_responder_id),
    in_progress: p.canStart,
  }[to];
  if (!allowed) throw AppError.forbidden('You cannot make that change to this request');
}

const STATUS_TEXT = {
  acknowledged: ['Request acknowledged', 'A responder has seen your request.'],
  assigned: ['Responder assigned', 'A responder has been assigned to your request.'],
  in_progress: ['Help is in progress', 'Your responder has started working on your request.'],
  resolved: ['Request resolved', 'Your request has been marked as resolved.'],
  cancelled: ['Request cancelled', 'Your request has been cancelled.'],
};

async function transition(actor, publicId, to, { note = null } = {}) {
  return withTransaction(async (conn) => {
    const r = await lockByPublicId(conn, publicId);
    if (r && to === 'assigned' && actor.role === 'responder' && r.assigned_responder_id && r.assigned_responder_id !== actor.id) {
      // Lost a claim race: say so clearly instead of a confusing "not found".
      throw AppError.conflict('Another responder has already taken this request', 'already_claimed');
    }
    if (!r || !canView(actor, r)) throw AppError.notFound('Request not found');
    if (!TRANSITIONS[r.status].includes(to)) throw AppError.conflict(`A ${r.status.replace('_', ' ')} request cannot move to ${to.replace('_', ' ')}`, 'invalid_transition');
    authorizeTransition(actor, r, to);

    const sets = ['status = ?']; const vals = [to];
    if (to === 'acknowledged') sets.push('acknowledged_at = COALESCE(acknowledged_at, NOW())');
    if (to === 'assigned') {
      sets.push('assigned_at = NOW()', 'acknowledged_at = COALESCE(acknowledged_at, NOW())');
      if (actor.role === 'responder') { sets.push('assigned_responder_id = ?'); vals.push(actor.id); }
    }
    if (to === 'resolved' || to === 'cancelled') sets.push('resolved_at = NOW()');
    if (to === 'cancelled') { sets.push('cancel_reason = ?'); vals.push(note); }
    await query(`UPDATE emergency_requests SET ${sets.join(', ')} WHERE id = ?`, [...vals, r.id], conn);
    await addEvent(conn, r.id, actor, 'status_changed', { from: r.status, to, note });

    const [title, body] = STATUS_TEXT[to];
    const recipients = [r.user_id, r.assigned_responder_id].filter((id) => id && id !== actor.id);
    await notifications.notifyUsers(recipients, { requestId: r.id, type: 'status_changed', title, body: `${label(r)}: ${body}` }, conn);
    return shape((await query(`${BASE_SELECT} WHERE r.id = ?`, [r.id], conn))[0], actor);
  });
}

async function assign(actor, publicId, responderId) {
  return withTransaction(async (conn) => {
    const r = await lockByPublicId(conn, publicId);
    if (!r) throw AppError.notFound('Request not found');
    if (!permissionsFor(actor, r).canAssign) throw AppError.conflict('This request can no longer be assigned', 'invalid_transition');
    const target = (await query("SELECT id, full_name FROM users WHERE id = ? AND role = 'responder' AND is_active = 1 AND is_verified = 1", [responderId], conn))[0];
    if (!target) throw AppError.badRequest('Choose an active responder');
    if (r.assigned_responder_id === target.id) throw AppError.conflict('That responder is already assigned', 'already_assigned');

    const toStatus = ['pending', 'acknowledged'].includes(r.status) ? 'assigned' : r.status;
    await query('UPDATE emergency_requests SET assigned_responder_id = ?, status = ?, assigned_at = NOW(), acknowledged_at = COALESCE(acknowledged_at, NOW()) WHERE id = ?', [target.id, toStatus, r.id], conn);
    await addEvent(conn, r.id, actor, r.assigned_responder_id ? 'reassigned' : 'assigned', { from: r.status, to: toStatus, note: `Assigned to ${target.full_name}` });
    await notifications.notifyUsers([target.id], { requestId: r.id, type: 'assigned', title: 'New assignment', body: `You were assigned a ${label(r)} request.` }, conn);
    await notifications.notifyUsers([r.user_id], { requestId: r.id, type: 'status_changed', title: 'Responder assigned', body: `${target.full_name} is assigned to your request.` }, conn);
    if (r.assigned_responder_id) await notifications.notifyUsers([r.assigned_responder_id], { requestId: r.id, type: 'unassigned', title: 'Request reassigned', body: 'A request was reassigned to another responder.' }, conn);
    return shape((await query(`${BASE_SELECT} WHERE r.id = ?`, [r.id], conn))[0], actor);
  });
}

// ---------------------------------------------------------------- messages
async function participantsOf(r) { return [r.user_id, r.assigned_responder_id]; }

async function listMessages(viewer, publicId, afterId = 0) {
  const r = await getRow(publicId);
  if (!r) throw AppError.notFound('Request not found');
  const p = permissionsFor(viewer, r);
  if (!(p.isOwner || viewer.role === 'admin' || p.isAssignedResponder)) throw AppError.notFound('Request not found');
  const rows = await query(
    `SELECT m.id, m.body, m.created_at, m.sender_id, u.full_name, u.role FROM request_messages m JOIN users u ON u.id = m.sender_id
     WHERE m.request_id = ? AND m.id > ? ORDER BY m.id LIMIT 200`, [r.id, afterId]);
  return rows.map((m) => ({ id: m.id, body: m.body, createdAt: m.created_at, senderId: m.sender_id, senderName: m.full_name, senderRole: m.role, mine: m.sender_id === viewer.id }));
}

async function sendMessage(viewer, publicId, body) {
  return withTransaction(async (conn) => {
    const r = await lockByPublicId(conn, publicId);
    if (!r) throw AppError.notFound('Request not found');
    const p = permissionsFor(viewer, r);
    if (!(p.isOwner || viewer.role === 'admin' || p.isAssignedResponder)) throw AppError.notFound('Request not found');
    if (!p.canMessage) throw AppError.conflict('This request is closed, so messaging is disabled', 'request_closed');
    const res = await query('INSERT INTO request_messages (request_id, sender_id, body) VALUES (?,?,?)', [r.id, viewer.id, body], conn);
    const others = (await participantsOf(r)).filter((id) => id && id !== viewer.id);
    await notifications.notifyUsers(others, { requestId: r.id, type: 'message', title: `New message from ${viewer.full_name}`, body: body.slice(0, 120) }, conn);
    return { id: res.insertId, body, createdAt: new Date(), senderId: viewer.id, senderName: viewer.full_name, senderRole: viewer.role, mine: true };
  });
}

// ---------------------------------------------------------------- contacts replying via emailed link
async function lookupContactToken(token) {
  const row = (await query(
    `SELECT cn.*, r.status, r.category, r.severity, r.location_shared, r.latitude, r.longitude, r.user_id, u.full_name AS owner_name
     FROM contact_notifications cn JOIN emergency_requests r ON r.id = cn.request_id JOIN users u ON u.id = r.user_id
     WHERE cn.token_hash = ? LIMIT 1`, [sha256(token)]))[0];
  if (!row) throw AppError.notFound('This link is invalid or has expired');
  return row;
}

async function getContactView(token) {
  const r = await lookupContactToken(token);
  return {
    contactName: r.contact_name, requesterName: r.owner_name, category: r.category, severity: r.severity,
    closed: !ACTIVE_STATUSES.includes(r.status), response: r.response,
    mapUrl: r.location_shared && r.latitude != null ? mapUrl(r.latitude, r.longitude) : null,
  };
}

async function contactRespond(token, response) {
  const r = await lookupContactToken(token);
  if (!ACTIVE_STATUSES.includes(r.status)) throw AppError.conflict('This emergency request is already closed', 'request_closed');
  await withTransaction(async (conn) => {
    await query('UPDATE contact_notifications SET response = ?, responded_at = NOW() WHERE id = ?', [response, r.id], conn);
    await addEvent(conn, r.request_id, { id: null, role: 'contact' }, 'contact_responded', { note: `${r.contact_name} replied: ${response === 'available' ? 'can help' : 'cannot help right now'}` });
    await notifications.notifyUsers([r.user_id], { requestId: r.request_id, type: 'contact_response', title: `${r.contact_name} replied`, body: response === 'available' ? 'They can help and will try to reach you.' : 'They are unable to help right now.' }, conn);
  });
  return { response };
}

module.exports = { create, list, getDetail, getActiveForUser, transition, assign, listMessages, sendMessage, getContactView, contactRespond, permissionsFor };
