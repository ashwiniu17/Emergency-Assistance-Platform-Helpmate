'use strict';
const crypto = require('crypto');
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
const randomOtp = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const uuid = () => crypto.randomUUID();
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
module.exports = { sha256, randomToken, randomOtp, uuid, safeEqual };
