'use strict';
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');
const n = require('../services/notificationService');

router.get('/', validate('query', s.notificationsQuery), asyncHandler(async (req, res) => res.json(await n.list(req.user.id, req.query))));
router.post('/read-all', asyncHandler(async (req, res) => { await n.markAllRead(req.user.id); res.json({ unreadCount: 0 }); }));
router.post('/:id/read', validate('params', s.idParam), asyncHandler(async (req, res) => {
  await n.markRead(req.user.id, req.params.id);
  res.json({ unreadCount: await n.unreadCount(req.user.id) });
}));

module.exports = router;
