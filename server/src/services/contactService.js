'use strict';
const { query } = require('../db/pool');
const AppError = require('../utils/AppError');

const MAX_CONTACTS = 10;
const shape = (c) => ({ id: c.id, name: c.name, phone: c.phone, email: c.email, relation: c.relation, createdAt: c.created_at });

const list = async (userId) => (await query('SELECT * FROM emergency_contacts WHERE user_id = ? ORDER BY name', [userId])).map(shape);

async function create(userId, { name, phone, email, relation }) {
  const [{ c }] = await query('SELECT COUNT(*) AS c FROM emergency_contacts WHERE user_id = ?', [userId]);
  if (Number(c) >= MAX_CONTACTS) throw AppError.conflict(`You can save up to ${MAX_CONTACTS} emergency contacts`, 'contact_limit');
  const res = await query('INSERT INTO emergency_contacts (user_id, name, phone, email, relation) VALUES (?, ?, ?, ?, ?)', [userId, name, phone, email, relation]);
  return shape((await query('SELECT * FROM emergency_contacts WHERE id = ?', [res.insertId]))[0]);
}

async function update(userId, id, { name, phone, email, relation }) {
  const res = await query('UPDATE emergency_contacts SET name = ?, phone = ?, email = ?, relation = ? WHERE id = ? AND user_id = ?', [name, phone, email, relation, id, userId]);
  if (!res.affectedRows) throw AppError.notFound('Contact not found');
  return shape((await query('SELECT * FROM emergency_contacts WHERE id = ?', [id]))[0]);
}

async function remove(userId, id) {
  const res = await query('DELETE FROM emergency_contacts WHERE id = ? AND user_id = ?', [id, userId]);
  if (!res.affectedRows) throw AppError.notFound('Contact not found');
}

module.exports = { list, create, update, remove };
