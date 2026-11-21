'use strict';
const helmet = require('helmet');
const cors = require('cors');
const config = require('../config/env');
const AppError = require('../utils/AppError');

exports.helmetMw = helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'img-src': ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org'],
      'style-src': ["'self'", "'unsafe-inline'"],
      'script-src': ["'self'"],
      'connect-src': ["'self'"],
      'frame-ancestors': ["'none'"],
      'upgrade-insecure-requests': config.isProd ? [] : null,
    },
  },
  crossOriginResourcePolicy: { policy: 'same-site' },
});

// Only the configured front-end origins may make credentialed cross-origin calls.
exports.corsMw = cors({
  origin(origin, cb) { cb(null, !origin || config.corsOrigins.includes(origin)); },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
});

/** CSRF defence-in-depth (cookies are also SameSite=Lax): reject mutating requests from foreign origins. */
exports.originGuard = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next(); // non-browser clients (curl, server-to-server) carry no cookies to abuse
  const host = `${req.protocol}://${req.get('host')}`;
  if (origin === host || config.corsOrigins.includes(origin)) return next();
  next(AppError.forbidden('Cross-origin request blocked'));
};
