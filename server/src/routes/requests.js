'use strict';
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const rl = require('../middleware/rateLimit');
const { requireRole } = require('../middleware/auth');
const s = require('../validators/schemas');
const svc = require('../services/requestService');

const idp = validate('params', s.publicIdParam);

router.get('/', validate('query', s.listRequests), asyncHandler(async (req, res) => res.json(await svc.list(req.user, req.query))));

router.post('/', rl.createRequest, validate('body', s.createRequest), asyncHandler(async (req, res) => {
  const { request } = await svc.create(req.user, req.body);
  res.status(201).json({ request });
}));

router.get('/active', asyncHandler(async (req, res) => res.json({ request: await svc.getActiveForUser(req.user) })));
router.get('/:id', idp, asyncHandler(async (req, res) => res.json({ request: await svc.getDetail(req.user, req.params.id) })));

router.post('/:id/cancel', idp, validate('body', s.cancelRequest), asyncHandler(async (req, res) =>
  res.json({ request: await svc.transition(req.user, req.params.id, 'cancelled', { note: req.body.reason }) })));

router.patch('/:id/status', idp, validate('body', s.updateStatus), asyncHandler(async (req, res) =>
  res.json({ request: await svc.transition(req.user, req.params.id, req.body.status, { note: req.body.note }) })));

router.post('/:id/claim', idp, requireRole('responder'), asyncHandler(async (req, res) =>
  res.json({ request: await svc.transition(req.user, req.params.id, 'assigned') })));

router.post('/:id/assign', idp, requireRole('admin'), validate('body', s.assign), asyncHandler(async (req, res) =>
  res.json({ request: await svc.assign(req.user, req.params.id, req.body.responderId) })));

router.get('/:id/messages', idp, asyncHandler(async (req, res) =>
  res.json({ items: await svc.listMessages(req.user, req.params.id, Number(req.query.after) || 0) })));
router.post('/:id/messages', idp, rl.messages, validate('body', s.message), asyncHandler(async (req, res) =>
  res.status(201).json({ message: await svc.sendMessage(req.user, req.params.id, req.body.body) })));

module.exports = router;
