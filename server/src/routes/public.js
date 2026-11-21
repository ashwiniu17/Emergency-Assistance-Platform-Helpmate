'use strict';
// Unauthenticated endpoints: health check and the emergency-contact reply link.
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const rl = require('../middleware/rateLimit');
const s = require('../validators/schemas');
const svc = require('../services/requestService');
const { query } = require('../db/pool');

router.get('/health', asyncHandler(async (_req, res) => {
  await query('SELECT 1');
  res.json({ status: 'ok', time: new Date().toISOString() });
}));

// GET only reads. The state change needs an explicit POST so email link scanners cannot trigger it.
router.get('/respond/:token', rl.publicToken, asyncHandler(async (req, res) => res.json(await svc.getContactView(req.params.token))));
router.post('/respond/:token', rl.publicToken, validate('body', s.respond), asyncHandler(async (req, res) =>
  res.json(await svc.contactRespond(req.params.token, req.body.response))));

module.exports = router;
