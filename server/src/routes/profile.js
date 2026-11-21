'use strict';
const router = require('express').Router();
const multer = require('multer');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const s = require('../validators/schemas');
const profile = require('../services/profileService');
const AppError = require('../utils/AppError');
const { clearAuthCookie } = require('../middleware/auth');
const { publicUser } = require('../services/userSerializer');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

router.get('/', (req, res) => res.json({ user: publicUser(req.user) }));
router.patch('/', validate('body', s.updateProfile), asyncHandler(async (req, res) => res.json({ user: await profile.update(req.user.id, req.body) })));
router.post('/avatar', upload.single('avatar'), asyncHandler(async (req, res) => {
  if (!req.file) throw AppError.badRequest('Choose an image to upload');
  res.json({ user: await profile.setAvatar(req.user.id, req.file.buffer) });
}));
router.delete('/avatar', asyncHandler(async (req, res) => res.json({ user: await profile.removeAvatar(req.user.id) })));
router.post('/password', validate('body', s.changePassword), asyncHandler(async (req, res) => {
  await profile.changePassword(req.user.id, req.body.current_password, req.body.new_password);
  res.json({ message: 'Password updated' });
}));
router.post('/delete', validate('body', s.deleteAccount), asyncHandler(async (req, res) => {
  await profile.deleteAccount(req.user.id, req.body.password);
  clearAuthCookie(res);
  res.json({ message: 'Your account and data were deleted' });
}));

module.exports = router;
