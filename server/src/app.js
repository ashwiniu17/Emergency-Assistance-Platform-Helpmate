'use strict';
const fs = require('fs');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const config = require('./config/env');
const logger = require('./utils/logger');
const { uuid } = require('./utils/crypto');
const { helmetMw, corsMw, originGuard } = require('./middleware/security');
const { requireAuth, requireRole } = require('./middleware/auth');
const rl = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  app.use(helmetMw);
  app.use(corsMw);
  app.use((req, res, next) => {
    req.id = uuid();
    const start = Date.now();
    res.on('finish', () => {
      if (req.path === '/api/health') return;
      const meta = { requestId: req.id, method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - start };
      if (res.statusCode >= 500) logger.error('request', meta); else if (res.statusCode >= 400) logger.warn('request', meta); else logger.debug('request', meta);
    });
    next();
  });
  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());
  app.use('/api', rl.api, originGuard);

  app.use('/api', require('./routes/public'));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/profile', requireAuth, require('./routes/profile'));
  app.use('/api/contacts', requireAuth, require('./routes/contacts'));
  app.use('/api/requests', requireAuth, require('./routes/requests'));
  app.use('/api/notifications', requireAuth, require('./routes/notifications'));
  app.use('/api/nearby', requireAuth, require('./routes/nearby'));
  app.use('/api/admin', requireAuth, requireRole('admin'), require('./routes/admin'));
  app.use('/api', notFound);

  // Profile pictures. Random filenames, no directory listing, never executed.
  app.use('/uploads', express.static(config.uploadDir, { index: false, dotfiles: 'deny', maxAge: '1h' }));

  // In production the API also serves the built React app (same origin => simple, safe cookies).
  if (fs.existsSync(path.join(config.clientDist, 'index.html'))) {
    app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
module.exports = createApp;
