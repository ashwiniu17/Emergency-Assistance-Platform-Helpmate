'use strict';
const config = require('./config/env');
const logger = require('./utils/logger');
const db = require('./db/pool');

config.validate();
const app = require('./app')();

const server = app.listen(config.port, () => {
  logger.info(`Helpmate API listening on port ${config.port} (${config.nodeEnv})`);
  if (!config.smtp.configured) logger.warn('SMTP is not configured: OTP codes and SOS emails are only logged to this console, not delivered.');
});

async function shutdown(signal) {
  logger.info(`${signal} received, shutting down`);
  server.close(async () => { await db.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
}
['SIGINT', 'SIGTERM'].forEach((sig) => process.on(sig, () => shutdown(sig)));
process.on('unhandledRejection', (err) => logger.error('Unhandled rejection', { err }));
