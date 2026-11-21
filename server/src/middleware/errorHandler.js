'use strict';
const multer = require('multer');
const logger = require('../utils/logger');
const config = require('../config/env');

exports.notFound = (req, res) => res.status(404).json({ error: { code: 'not_found', message: `Route ${req.method} ${req.path} not found` } });

// eslint-disable-next-line no-unused-vars
exports.errorHandler = (err, req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 2 MB or smaller' : 'Invalid upload';
    return res.status(400).json({ error: { code: 'upload_error', message } });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'bad_json', message: 'Malformed JSON body' } });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: { code: 'too_large', message: 'Request body too large' } });
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: { code: 'duplicate', message: 'That record already exists' } });

  const known = Boolean(err.expose && err.status); // AppError: message was written to be shown to users
  const status = known ? err.status : 500;
  if (status >= 500) logger.error(known ? 'Upstream/handled server error' : 'Unhandled error', { err, method: req.method, path: req.path, requestId: req.id });
  res.status(status).json({
    error: {
      code: known ? err.code : 'server_error',
      message: known ? err.message : 'Something went wrong on our side. Please try again.',
      ...(err.details ? { fields: err.details } : {}),
      ...(!known && !config.isProd ? { debug: err.message } : {}),
    },
  });
};
