'use strict';
const config = require('../config/env');
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[config.logLevel] ?? 20;

function emit(level, msg, meta) {
  if (LEVELS[level] < threshold) return;
  const entry = { time: new Date().toISOString(), level, msg, ...meta };
  if (meta?.err instanceof Error) entry.err = { message: meta.err.message, stack: config.isProd ? undefined : meta.err.stack };
  const line = config.isProd
    ? JSON.stringify(entry)
    : `${entry.time} ${level.toUpperCase().padEnd(5)} ${msg}${meta ? ' ' + JSON.stringify({ ...meta, err: entry.err }) : ''}`;
  (level === 'error' ? console.error : console.log)(line);
}
module.exports = {
  debug: (m, x) => emit('debug', m, x),
  info: (m, x) => emit('info', m, x),
  warn: (m, x) => emit('warn', m, x),
  error: (m, x) => emit('error', m, x),
};
