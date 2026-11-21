'use strict';
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const rl = require('../middleware/rateLimit');
const s = require('../validators/schemas');
const nearby = require('../services/nearbyService');

router.get('/', rl.nearby, validate('query', s.nearby), asyncHandler(async (req, res) => {
  const { lat, lng, radius } = req.query;
  res.json({ center: { latitude: lat, longitude: lng }, radius, ...(await nearby.search(lat, lng, radius)) });
}));

module.exports = router;
