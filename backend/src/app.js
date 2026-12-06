// ================================================================
// MAK DC INVESTMENT — EXPRESS APP SETUP
// ================================================================
const express = require('express');
const cors = require('cors');

const app = express();

// ================================================================
// SECURITY: ZUIA CACHING
// ================================================================
app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    res.set('Surrogate-Control', 'no-store');
    next();
});

// ================================================================
// MIDDLEWARE YA MSINGI
// ================================================================
app.use(cors({
    origin: [
        'http://localhost:5500',
        'http://127.0.0.1:5500',
        'https://makdcinvestments.co.tz',
        'https://www.makdcinvestments.co.tz',
        process.env.FRONTEND_URL
    ].filter(Boolean),
    credentials: true
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ================================================================
// REQUEST LOGGER
// ================================================================
if (process.env.NODE_ENV === 'development') {
    app.use((req, res, next) => {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
        next();
    });
}

// ================================================================
// HEALTH CHECK ROUTE
// ================================================================
app.get('/api/health', (req, res) => {
    res.json({
        status: 'OK',
        service: 'MAK DC Investment API',
        version: '1.0.0',
        commit: process.env.RENDER_GIT_COMMIT || 'local',
        transportRoutes: true,
        timestamp: new Date().toISOString()
    });
});

// ================================================================
// ROUTES — REQUIRES
// ================================================================
const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const contentRoutes = require('./routes/content.routes');
const orderRoutes = require('./routes/order.routes');
const paymentRoutes = require('./routes/payment.routes');
const auditRoutes = require('./routes/audit.routes');
const employeeRoutes = require('./routes/employee.routes');
const leadershipRoutes = require('./routes/leadership.routes');
const productRoutes = require('./routes/product.routes');
const accountRoutes = require('./routes/account.routes');
const testimonialRoutes = require('./routes/testimonial.routes');
const newsRoutes = require('./routes/news.routes');
const heroRoutes = require('./routes/hero.routes');
const statRoutes = require('./routes/stat.routes');
const projectRoutes = require('./routes/project.routes');
const reportRoutes = require('./routes/report.routes');
const marketingRoutes = require('./routes/marketing.routes');
const marketResearchRoutes = require('./routes/marketResearch.routes');
const payrollRoutes = require('./routes/payroll.routes');
const financialResourceRoutes = require('./routes/financialResource.routes');
const transactionRoutes = require('./routes/transaction.routes');
const companyPaymentRoutes = require('./routes/companyPayment.routes');
const budgetRoutes = require('./routes/budgetRoutes'); 
const visitorTracker = require('./middleware/visitorTracker');
const activityLogger = require('./middleware/activityLogger');
const activityRoutes = require('./routes/activity.routes');
const analyticsRoutes = require('./routes/analytics');
const strategicPlansRoutes = require('./routes/strategicPlans.routes');
const businessPlanRoutes = require('./routes/businessPlan.routes');
const managerReportRoutes = require('./routes/managerReport.routes');
const kpiRoutes = require('./routes/kpi.routes');

// ================================================================
// ROUTES — MOUNTING
// ================================================================

// 🆕 Visitor Tracker (weka KWANZA ili irekodi kila request)
app.use(visitorTracker);
// 🆕 Activity Logger: inarekodi kila POST/PUT/PATCH/DELETE ya staff kwenye AuditLog
app.use(activityLogger);
app.use('/api/company-payments', companyPaymentRoutes);
app.use('/api/contracts', require('./routes/contract.routes'));
app.use('/api/legal', require('./routes/legal.routes'));
app.use('/api/projects', projectRoutes);
app.use('/api/hero', heroRoutes);
app.use('/api/stats', statRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/testimonials', testimonialRoutes);
// ===== ACTIVATION: zisizohitaji login (ziwe KABLA ya authRoutes) =====
const authController = require('./controllers/auth.controller');
const rateLimit = require('./middleware/rateLimit');
const activationLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: 'Too many attempts. Try again in a few minutes.' });
app.get('/api/auth/activate/:token', activationLimiter, authController.checkActivation);
app.post('/api/auth/activate', activationLimiter, authController.activateAccount);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/content', contentRoutes);
// ===== USAFIRI: zimesajiliwa moja kwa moja =====
const orderController = require('./controllers/order.controller');
const { authenticate, requireRole } = require('./middleware/auth');
app.post('/api/orders/:orderId/transport/negotiate', orderController.customerNegotiateTransport);
app.post('/api/orders/:orderId/transport/accept', orderController.customerAcceptTransport);
app.get('/api/orders/:orderId/transport/negotiations', authenticate,
    requireRole('Sales', 'SuperAdmin', 'Finance', 'Manager', 'CEO'),
    orderController.getTransportNegotiations);
app.put('/api/orders/:orderId/transport/respond', authenticate,
    requireRole('Sales', 'SuperAdmin'),
    orderController.salesRespondTransport);

app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/leadership', leadershipRoutes);
app.use('/api/products', productRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/marketing-plans', marketingRoutes);
app.use('/api/market-research', marketResearchRoutes);
app.use('/api/payrolls', payrollRoutes);
app.use('/api/financial-resources', financialResourceRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/fund-transfers', require('./routes/fundTransfer.routes'));
app.use('/api/finance-reports', require('./routes/financeReport.routes'));
app.use('/api/production', require('./routes/production.routes'));
app.use('/api/procurement', require('./routes/procurement.routes'));
app.use('/api/analytics', analyticsRoutes);
app.use('/api/assets', require('./routes/asset.routes'));
app.use('/api/tenders', require('./routes/tender.routes'));
app.use('/api/budgets', budgetRoutes);
app.use('/api/strategic-plans', strategicPlansRoutes);
app.use('/api/business-plans', businessPlanRoutes);
app.use('/api/manager-reports', managerReportRoutes);
app.use('/api/kpis', kpiRoutes);
app.use('/api/messages', require('./routes/message.routes'));
app.use('/api/product-flow', require('./routes/productflow.routes'));
app.use('/api/activity-feed', activityRoutes);
app.use((req, res) => {
    res.status(404).json({
        error: 'Route haipo',
        path: req.originalUrl,
        method: req.method
    });
});
app.use((err, req, res, next) => {
    console.error('❌ Error:', err.message);
    console.error(err.stack);

    res.status(err.status || 500).json({
        error: err.message || 'Server error',
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
});

module.exports = app;