const express = require('express');
const router = express.Router();
const orderController = require('../controllers/order.controller');
const { authenticate, requireRole, optionalAuth } = require('../middleware/auth');

// ===== PUBLIC (Customer Portal) =====
router.post('/', optionalAuth, orderController.createOrder);
router.get('/track/:orderId', orderController.trackOrder);
router.post('/:orderId/confirm-delivery', orderController.confirmDelivery);

// Transport — mteja (uthibitisho wa simu uko ndani ya controller)
router.post('/:orderId/transport/negotiate', orderController.customerNegotiateTransport);
router.post('/:orderId/transport/accept', orderController.customerAcceptTransport);

// Transport — staff (authenticate ndani ya kila route)
router.get('/:orderId/transport/negotiations',
    authenticate,
    requireRole('Sales', 'SuperAdmin', 'Finance', 'Manager', 'CEO'),
    orderController.getTransportNegotiations
);
router.put('/:orderId/transport/respond',
    authenticate,
    requireRole('Sales', 'SuperAdmin'),
    orderController.salesRespondTransport
);

// ===== AUTHENTICATED =====
router.use(authenticate);

router.get('/', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Sales'), orderController.listOrders);
router.get('/:orderId', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Sales'), orderController.getOrder);

// Sales
router.put('/:orderId/send-to-finance', requireRole('Sales', 'SuperAdmin'), orderController.sendToFinance);
router.put('/:orderId/sales-edit', requireRole('Sales', 'SuperAdmin'), orderController.salesEditOrder);
router.put('/:orderId/delivery', requireRole('Sales', 'SuperAdmin'), orderController.setDelivery);
router.put('/:orderId/mark-delivered', requireRole('Sales', 'SuperAdmin'), orderController.markDelivered);

// Finance
router.put('/:orderId/setup-payment', requireRole('Finance', 'SuperAdmin'), orderController.setupPayment);
router.put('/:orderId/release-postpaid', requireRole('Finance', 'SuperAdmin'), orderController.releasePostpaidOrder);
router.put('/:orderId/verify-payment', requireRole('Finance', 'SuperAdmin'), orderController.verifyPayment);
router.put('/:orderId/complete', requireRole('Finance', 'SuperAdmin'), orderController.completeOrder);

// Manager & CEO
router.put('/:orderId/manager-approve', requireRole('Manager', 'SuperAdmin'), orderController.managerApprove);
router.put('/:orderId/ceo-approve', requireRole('CEO', 'SuperAdmin'), orderController.ceoApprove);

// Common
router.put('/:orderId/reject', requireRole('Sales', 'Finance', 'CEO', 'Manager', 'SuperAdmin'), orderController.rejectOrder);

module.exports = router;