// ================================================================
// MAK DC INVESTMENT — LEGAL ROUTES
// ================================================================
const express = require('express');
const router = express.Router();
const l = require('../controllers/legal.controller');
const { authenticate, requireRole } = require('../middleware/auth');
router.post('/public/feedback', l.submitPublicFeedback);
router.get('/public/track-claim', l.trackPublicClaim);
router.use(authenticate);
const EXEC = ['Lawyer', 'Manager', 'CEO', 'SuperAdmin'];
const LAWYER_ONLY = ['Lawyer', 'SuperAdmin'];
// Party History Check (wakati wa kupitia mkataba)
router.get('/party-history', requireRole(...EXEC, 'Finance'), l.getPartyHistory);
// Debt Recovery & Default Notices
router.get('/debts', requireRole(...EXEC, 'Finance'), l.listPostpaidDebts);
router.post('/debts/:orderId/notice', requireRole(...LAWYER_ONLY), l.issueDebtNotice);
// Regulatory & SPV Vault
router.get('/vault', requireRole(...EXEC), l.listVaultItems);
router.post('/vault', requireRole(...LAWYER_ONLY), l.createVaultItem);
router.delete('/vault/:id', requireRole(...LAWYER_ONLY), l.deleteVaultItem);
// Cases, Claims & Litigation
router.get('/cases', requireRole(...EXEC), l.listCases);
router.post('/cases', requireRole(...LAWYER_ONLY), l.createCase);
router.put('/cases/:id', requireRole(...LAWYER_ONLY), l.updateCase);
// Standard Legal Templates (Finance & Sales wanaweza kuona na kupakua)
router.get('/templates', requireRole(...EXEC, 'Finance', 'Sales'), l.listTemplates);
router.post('/templates', requireRole(...LAWYER_ONLY), l.createTemplate);
router.put('/templates/:id', requireRole(...LAWYER_ONLY), l.updateTemplate);
router.delete('/templates/:id', requireRole(...LAWYER_ONLY), l.deleteTemplate);
module.exports = router;
