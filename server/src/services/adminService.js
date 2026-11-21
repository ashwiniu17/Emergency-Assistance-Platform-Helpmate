'use strict';
const { query } = require('../db/pool');
const AppError = require('../utils/AppError');
const { ACTIVE_STATUSES } = require('../config/constants');

async function stats() {
  const [byStatus, bySeverity, byCategory, daily, timing, [users], responders] = await Promise.all([
    query('SELECT status, COUNT(*) AS c FROM emergency_requests GROUP BY status'),
    query('SELECT severity, COUNT(*) AS c FROM emergency_requests GROUP BY severity'),
    query('SELECT category, COUNT(*) AS c FROM emergency_requests GROUP BY category ORDER BY c DESC'),
    query(`SELECT DATE(created_at) AS day, COUNT(*) AS c FROM emergency_requests WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) GROUP BY DATE(created_at)`),
    query(`SELECT AVG(TIMESTAMPDIFF(MINUTE, created_at, acknowledged_at)) AS ack_min,
                  AVG(CASE WHEN status = 'resolved' THEN TIMESTAMPDIFF(MINUTE, created_at, resolved_at) END) AS resolve_min
           FROM emergency_requests`),
    query(`SELECT COUNT(*) AS total, SUM(role = 'responder') AS responders, SUM(role = 'user') AS citizens FROM users WHERE is_active = 1 AND is_verified = 1`),
    query(`SELECT u.id, u.full_name, COUNT(r.id) AS open_count FROM users u
           LEFT JOIN emergency_requests r ON r.assigned_responder_id = u.id AND r.status IN (${ACTIVE_STATUSES.map(() => '?').join(',')})
           WHERE u.role = 'responder' AND u.is_active = 1 AND u.is_verified = 1 GROUP BY u.id, u.full_name ORDER BY open_count, u.full_name`, ACTIVE_STATUSES),
  ]);
  const toMap = (rows, k) => Object.fromEntries(rows.map((r) => [r[k], Number(r.c)]));
  const statusMap = toMap(byStatus, 'status');
  const dayMap = Object.fromEntries(daily.map((d) => [new Date(d.day).toISOString().slice(0, 10), Number(d.c)]));
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setUTCDate(d.getUTCDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    return { date: key, count: dayMap[key] || 0 };
  });
  return {
    totals: {
      all: Object.values(statusMap).reduce((a, b) => a + b, 0),
      active: ACTIVE_STATUSES.reduce((a, s) => a + (statusMap[s] || 0), 0),
      unassigned: (statusMap.pending || 0),
      resolved: statusMap.resolved || 0,
    },
    byStatus: statusMap, bySeverity: toMap(bySeverity, 'severity'), byCategory: toMap(byCategory, 'category'), last7Days: last7,
    averageMinutesToAcknowledge: timing[0].ack_min != null ? Math.round(Number(timing[0].ack_min)) : null,
    averageMinutesToResolve: timing[0].resolve_min != null ? Math.round(Number(timing[0].resolve_min)) : null,
    users: { total: Number(users.total), responders: Number(users.responders || 0), citizens: Number(users.citizens || 0) },
    responders: responders.map((r) => ({ id: r.id, name: r.full_name, openRequests: Number(r.open_count) })),
  };
}

const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

async function listUsers({ q, role, page, pageSize }) {
  const where = ['is_verified = 1']; const params = [];
  if (role) where.push('role = ?'), params.push(role);
  if (q) { where.push('(full_name LIKE ? OR email LIKE ?)'); const l = `%${escapeLike(q)}%`; params.push(l, l); }
  const clause = `WHERE ${where.join(' AND ')}`;
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM users ${clause}`, params);
  const rows = await query(`SELECT id, full_name, email, phone, role, is_active, created_at, last_login_at FROM users ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`, [...params, pageSize, (page - 1) * pageSize]);
  return {
    items: rows.map((u) => ({ id: u.id, fullName: u.full_name, email: u.email, phone: u.phone, role: u.role, isActive: !!u.is_active, createdAt: u.created_at, lastLoginAt: u.last_login_at })),
    page, pageSize, total: Number(total),
  };
}

async function updateUser(actor, id, { role, is_active }) {
  const target = (await query('SELECT * FROM users WHERE id = ?', [id]))[0];
  if (!target) throw AppError.notFound('User not found');
  const demoting = (role && role !== 'admin' && target.role === 'admin') || (is_active === false && target.role === 'admin');
  if (target.id === actor.id && (demoting || is_active === false)) throw AppError.conflict('You cannot demote or deactivate your own account', 'self_change');
  if (demoting) {
    const [{ c }] = await query("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1");
    if (Number(c) <= 1) throw AppError.conflict('There must be at least one active admin', 'last_admin');
  }
  const sets = []; const vals = [];
  if (role) sets.push('role = ?'), vals.push(role);
  if (is_active !== undefined) sets.push('is_active = ?'), vals.push(Number(is_active));
  if (sets.length) await query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
  const u = (await query('SELECT id, full_name, email, phone, role, is_active FROM users WHERE id = ?', [id]))[0];
  return { id: u.id, fullName: u.full_name, email: u.email, phone: u.phone, role: u.role, isActive: !!u.is_active };
}

const listResponders = async () => (await query("SELECT id, full_name FROM users WHERE role = 'responder' AND is_active = 1 AND is_verified = 1 ORDER BY full_name")).map((u) => ({ id: u.id, name: u.full_name }));

module.exports = { stats, listUsers, updateUser, listResponders };
