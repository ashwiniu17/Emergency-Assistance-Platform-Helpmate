'use strict';
// Central, validated environment configuration. No secrets live in code.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env'), quiet: true });
require('dotenv').config({ quiet: true }); // allow server/.env override

const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes'].includes(String(v).toLowerCase()));
const int = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

const config = {
  nodeEnv, isProd, isTest,
  port: int(process.env.PORT, 5000),
  appUrl: (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
  corsOrigins: (process.env.CORS_ORIGINS || process.env.APP_URL || 'http://localhost:5173')
    .split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
  trustProxy: int(process.env.TRUST_PROXY, 0),
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: int(process.env.DB_PORT, 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME,
    connectionLimit: int(process.env.DB_POOL_SIZE, 10),
    ssl: bool(process.env.DB_SSL) ? { rejectUnauthorized: true } : undefined,
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresInHours: int(process.env.JWT_EXPIRES_HOURS, 12),
    cookieName: 'hm_token',
  },
  smtp: {
    host: process.env.SMTP_HOST,
    port: int(process.env.SMTP_PORT, 587),
    secure: bool(process.env.SMTP_SECURE),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || 'Helpmate <no-reply@helpmate.local>',
  },
  uploadDir: process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads'),
  clientDist: process.env.CLIENT_DIST || path.join(__dirname, '../../../client/dist'),
  overpassUrl: process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter',
  logLevel: process.env.LOG_LEVEL || (isTest ? 'error' : 'info'),
};

config.smtp.configured = Boolean(config.smtp.host && config.smtp.user && config.smtp.pass);

config.validate = function validate() {
  const missing = [];
  if (!config.db.user) missing.push('DB_USER');
  if (!config.db.database) missing.push('DB_NAME');
  if (!config.jwt.secret) missing.push('JWT_SECRET');
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}. Copy .env.example to .env and fill them in.`);
  }
  if (config.jwt.secret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');
  if (isProd && !config.smtp.configured) {
    throw new Error('SMTP_HOST, SMTP_USER and SMTP_PASS are required in production (OTP and SOS emails depend on them).');
  }
};
module.exports = config;
