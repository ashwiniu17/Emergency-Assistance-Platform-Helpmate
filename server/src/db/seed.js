'use strict';
// Development/demo data. Goes through the real services so seeded rows obey the same rules as live data.
// Refuses to run in production unless ALLOW_SEED=true.
const config = require('../config/env');
const logger = require('../utils/logger');
const db = require('./pool');
const authService = require('../services/authService');
const requests = require('../services/requestService');

const PASSWORD = process.env.SEED_PASSWORD || 'Helpmate@123';

async function upsertUser({ full_name, email, phone, role }) {
  const hash = await authService.hashPassword(PASSWORD);
  await db.query(
    `INSERT INTO users (full_name, email, phone, password_hash, role, is_verified) VALUES (?,?,?,?,?,1)
     ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), phone = VALUES(phone), password_hash = VALUES(password_hash), role = VALUES(role), is_verified = 1, is_active = 1`,
    [full_name, email, phone, hash, role]);
  return (await db.query('SELECT * FROM users WHERE email = ?', [email]))[0];
}

async function seed() {
  config.validate();
  if (config.isProd && process.env.ALLOW_SEED !== 'true') throw new Error('Refusing to seed in production (set ALLOW_SEED=true to override).');

  const admin = await upsertUser({ full_name: 'Asha Menon', email: 'admin@helpmate.test', phone: '+91 98450 00001', role: 'admin' });
  const r1 = await upsertUser({ full_name: 'Ravi Kulkarni', email: 'responder1@helpmate.test', phone: '+91 98450 00002', role: 'responder' });
  const r2 = await upsertUser({ full_name: 'Neha Rao', email: 'responder2@helpmate.test', phone: '+91 98450 00003', role: 'responder' });
  const u1 = await upsertUser({ full_name: 'Priya Sharma', email: 'user@helpmate.test', phone: '+91 98450 00004', role: 'user' });
  const u2 = await upsertUser({ full_name: 'Arjun Nair', email: 'user2@helpmate.test', phone: '+91 98450 00005', role: 'user' });
  const u3 = await upsertUser({ full_name: 'Meera Iyer', email: 'user3@helpmate.test', phone: '+91 98450 00006', role: 'user' });

  await db.query("UPDATE users SET blood_group = 'O+', city = 'Bengaluru', state = 'Karnataka', country = 'India' WHERE id = ?", [u1.id]);
  await db.query(
    'INSERT IGNORE INTO emergency_contacts (user_id, name, phone, email, relation) VALUES (?,?,?,?,?), (?,?,?,?,?)',
    [u1.id, 'Sunita Sharma', '+91 98450 10001', 'sunita@example.test', 'Mother', u1.id, 'Karan Sharma', '+91 98450 10002', null, 'Brother']);

  const [{ c }] = await db.query('SELECT COUNT(*) AS c FROM emergency_requests');
  if (Number(c) === 0) {
    const make = async (user, input) => (await requests.create(user, { notifyContacts: false, shareLocation: true, description: null, ...input })).request;
    const a = await make(u2, { category: 'accident', severity: 'high', description: 'Two-wheeler collision near the flyover, rider conscious but cannot stand.', location: { latitude: 12.9716, longitude: 77.5946, accuracy: 25 } });
    await requests.assign(admin, a.id, r1.id);
    await requests.transition(r1, a.id, 'in_progress');
    const b = await make(u3, { category: 'medical', severity: 'critical', description: 'Elderly relative with chest pain and difficulty breathing.', location: { latitude: 12.9352, longitude: 77.6245, accuracy: 15 } });
    await requests.transition(r2, b.id, 'acknowledged');
    await make(u1, { category: 'fire', severity: 'medium', description: 'Smoke smell from the electrical panel in the building lobby.', location: { latitude: 12.9784, longitude: 77.6408, accuracy: 40 } });
    logger.info('Seeded 3 sample requests');
  }
  logger.info(`Seed complete. Demo logins (password "${PASSWORD}"): admin@helpmate.test, responder1@helpmate.test, user@helpmate.test`);
}

if (require.main === module) {
  seed().then(() => db.close()).catch((e) => { logger.error('Seed failed', { err: e }); process.exit(1); });
}
module.exports = seed;
