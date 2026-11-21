'use strict';
const AppError = require('../utils/AppError');

/** validate('body'|'query'|'params', schema) -> replaces the property with the parsed, sanitised value. */
module.exports = (source, schema) => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) fields[issue.path.join('.') || '_'] ??= issue.message;
    return next(new AppError(400, Object.values(fields)[0] || 'Invalid input', 'validation_error', fields));
  }
  // Express 5 makes req.query a getter; define an own property instead of assigning.
  Object.defineProperty(req, source, { value: result.data, writable: true, configurable: true, enumerable: true });
  next();
};
