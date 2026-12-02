const express = require('express');
const router = express.Router();
const contractController = require('../controllers/contract.controller');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate);
router.get('/', requireRole('Lawyer', 'Sales', 'Manager', 'CEO', 'SuperAdmin'), contractController.listContracts);
router.get('/:contractId/document', requireRole('Lawyer', 'Sales', 'Manager', 'CEO', 'SuperAdmin'), contractController.getDocument);
router.post('/', requireRole('Sales', 'Lawyer', 'SuperAdmin'), contractController.createContract);
router.post('/:contractId/resubmit', requireRole('Sales', 'SuperAdmin'), contractController.resubmitContract);
router.post('/:contractId/legal-review', requireRole('Lawyer', 'SuperAdmin'), contractController.reviewContract);
router.post('/:contractId/manager-review', requireRole('Manager', 'SuperAdmin'), contractController.managerReviewContract);
router.post('/:contractId/ceo-review', requireRole('CEO', 'SuperAdmin'), contractController.ceoReviewContract);

module.exports = router;
