'use strict';
class AppError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code || 'error';
    this.details = details;
    this.expose = true;
  }
  static badRequest(m, d) { return new AppError(400, m, 'bad_request', d); }
  static unauthorized(m = 'Authentication required') { return new AppError(401, m, 'unauthorized'); }
  static forbidden(m = 'You do not have permission to do that') { return new AppError(403, m, 'forbidden'); }
  static notFound(m = 'Not found') { return new AppError(404, m, 'not_found'); }
  static conflict(m, code) { return new AppError(409, m, code || 'conflict'); }
}
module.exports = AppError;
