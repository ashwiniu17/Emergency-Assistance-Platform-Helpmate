'use strict';
const fs = require('fs');
const path = require('path');
const config = require('../config/env');
const { query } = require('../db/pool');
const AppError = require('../utils/AppError');
const { randomToken } = require('../utils/crypto');
const auth = require('./authService');
const { publicUser } = require('./userSerializer');

const getUser = async (id) => (await query('SELECT * FROM users WHERE id = ?', [id]))[0];

async function update(userId, input) {
  const map = { full_name: 'full_name', phone: 'phone', city: 'city', state: 'state', pincode: 'pincode', country: 'country', blood_group: 'blood_group', medical_notes: 'medical_notes', share_location_default: 'share_location_default' };
  const sets = []; const vals = [];
  for (const [k, col] of Object.entries(map)) if (input[k] !== undefined) { sets.push(`${col} = ?`); vals.push(typeof input[k] === 'boolean' ? Number(input[k]) : input[k]); }
  if (sets.length) await query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...vals, userId]);
  return publicUser(await getUser(userId));
}

async function changePassword(userId, current, next) {
  const user = await getUser(userId);
  if (!(await auth.comparePassword(current, user.password_hash))) throw new AppError(400, 'Current password is incorrect', 'wrong_password');
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [await auth.hashPassword(next), userId]);
}

const IMAGE_SIGNATURES = [
  { ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: 'webp', test: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
];

const avatarDir = () => path.join(config.uploadDir, 'avatars');
const removeFile = (name) => name && fs.promises.unlink(path.join(avatarDir(), path.basename(name))).catch(() => {});

/** Validates the real file signature (not just the client-supplied MIME type) before saving. */
async function setAvatar(userId, buffer) {
  const sig = IMAGE_SIGNATURES.find((s) => s.test(buffer));
  if (!sig) throw AppError.badRequest('Upload a JPG, PNG or WebP image');
  const name = `${randomToken(16)}.${sig.ext}`;
  await fs.promises.mkdir(avatarDir(), { recursive: true });
  await fs.promises.writeFile(path.join(avatarDir(), name), buffer);
  const user = await getUser(userId);
  await query('UPDATE users SET profile_image = ? WHERE id = ?', [name, userId]);
  await removeFile(user.profile_image);
  return publicUser(await getUser(userId));
}

async function removeAvatar(userId) {
  const user = await getUser(userId);
  await query('UPDATE users SET profile_image = NULL WHERE id = ?', [userId]);
  await removeFile(user.profile_image);
  return publicUser(await getUser(userId));
}

async function deleteAccount(userId, password) {
  const user = await getUser(userId);
  if (!(await auth.comparePassword(password, user.password_hash))) throw new AppError(400, 'Password is incorrect', 'wrong_password');
  const [{ c }] = await query("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1");
  if (user.role === 'admin' && Number(c) <= 1) throw AppError.conflict('You are the only admin. Promote someone else first.', 'last_admin');
  await query('DELETE FROM users WHERE id = ?', [userId]); // cascades to contacts, requests, notifications
  await removeFile(user.profile_image);
}

module.exports = { update, changePassword, setAvatar, removeAvatar, deleteAccount };
