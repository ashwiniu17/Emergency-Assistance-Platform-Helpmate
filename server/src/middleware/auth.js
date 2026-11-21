'use strict';
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const AppError = require('../utils/AppError');
const { query } = require('../db/pool');

const cookieOptions = () => ({
  httpOnly: true,
  secure: config.isProd,
  sameSite: 'lax',
  path: '/',
  maxAge: config.jwt.expiresInHours * 3600 * 1000,
});

const signToken = (user) => jwt.sign({ sub: String(user.id) }, config.jwt.secret, { expiresIn: `${config.jwt.expiresInHours}h`, algorithm: 'HS256' });
const setAuthCookie = (res, user) => res.cookie(config.jwt.cookieName, signToken(user), cookieOptions());
const clearAuthCookie = (res) => res.clearCookie(config.jwt.cookieName, { ...cookieOptions(), maxAge: undefined });

/** Loads the current user from the cookie on every request, so role/active changes apply immediately. */
async function requireAuth(req, _res, next) {
  try {
    const token = req.cookies?.[config.jwt.cookieName];
    if (!token) throw AppError.unauthorized();
    let payload;
    try { payload = jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] }); } catch { throw AppError.unauthorized('Session expired. Please sign in again.'); }
    const rows = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [payload.sub]);
    const user = rows[0];
    if (!user || !user.is_active || !user.is_verified) throw AppError.unauthorized('Account unavailable');
    req.user = user;
    next();
  } catch (err) { next(err); }
}

const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(AppError.forbidden());

module.exports = { requireAuth, requireRole, setAuthCookie, clearAuthCookie, signToken };
