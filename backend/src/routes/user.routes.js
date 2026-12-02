// ================================================================
// MAK DC INVESTMENT — REPORT ROUTES (FULL VERSION)
// ================================================================
const express = require('express');
const router = express.Router();
const reportController = require('../controllers/report.controller');
const liveReportController = require('../controllers/liveReport.controller');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate);

// --- 🆕 LIVE REPORT (namba halisi kwa kila idara) ---
// CEO/SuperAdmin/Manager wanaona idara zote; Sales/Finance/Procurement/Engineer
// wanaona idara yao tu (inakaguliwa ndani ya controller).
router.get('/live',
    requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Sales', 'Procurement', 'Engineer'),
    liveReportController.getLiveReport
);

// --- ZILIZOPO ---
router.get('/sales', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Sales'), reportController.getSalesSummary);
router.get('/sales/trend', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Sales'), reportController.getSalesTrend);
router.get('/sales/top-products', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Sales'), reportController.getTopProducts);
router.get('/sales/top-regions', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Sales'), reportController.getTopRegions);
router.get('/sales/top-customers', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Sales'), reportController.getTopCustomers);

router.get('/procurement-summary', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Procurement'), reportController.getProcurementSummary);
router.get('/store-summary', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Procurement'), reportController.getStoreSummary);
router.get('/asset-summary', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Procurement'), reportController.getAssetSummary);
router.get('/master-summary', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Procurement'), reportController.getMasterReport);
router.get('/procurement-trend', requireRole('SuperAdmin', 'CEO', 'Manager', 'Finance', 'Procurement'), reportController.getProcurementTrend);

// --- DEPARTMENT REPORTS ---
// Idara zinawasilisha na kuona orodha (dashboards zao zinaita /all)
router.post('/department-reports/submit', reportController.submitDepartmentReport);
router.get('/department-reports/all', reportController.getDepartmentReports);
router.get('/department-reports/:id', reportController.getDepartmentReportById);

// 🔒 Kuhakiki (review) na ripoti jumuishi ni za CEO/SuperAdmin tu
router.patch('/department-reports/:id/review', requireRole('CEO', 'SuperAdmin'), reportController.reviewDepartmentReport);
router.post('/aggregated-reports', requireRole('CEO', 'SuperAdmin'), reportController.createAggregatedReport);
router.get('/aggregated-reports', requireRole('CEO', 'SuperAdmin'), reportController.getAggregatedReports);

module.exports = router;