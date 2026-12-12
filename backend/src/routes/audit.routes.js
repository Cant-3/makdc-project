// ================================================================
// MAK DC INVESTMENT — AUTH ROUTES
// ================================================================
// Endpoints za authentication
// ================================================================

const express = require('express');
const router = express.Router();

const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const forgotLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'Too many requests. Try again in a few minutes.' });
const {
    loginSchema,
    changePasswordSchema,
    validate
} = require('../validators/auth.validator');

// ================================================================
// POST /api/auth/login — Mtumiaji anaingia
// ================================================================
router.post('/login', validate(loginSchema), authController.login);

// ================================================================
// GET /api/auth/me — Pata taarifa za mtumiaji aliyeingia
// ================================================================
router.get('/me', authenticate, authController.me);

// ================================================================
// POST /api/auth/change-password — Badilisha password
// ================================================================
router.post(
    '/change-password',
    authenticate,
    validate(changePasswordSchema),
    authController.changePassword
);

// POST /api/auth/forgot-password — Omba Super Admin akutumie link
router.post('/forgot-password', forgotLimiter, authController.forgotPassword);

module.exports = router;