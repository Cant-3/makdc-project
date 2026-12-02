// ================================================================
// MAK DC INVESTMENT — CONTRACT ROUTES
// ================================================================
const express = require('express');
const router = express.Router();
const c = require('../controllers/contract.controller');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate);

const VIEW = ['Lawyer', 'Sales', 'Manager', 'CEO', 'SuperAdmin'];

// ---- maalum kwanza (kabla ya /:id) ----
router.get('/overview', requireRole('Lawyer', 'Manager', 'CEO', 'SuperAdmin'), c.getOverview);
router.get('/usable',   requireRole('Sales', 'Lawyer', 'Manager', 'CEO', 'SuperAdmin'), c.listUsableContracts);

router.get('/',    requireRole(...VIEW), c.listContracts);
router.post('/',   requireRole('Sales', 'Lawyer', 'SuperAdmin'), c.createContract);
router.get('/:id', requireRole(...VIEW), c.getContract);
router.put('/:id', requireRole('Sales', 'Lawyer', 'SuperAdmin'), c.updateContract);

// ---- Lawyer ----
router.put('/:id/start-review',    requireRole('Lawyer', 'SuperAdmin'), c.startReview);
router.put('/:id/analysis',        requireRole('Lawyer', 'SuperAdmin'), c.saveAnalysis);
router.put('/:id/send-to-manager', requireRole('Lawyer', 'SuperAdmin'), c.sendToManager);
router.put('/:id/return-to-sales', requireRole('Lawyer', 'SuperAdmin'), c.returnToSales);

// ---- Sales ----
router.put('/:id/resubmit',   requireRole('Sales', 'Lawyer', 'SuperAdmin'), c.resubmit);
router.put('/:id/link-order', requireRole('Sales', 'SuperAdmin'), c.linkToOrder);

// ---- Manager / CEO ----
router.put('/:id/manager-decision', requireRole('Manager', 'SuperAdmin'), c.managerDecision);
router.put('/:id/ceo-decision',     requireRole('CEO', 'SuperAdmin'), c.ceoDecision);

module.exports = router;