// ================================================================
// MAK DC INVESTMENT — CONTRACT ROUTES
// Finance -> Lawyer -> Manager -> CEO -> Finance -> (Sales anajulishwa)
// ================================================================
const express = require('express');
const router = express.Router();
const c = require('../controllers/contract.controller');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate);

const VIEW = ['Lawyer', 'Finance', 'Manager', 'CEO', 'SuperAdmin'];

// ---- maalum kwanza (kabla ya /:id) ----
router.get('/overview', requireRole('Lawyer', 'Manager', 'CEO', 'SuperAdmin'), c.getOverview);
router.get('/usable', requireRole('Finance', 'Lawyer', 'Manager', 'CEO', 'SuperAdmin'), c.listUsableContracts);
router.get('/by-order/:orderRef', requireRole('Finance', 'Sales', 'Lawyer', 'Manager', 'CEO', 'SuperAdmin'), c.getByOrder);

router.get('/', requireRole(...VIEW), c.listContracts);
router.post('/', requireRole('Finance', 'SuperAdmin'), c.createContract);
router.get('/:id', requireRole(...VIEW), c.getContract);
router.put('/:id', requireRole('Finance', 'SuperAdmin'), c.updateContract);               // EDIT

// ---- Finance ----
router.put('/:id/resubmit', requireRole('Finance', 'SuperAdmin'), c.resubmit);            // RESUBMIT
router.put('/:id/cancel', requireRole('Finance', 'SuperAdmin'), c.cancelContract);
router.put('/:id/attach-order', requireRole('Finance', 'SuperAdmin'), c.attachToOrder);
router.put('/:id/release-order', requireRole('Finance', 'SuperAdmin'), c.releaseOrder);

// ---- Lawyer ----
router.put('/:id/start-review', requireRole('Lawyer', 'SuperAdmin'), c.startReview);
router.put('/:id/analysis', requireRole('Lawyer', 'SuperAdmin'), c.saveAnalysis);
router.put('/:id/send-to-manager', requireRole('Lawyer', 'SuperAdmin'), c.sendToManager);

// ---- Reviewers (Lawyer | Manager | CEO — hatua ya mkataba ndiyo inaamua) ----
router.put('/:id/request-changes', requireRole('Lawyer', 'Manager', 'CEO', 'SuperAdmin'), c.requestChanges);
router.put('/:id/reject', requireRole('Lawyer', 'Manager', 'CEO', 'SuperAdmin'), c.rejectContract);

// ---- Manager / CEO ----
router.put('/:id/manager-decision', requireRole('Manager', 'SuperAdmin'), c.managerDecision);
router.put('/:id/ceo-decision', requireRole('CEO', 'SuperAdmin'), c.ceoDecision);

module.exports = router;