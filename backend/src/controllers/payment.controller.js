// ================================================================
// MAK DC INVESTMENT — PAYMENT CONTROLLER
// ================================================================
// Handles: Payment listing, retrieval, and mark-as-paid
// Integration: Ledger service (OUTFLOW when marked paid)
// ================================================================

const { prisma } = require('../config/database');

// ================================================================
// LIST ALL PAYMENTS
// GET /api/payments
// ================================================================
async function listPayments(req, res) {
    try {
        const payments = await prisma.payment.findMany({
            include: {
                verifier: {
                    select: {
                        id: true,
                        fullName: true,
                        role: true
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });

        res.json(payments);

    } catch (err) {
        console.error('❌ List payments error:', err);
        res.status(500).json({ error: 'Failed to fetch payments.' });
    }
}

// ================================================================
// GET PAYMENT BY ID
// GET /api/payments/:id
// ================================================================
async function getPayment(req, res) {
    try {
        const { id } = req.params;

        const payment = await prisma.payment.findUnique({
            where: { id: parseInt(id) },
            include: {
                verifier: {
                    select: {
                        id: true,
                        fullName: true,
                        role: true
                    }
                }
            }
        });

        if (!payment) {
            return res.status(404).json({ error: 'Payment not found.' });
        }

        res.json(payment);

    } catch (err) {
        console.error('❌ Get payment error:', err);
        res.status(500).json({ error: 'Failed to fetch payment.' });
    }
}

// ================================================================
// MARK PAYMENT AS PAID — IMEZIMWA
// PUT /api/payments/:id/mark-paid
// ================================================================
// Rekodi ya Payment inaundwa na order.controller.verifyPayment ikiwa tayari
// na status 'paid', na pesa inaingizwa kwenye ledger (INFLOW) wakati huo.
// Function ya zamani ilirekodi OUTFLOW kwa malipo ya mteja (kosa la
// kihasibu). Malipo ya kampuni kwa wauzaji yanapitia /api/company-payments.
// ================================================================
async function markAsPaid(req, res) {
    return res.status(410).json({
        error: 'This action is disabled. Customer payments are recorded as paid when the order payment is verified. Use Company Payments for supplier/vendor payments.'
    });
}

// ================================================================
// EXPORTS
// ================================================================
module.exports = {
    listPayments,
    getPayment,
    markAsPaid
};