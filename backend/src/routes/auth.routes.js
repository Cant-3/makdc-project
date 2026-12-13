const express = require('express');
const router = express.Router();

const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const { loginSchema, changePasswordSchema, validate } = require('../validators/auth.validator');

const forgotLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'Too many requests. Try again in a few minutes.' });

router.post('/login', validate(loginSchema), authController.login);
router.get('/me', authenticate, authController.me);
router.post('/change-password', authenticate, validate(changePasswordSchema), authController.changePassword);
router.post('/forgot-password', forgotLimiter, authController.forgotPassword);

module.exports = router;