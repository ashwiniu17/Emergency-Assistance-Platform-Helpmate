'use strict';
const bcrypt = require('bcrypt');
const { query } = require('../db/pool');
const AppError = require('../utils/AppError');
const { sha256, randomOtp, safeEqual } = require('../utils/crypto');
const emailService = require('./emailService');

const ROUNDS = Number(process.env.BCRYPT_ROUNDS || 12);
const OTP_TTL_MIN = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_SECONDS = 30;
// Used to keep login timing similar whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', ROUNDS);

const findByEmail = async (email) => (await query('SELECT * FROM users WHERE email = ? LIMIT 1', [email]))[0];

async function issueOtp(user) {
  const [last] = await query('SELECT created_at FROM email_otps WHERE user_id = ? ORDER BY id DESC LIMIT 1', [user.id]);
  if (last && Date.now() - new Date(last.created_at).getTime() < OTP_RESEND_SECONDS * 1000) {
    throw new AppError(429, `Please wait ${OTP_RESEND_SECONDS} seconds before requesting another code`, 'otp_too_soon');
  }
  const code = randomOtp();
  await query('UPDATE email_otps SET consumed_at = NOW() WHERE user_id = ? AND consumed_at IS NULL', [user.id]);
  await query('INSERT INTO email_otps (user_id, code_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))', [user.id, sha256(`${user.id}:${code}`), OTP_TTL_MIN]);
  const result = await emailService.sendOtp(user, code);
  return { emailDelivered: result.delivered };
}

async function register({ full_name, email, phone, password }) {
  const existing = await findByEmail(email);
  if (existing?.is_verified) throw AppError.conflict('An account with this email already exists', 'email_taken');
  const hash = await bcrypt.hash(password, ROUNDS);
  let user;
  if (existing) { // abandoned, unverified signup: let the person try again
    await query('UPDATE users SET full_name = ?, phone = ?, password_hash = ? WHERE id = ?', [full_name, phone, hash, existing.id]);
    user = { ...existing, full_name, phone };
  } else {
    const res = await query('INSERT INTO users (full_name, email, phone, password_hash) VALUES (?, ?, ?, ?)', [full_name, email, phone, hash]);
    user = { id: res.insertId, full_name, email, phone };
  }
  const { emailDelivered } = await issueOtp(user);
  return { email, emailDelivered };
}

async function resendOtp(email) {
  const user = await findByEmail(email);
  // Same response whether or not the account exists, to avoid account enumeration.
  if (!user || user.is_verified) return { emailDelivered: true };
  return issueOtp(user);
}

async function verifyOtp(email, code) {
  const user = await findByEmail(email);
  const invalid = new AppError(400, 'That code is invalid or has expired', 'otp_invalid');
  if (!user || user.is_verified) throw invalid;
  const [otp] = await query('SELECT * FROM email_otps WHERE user_id = ? AND consumed_at IS NULL ORDER BY id DESC LIMIT 1', [user.id]);
  if (!otp || new Date(otp.expires_at) < new Date() || otp.attempts >= OTP_MAX_ATTEMPTS) throw invalid;
  if (!safeEqual(otp.code_hash, sha256(`${user.id}:${code}`))) {
    await query('UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?', [otp.id]);
    throw invalid;
  }
  await query('UPDATE email_otps SET consumed_at = NOW() WHERE id = ?', [otp.id]);
  await query('UPDATE users SET is_verified = 1, last_login_at = NOW() WHERE id = ?', [user.id]);
  return { ...user, is_verified: 1 };
}

async function login(email, password) {
  const user = await findByEmail(email);
  const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok) throw new AppError(401, 'Incorrect email or password', 'invalid_credentials');
  if (!user.is_verified) throw new AppError(403, 'Please verify your email to continue', 'email_not_verified');
  if (!user.is_active) throw new AppError(403, 'This account has been deactivated. Contact support.', 'account_disabled');
  await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
  return user;
}

module.exports = { register, resendOtp, verifyOtp, login, hashPassword: (p) => bcrypt.hash(p, ROUNDS), comparePassword: bcrypt.compare };
