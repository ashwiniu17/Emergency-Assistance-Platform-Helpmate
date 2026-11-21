'use strict';
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const config = require('../config/env');

const make = (windowMs, limit, message, keyGenerator) => rateLimit({
  windowMs, limit: config.isTest ? 10000 : limit,
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: { code: 'rate_limited', message } },
  ...(keyGenerator ? { keyGenerator } : {}),
});
const byUserOrIp = (req) => (req.user ? `u:${req.user.id}` : `ip:${ipKeyGenerator(req.ip)}`);

// Generous: the UI polls for live updates and many users may share one IP (NAT / reverse proxy).
exports.api = make(15 * 60 * 1000, 3000, 'Too many requests. Please slow down.');
exports.auth = make(15 * 60 * 1000, 20, 'Too many attempts. Please try again in a few minutes.');
exports.otp = make(15 * 60 * 1000, 15, 'Too many verification attempts. Please try again later.');
exports.createRequest = make(10 * 60 * 1000, 6, 'Too many emergency requests in a short time.', byUserOrIp);
exports.publicToken = make(15 * 60 * 1000, 40, 'Too many requests. Please try again later.');
exports.nearby = make(60 * 1000, 20, 'Too many searches. Please wait a moment.', byUserOrIp);
exports.messages = make(60 * 1000, 40, 'You are sending messages too quickly.', byUserOrIp);
