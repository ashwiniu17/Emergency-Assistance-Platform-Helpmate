'use strict';
const { query } = require('../db/pool');

const shape = (r) => ({ id: r.id, type: r.type, title: r.title, body: r.body, requestId: r.request_public_id || null, read: !!r.read_at, createdAt: r.created_at });

/** Notify specific users. `conn` lets callers include this in their transaction. */
async function notifyUsers(userIds, { requestId = null, type, title, body = null }, conn) {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return;
  await query('INSERT INTO notifications (user_id, request_id, type, title, body) VALUES ?', [ids.map((u) => [u, requestId, type, title, body])], conn);
}

/** Notify every active responder and admin, optionally excluding one user. */
async function notifyStaff(payload, conn, excludeUserId) {
  const rows = await query("SELECT id FROM users WHERE role IN ('responder','admin') AND is_active = 1 AND is_verified = 1", [], conn);
  await notifyUsers(rows.map((r) => r.id).filter((id) => id !== excludeUserId), payload, conn);
}

async function list(userId, { unread, limit }) {
  const rows = await query(
    `SELECT n.*, r.public_id AS request_public_id FROM notifications n
     LEFT JOIN emergency_requests r ON r.id = n.request_id
     WHERE n.user_id = ? ${unread === 'true' ? 'AND n.read_at IS NULL' : ''} ORDER BY n.id DESC LIMIT ?`, [userId, limit]);
  const [{ c }] = await query('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL', [userId]);
  return { items: rows.map(shape), unreadCount: Number(c) };
}
const markRead = (userId, id) => query('UPDATE notifications SET read_at = NOW() WHERE id = ? AND user_id = ? AND read_at IS NULL', [id, userId]);
const markAllRead = (userId) => query('UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL', [userId]);
const unreadCount = async (userId) => Number((await query('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL', [userId]))[0].c);

module.exports = { notifyUsers, notifyStaff, list, markRead, markAllRead, unreadCount };
