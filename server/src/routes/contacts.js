'use strict';
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');
const contacts = require('../services/contactService');

router.get('/', asyncHandler(async (req, res) => res.json({ items: await contacts.list(req.user.id) })));
router.post('/', validate('body', s.contact), asyncHandler(async (req, res) => res.status(201).json({ contact: await contacts.create(req.user.id, req.body) })));
router.put('/:id', validate('params', s.idParam), validate('body', s.contact), asyncHandler(async (req, res) => res.json({ contact: await contacts.update(req.user.id, req.params.id, req.body) })));
router.delete('/:id', validate('params', s.idParam), asyncHandler(async (req, res) => { await contacts.remove(req.user.id, req.params.id); res.status(204).end(); }));

module.exports = router;
