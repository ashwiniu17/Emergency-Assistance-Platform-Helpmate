'use strict';
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const rl = require('../middleware/rateLimit');
const s = require('../validators/schemas');
const authService = require('../services/authService');
const { requireAuth, setAuthCookie, clearAuthCookie } = require('../middleware/auth');
const { publicUser } = require('../services/userSerializer');

router.post('/register', rl.auth, validate('body', s.register), asyncHandler(async (req, res) => {
  const out = await authService.register(req.body);
  res.status(201).json({ message: 'Account created. Enter the code we emailed you.', ...out });
}));

router.post('/verify-otp', rl.otp, validate('body', s.verifyOtp), asyncHandler(async (req, res) => {
  const user = await authService.verifyOtp(req.body.email, req.body.code);
  setAuthCookie(res, user);
  res.json({ user: publicUser(user) });
}));

router.post('/resend-otp', rl.auth, validate('body', s.resendOtp), asyncHandler(async (req, res) => {
  const out = await authService.resendOtp(req.body.email);
  res.json({ message: 'If that account is awaiting verification, a new code was sent.', ...out });
}));

router.post('/login', rl.auth, validate('body', s.login), asyncHandler(async (req, res) => {
  const user = await authService.login(req.body.email, req.body.password);
  setAuthCookie(res, user);
  res.json({ user: publicUser(user) });
}));

router.post('/logout', (_req, res) => { clearAuthCookie(res); res.json({ message: 'Signed out' }); });
router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

module.exports = router;
