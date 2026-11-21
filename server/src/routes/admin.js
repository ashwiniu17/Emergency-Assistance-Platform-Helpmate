'use strict';
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');
const admin = require('../services/adminService');

router.get('/stats', asyncHandler(async (_req, res) => res.json(await admin.stats())));
router.get('/responders', asyncHandler(async (_req, res) => res.json({ items: await admin.listResponders() })));
router.get('/users', validate('query', s.adminUsers), asyncHandler(async (req, res) => res.json(await admin.listUsers(req.query))));
router.patch('/users/:id', validate('params', s.idParam), validate('body', s.adminUpdateUser), asyncHandler(async (req, res) =>
  res.json({ user: await admin.updateUser(req.user, req.params.id, req.body) })));

module.exports = router;
