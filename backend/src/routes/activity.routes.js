// ================================================================
// MAK DC INVESTMENT — ACTIVITY FEED ROUTES
// ================================================================
const express = require('express');
const router = express.Router();

const { getActivityFeed } = require('../controllers/activity.controller');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate);

// Ni CEO na SuperAdmin pekee wanaoweza kuona shughuli za kila mtu
router.get('/', requireRole('CEO', 'SuperAdmin'), getActivityFeed);

module.exports = router;