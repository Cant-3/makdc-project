// ================================================================
// MAK DC INVESTMENT — COMPANY PAYMENT CONTROLLER
// ================================================================
// Handles: Company Payments (Cash Outflow) workflow
// Integration: Ledger service (OUTFLOW when marked paid)
// ================================================================

const { prisma } = require('../config/database');
const { recordTransaction, getMainCashResource } = require('../services/ledger.service');
async function listCompanyPayments(req, res) {
    try {
        const payments = await prisma.companyPayment.findMany({
            select: {
                id: true,
                type: true,
                reference: true,
                vendor: true,
                amount: true,
                status: true,
                description: true,
                method: true,
                dueDate: true,
                createdAt: true,
                paidAt: true,
                paidBy: true,
                accountId: true,              // 🆕
                procurementRequestId: true,   // 🆕
                createdBy: true,
                attachments: true,
                sentToManagerAt: true,
                sentToManagerBy: true,
                managerVerifiedAt: true,
                managerVerifiedBy: true,
                ceoApprovedAt: true,
                ceoApprovedBy: true,
                rejectedAt: true,
                rejectedBy: true,
                rejectionReason: true
            },
            orderBy: { createdAt: 'desc' }
        });
        res.json(payments);
    } catch (err) {
        console.error('❌ List company payments error:', err);
        res.status(500).json({ error: 'Failed to fetch company payments.' });
    }
}
// ================================================================
// GET COMPANY PAYMENT BY ID
// GET /api/company-payments/:id
// ================================================================
async function getCompanyPayment(req, res) {
    try {
        const { id } = req.params;
        const payment = await prisma.companyPayment.findUnique({
            where: { id: parseInt(id) }
        });
        if (!payment) {
            return res.status(404).json({ error: 'Company payment not found.' });
        }
        res.json(payment);
    } catch (err) {
        console.error('❌ Get company payment error:', err);
        res.status(500).json({ error: 'Failed to fetch company payment.' });
    }
}
async function createCompanyPayment(req, res) {
    try {
        const {
            type, reference, vendor, amount,
            dueDate, method, description, accountId,
            attachments,
            procurementRequestId  // 🆕 Ongeza hii
        } = req.body;

        const amountNum = parseFloat(amount);

        // 1. Validation ya msingi
        if (!type || !reference || !vendor || !amountNum) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        if (amountNum <= 0) {
            return res.status(400).json({ error: 'Amount must be greater than 0' });
        }

        // 2. Angalia operations account
        if (!accountId) {
            return res.status(400).json({ error: 'Operations account is required' });
        }

        const account = await prisma.companyAccount.findUnique({
            where: { id: parseInt(accountId) }
        });

        if (!account) {
            return res.status(404).json({ error: 'Account not found' });
        }

        if (account.status !== 'approved') {
            return res.status(400).json({ error: 'Account must be approved before use' });
        }

        if (account.purpose !== 'operations') {
            return res.status(400).json({ error: 'Only Operations accounts can be used for payments' });
        }

        // 3. ANGALIA BALANCE
        const balance = parseFloat(account.balance || 0);
        if (amountNum > balance) {
            return res.status(400).json({
                error: `Insufficient balance. Available: ${account.currency} ${balance.toLocaleString()}, Requested: ${account.currency} ${amountNum.toLocaleString()}`
            });
        }

        // 4. Unda payment — 🆕 Ongeza procurementRequestId
        const payment = await prisma.companyPayment.create({
            data: {
                type,
                reference,
                vendor,
                amount: amountNum,
                dueDate: dueDate ? new Date(dueDate) : null,
                method: method || null,
                description: description || null,
                accountId: parseInt(accountId),
                attachments: attachments || null,
                status: 'draft',
                createdBy: req.user.fullName || 'Finance Officer',
                procurementRequestId: procurementRequestId ? parseInt(procurementRequestId) : null  // 🆕 MUHIMU
            }
        });

        res.status(201).json(payment);

    } catch (err) {
        console.error('❌ createCompanyPayment error:', err);
        res.status(500).json({ error: err.message });
    }
}
async function updateCompanyPayment(req, res) {
    try {
        const { id } = req.params;
        const data = req.body;

        const existing = await prisma.companyPayment.findUnique({ where: { id: parseInt(id) } });
        if (!existing) {
            return res.status(404).json({ error: 'Company payment not found.' });
        }

        // 🔒 Malipo yaliyolipwa hayabadilishwi
        if (existing.status === 'paid') {
            return res.status(400).json({ error: 'This payment is already paid and cannot be edited.' });
        }

        // 🔒 'paid' lazima ipite mark-paid (inapunguza salio + ledger)
        if (data.status === 'paid' || data.paidAt !== undefined || data.paidBy !== undefined) {
            return res.status(400).json({ error: 'Use the "Mark as paid" action to pay. Paid status cannot be set by edit.' });
        }

        // 🔒 Kiasi hakibadilishwi baada ya kuidhinishwa
        if (data.amount !== undefined && existing.status === 'approved'
            && parseFloat(data.amount) !== Number(existing.amount)) {
            return res.status(400).json({ error: 'Amount cannot be changed after approval.' });
        }
        if (data.amount !== undefined && !(parseFloat(data.amount) > 0)) {
            return res.status(400).json({ error: 'Amount must be greater than 0' });
        }

        const payment = await prisma.companyPayment.update({
            where: { id: parseInt(id) },
            data: {
                ...(data.type && { type: data.type }),
                ...(data.reference && { reference: data.reference }),
                ...(data.vendor && { vendor: data.vendor }),
                ...(data.amount !== undefined && { amount: parseFloat(data.amount) }),
                ...(data.dueDate !== undefined && { dueDate: data.dueDate ? new Date(data.dueDate) : null }),
                ...(data.method !== undefined && { method: data.method }),
                ...(data.description !== undefined && { description: data.description }),
                ...(data.attachments !== undefined && { attachments: data.attachments }),
                ...(data.status && { status: data.status }),
                ...(data.sentToManagerAt !== undefined && { sentToManagerAt: data.sentToManagerAt ? new Date(data.sentToManagerAt) : null }),
                ...(data.sentToManagerBy !== undefined && { sentToManagerBy: data.sentToManagerBy }),
                ...(data.managerVerifiedAt !== undefined && { managerVerifiedAt: data.managerVerifiedAt ? new Date(data.managerVerifiedAt) : null }),
                ...(data.managerVerifiedBy !== undefined && { managerVerifiedBy: data.managerVerifiedBy }),
                ...(data.ceoApprovedAt !== undefined && { ceoApprovedAt: data.ceoApprovedAt ? new Date(data.ceoApprovedAt) : null }),
                ...(data.ceoApprovedBy !== undefined && { ceoApprovedBy: data.ceoApprovedBy }),
                ...(data.rejectedAt !== undefined && { rejectedAt: data.rejectedAt ? new Date(data.rejectedAt) : null }),
                ...(data.rejectedBy !== undefined && { rejectedBy: data.rejectedBy }),
                ...(data.rejectionReason !== undefined && { rejectionReason: data.rejectionReason })
            }
        });

        res.json(payment);
    } catch (err) {
        console.error('❌ Update company payment error:', err);
        if (err.code === 'P2025') {
            return res.status(404).json({ error: 'Company payment not found.' });
        }
        res.status(500).json({ error: 'Failed to update company payment: ' + err.message });
    }
}

// ================================================================
// DELETE COMPANY PAYMENT
// DELETE /api/company-payments/:id
// ================================================================
async function deleteCompanyPayment(req, res) {
    try {
        const { id } = req.params;
        const existing = await prisma.companyPayment.findUnique({ where: { id: parseInt(id) } });
        if (existing && existing.status === 'paid') {
            return res.status(400).json({ error: 'Paid payments cannot be deleted.' });
        }
        await prisma.companyPayment.delete({
            where: { id: parseInt(id) }
        });
        res.json({ message: 'Company payment deleted successfully.' });
    } catch (err) {
        console.error('❌ Delete company payment error:', err);
        if (err.code === 'P2025') {
            return res.status(404).json({ error: 'Company payment not found.' });
        }
        res.status(500).json({ error: 'Failed to delete company payment.' });
    }
}
async function markCompanyPaymentPaid(req, res) {
    try {
        const { id } = req.params;
        const actor = (req.user && req.user.fullName) || req.body.actionBy || 'Finance Officer';

        const existing = await prisma.companyPayment.findUnique({ where: { id: parseInt(id) } });
        if (!existing) return res.status(404).json({ error: 'Company payment not found.' });
        if (existing.status === 'paid') return res.status(400).json({ error: 'Already marked as paid.' });
        if (existing.status !== 'approved') {
            return res.status(400).json({ error: 'Only approved payments can be marked as paid.' });
        }

        const amount = Number(existing.amount);

        // Resource ya kutoa pesa: ya akaunti ya Operations; Main Cash ni fallback tu
        let target = null;
        if (existing.accountId) {
            const account = await prisma.companyAccount.findUnique({ where: { id: existing.accountId } });
            if (!account) return res.status(404).json({ error: 'Linked account not found.' });

            const balance = Number(account.balance || 0);
            if (amount > balance) {
                return res.status(400).json({
                    error: `Insufficient balance. Available: ${balance.toLocaleString()}, Required: ${amount.toLocaleString()}`
                });
            }
            target = await prisma.financialResource.findUnique({ where: { accountId: existing.accountId } });
            if (!target) console.warn(`⚠️ Account ${account.name} has no linked financial resource — falling back to Main Cash.`);
        }
        if (!target) target = await getMainCashResource();
        if (!target) return res.status(500).json({ error: 'No financial resource available to record this payment.' });

        // Ledger (OUTFLOW + salio la resource + salio la akaunti) na status — atomic
        let payment;
        try {
            payment = await prisma.$transaction(async (tx) => {
                await recordTransaction({
                    resourceId: target.id,
                    type: 'OUTFLOW',
                    amount,
                    source: 'PAYMENT',
                    sourceId: existing.id,
                    sourceModel: 'CompanyPayment',
                    reference: existing.reference,
                    description: `Payment to ${existing.vendor}`,
                    createdBy: actor
                }, tx);

                return tx.companyPayment.update({
                    where: { id: parseInt(id) },
                    data: { status: 'paid', paidAt: new Date(), paidBy: actor }
                });
            });
        } catch (ledgerErr) {
            console.error('❌ Company payment not recorded:', ledgerErr.message);
            return res.status(400).json({ error: `Payment not recorded: ${ledgerErr.message}` });
        }

        // Procurement request (haizuii malipo ikishindwa)
        if (existing.procurementRequestId) {
            try {
                await prisma.$executeRaw`
                    UPDATE procurement_requests
                    SET status = 'paid', paid_at = NOW(), updated_at = NOW()
                    WHERE id = ${existing.procurementRequestId}
                `;
                console.log(`✅ Procurement Request ${existing.procurementRequestId} marked as PAID`);
            } catch (procErr) {
                console.error('⚠️ Procurement update failed:', procErr.message);
            }
        }

        res.json({ message: 'Payment marked as paid successfully!', payment });
    } catch (err) {
        console.error('❌ Mark as paid error:', err);
        res.status(500).json({ error: 'Failed to mark payment as paid: ' + err.message });
    }
}

// ================================================================
// EXPORTS
// ================================================================
module.exports = {
    listCompanyPayments,
    getCompanyPayment,
    createCompanyPayment,
    updateCompanyPayment,
    deleteCompanyPayment,
    markCompanyPaymentPaid
};