// ================================================================
// MAK DC INVESTMENT — PRODUCT FLOW ROUTES
// Kwenye server.js / app.js ongeza:
//    app.use('/api/product-flow', require('./routes/productflow.routes'));
// ================================================================
const express = require('express');
const router = express.Router();
const c = require('../controllers/productflow.controller');

// ⚠️ BADILISHA mstari huu kulingana na middleware yako ya auth (jina la faili/function).
// Inatakiwa iweke req.user = { userId | id, role, fullName }
const { authenticate } = require('../middleware/auth');

const allow = (...roles) => (req, res, next) => {
    const role = req.user && req.user.role;
    if (role === 'SuperAdmin' || roles.includes(role)) return next();
    return res.status(403).json({ error: 'Huna ruhusa ya kufanya kitendo hiki.' });
};

router.use(authenticate);

// Kusoma (wote wanaohusika + CEO/Manager)
const viewers = ['Sales', 'Procurement', 'Engineer', 'CEO', 'Manager'];
router.get('/',          allow(...viewers), c.listFlows);
router.get('/summary',   allow(...viewers), c.summary);
router.get('/materials', allow('Procurement', 'Engineer', 'Manager', 'CEO'), c.listMaterials);

// Hatua za mtiririko
router.post('/',                allow('Sales'),                 c.createFlow);
router.put('/:id/dispatch',     allow('Procurement'),           c.dispatchToProduction);
router.put('/:id/start',        allow('Engineer'),              c.startProduction);
router.put('/:id/complete',     allow('Engineer'),              c.completeProduction);
router.put('/:id/receive',      allow('Procurement'),           c.receiveFromProduction);
router.put('/:id/release',      allow('Procurement'),           c.releaseToSales);
router.put('/:id/accept',       allow('Sales'),                 c.acceptFlow);
router.put('/:id/return',       allow('Sales'),                 c.returnFlow);
router.put('/:id/cancel',       allow('Sales', 'Procurement'),  c.cancelFlow);

module.exports = router;