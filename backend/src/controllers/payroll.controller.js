// ================================================================
// MAK DC INVESTMENT — PAYROLL CONTROLLER (TOLEO LILILOREKEBISHWA)
// ================================================================
// Mabadiliko:
//  - Function moja tu ya updatePayrollStatus (ile ya pili ilikuwa inafuta ya kwanza).
//  - Payroll iliyolipwa haiwezi kubadilishwa tena (inazuia OUTFLOW mara mbili).
//  - 'paid' inaruhusiwa tu kutoka 'approved'.
//  - Malipo: ukaguzi wa salio + OUTFLOW kwenye resource ya akaunti ya Operations
//    (ledger inapunguza pia companyAccount.balance) + status ya payroll —
//    vyote ndani ya prisma.$transaction moja.
//  - Prisma client ya pamoja (config/database), si PrismaClient mpya.
// ================================================================

const { prisma } = require('../config/database');
const { recordTransaction, getMainCashResource } = require('../services/ledger.service');

const VALID_STATUSES = ['draft', 'pending-manager', 'pending-ceo', 'approved', 'paid', 'rejected'];
const tzs = (n) => Number(n || 0).toLocaleString();

// ============================================================
// 1. GET ALL PAYROLLS — GET /api/payrolls
// ============================================================
exports.getAllPayrolls = async (req, res) => {
    try {
        const payrolls = await prisma.payroll.findMany({
            include: { items: true },
            orderBy: { createdAt: 'desc' }
        });
        res.json(payrolls);
    } catch (error) {
        console.error('getAllPayrolls error:', error);
        res.status(500).json({ error: error.message });
    }
};

// ============================================================
// 2. GET SINGLE PAYROLL — GET /api/payrolls/:id
// ============================================================
exports.getPayrollById = async (req, res) => {
    try {
        const payroll = await prisma.payroll.findUnique({
            where: { id: parseInt(req.params.id) },
            include: { items: true }
        });
        if (!payroll) return res.status(404).json({ error: 'Payroll not found' });
        res.json(payroll);
    } catch (error) {
        console.error('getPayrollById error:', error);
        res.status(500).json({ error: error.message });
    }
};

// ============================================================
// 3. CREATE PAYROLL (Finance) — With Balance Validation
// POST /api/payrolls
// ============================================================
exports.createPayroll = async (req, res) => {
    try {
        const { month, year, items, createdBy, status, accountId } = req.body;

        if (!month || !year || !items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'Month, year, and items are required' });
        }
        if (!accountId) {
            return res.status(400).json({ error: 'Operations account is required for payroll.' });
        }
        if (status && !['draft', 'pending-manager'].includes(status)) {
            return res.status(400).json({ error: 'A new payroll can only start as draft or pending-manager.' });
        }

        const account = await prisma.companyAccount.findUnique({ where: { id: parseInt(accountId) } });
        if (!account) return res.status(404).json({ error: 'Account not found.' });
        if (account.status !== 'approved') return res.status(400).json({ error: 'Account must be approved before use.' });
        if (account.purpose !== 'operations') return res.status(400).json({ error: 'Only Operations accounts can be used for payroll.' });

        const payrollId = `PAY-${year}-${String(month).padStart(2, '0')}`;
        const existing = await prisma.payroll.findUnique({ where: { payrollId } });
        if (existing) {
            return res.status(400).json({ error: `Payroll for ${month}/${year} already exists (${payrollId})` });
        }

        const bad = items.find((i) => !(Number(i.netPay) > 0));
        if (bad) {
            return res.status(400).json({ error: `Invalid netPay for ${bad.employeeName || bad.employeeId || 'an employee'}.` });
        }

        const totalAmount = items.reduce((sum, item) => sum + Number(item.netPay), 0);
        const balance = Number(account.balance || 0);
        const cur = account.currency || 'TZS';
        if (totalAmount > balance) {
            return res.status(400).json({
                error: `Insufficient balance. Payroll total: ${cur} ${tzs(totalAmount)}, Available: ${cur} ${tzs(balance)}, Shortage: ${cur} ${tzs(totalAmount - balance)}`
            });
        }

        const now = new Date().toISOString();
        const actor = req.user?.fullName || createdBy || 'Finance Officer';

        const payroll = await prisma.payroll.create({
            data: {
                payrollId,
                month: parseInt(month),
                year: parseInt(year),
                totalAmount,
                accountId: parseInt(accountId),
                status: status || 'draft',
                createdBy: actor,
                sentToManagerAt: status === 'pending-manager' ? now : null,
                sentToManagerBy: status === 'pending-manager' ? actor : null,
                items: {
                    create: items.map((item) => ({
                        employeeId: item.employeeId,
                        employeeName: item.employeeName,
                        position: item.position,
                        department: item.department,
                        basicSalary: item.basicSalary,
                        allowances: item.allowances || 0,
                        deductions: item.deductions || 0,
                        netPay: item.netPay,
                        paymentMode: item.paymentMode || null,
                        bankAccount: item.bankAccount || null
                    }))
                }
            },
            include: { items: true }
        });

        console.log(`✅ Payroll created: ${payrollId} — TSh ${tzs(totalAmount)}`);
        res.status(201).json(payroll);
    } catch (error) {
        console.error('createPayroll error:', error);
        res.status(500).json({ error: error.message });
    }
};

// ============================================================
// 4. UPDATE PAYROLL STATUS (Workflow) — PUT /api/payrolls/:id/status
// ============================================================
exports.updatePayrollStatus = async (req, res) => {
    try {
        const { status, actionBy, reason } = req.body;
        const payrollDbId = parseInt(req.params.id);
        const now = new Date().toISOString();
        const actor = req.user?.fullName || actionBy || 'Finance Officer';

        if (!VALID_STATUSES.includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }

        const payroll = await prisma.payroll.findUnique({
            where: { id: payrollDbId },
            include: { items: true }
        });
        if (!payroll) return res.status(404).json({ error: 'Payroll not found' });

        // Walinzi wa hali
        if (payroll.status === 'paid') {
            return res.status(400).json({ error: 'Payroll is already paid. Its status cannot be changed.' });
        }
        if (payroll.status === status) {
            return res.status(400).json({ error: `Payroll is already "${status}".` });
        }
        if (status === 'paid' && payroll.status !== 'approved') {
            return res.status(400).json({ error: 'Only approved payrolls can be paid.' });
        }

        const updateData = { status };
        switch (status) {
            case 'draft':
                break;
            case 'pending-manager':
                updateData.sentToManagerAt = now;
                updateData.sentToManagerBy = actor;
                break;
            case 'pending-ceo':
                updateData.managerVerifiedAt = now;
                updateData.managerVerifiedBy = actor;
                break;
            case 'approved':
                updateData.ceoApprovedAt = now;
                updateData.ceoApprovedBy = actor;
                break;
            case 'paid':
                updateData.paidAt = now;
                updateData.paidBy = actor;
                break;
            case 'rejected':
                updateData.rejectedAt = now;
                updateData.rejectedBy = actor;
                updateData.rejectionReason = reason || null;
                break;
        }

        // ---------- Hali zisizohusu pesa ----------
        if (status !== 'paid') {
            const updated = await prisma.payroll.update({
                where: { id: payrollDbId },
                data: updateData,
                include: { items: true }
            });
            return res.json(updated);
        }

        // ---------- MALIPO: salio + ledger + status (atomic) ----------
        const totalAmount = Number(payroll.totalAmount || 0);
        let target = null;

        if (payroll.accountId) {
            const account = await prisma.companyAccount.findUnique({ where: { id: payroll.accountId } });
            if (!account) return res.status(404).json({ error: 'Linked account not found.' });

            const cur = account.currency || 'TZS';
            const balance = Number(account.balance || 0);
            if (totalAmount > balance) {
                return res.status(400).json({
                    error: `Insufficient balance at payment time. Available: ${cur} ${tzs(balance)}, Required: ${cur} ${tzs(totalAmount)}, Shortage: ${cur} ${tzs(totalAmount - balance)}`
                });
            }
            target = await prisma.financialResource.findUnique({ where: { accountId: payroll.accountId } });
            if (!target) {
                console.warn(`⚠️ Account ${account.name} has no linked financial resource — falling back to Main Cash.`);
            }
        }
        if (!target) target = await getMainCashResource();
        if (!target) return res.status(500).json({ error: 'No financial resource available to record this payment.' });

        let updated;
        try {
            updated = await prisma.$transaction(async (tx) => {
                await recordTransaction({
                    resourceId: target.id,
                    type: 'OUTFLOW',
                    amount: totalAmount,
                    source: 'PAYROLL',
                    sourceId: payroll.id,
                    sourceModel: 'Payroll',
                    reference: payroll.payrollId,
                    description: `Payroll for ${payroll.month}/${payroll.year} — ${payroll.items?.length || 0} employees`,
                    createdBy: actor
                }, tx);

                return tx.payroll.update({
                    where: { id: payrollDbId },
                    data: updateData,
                    include: { items: true }
                });
            });
        } catch (ledgerErr) {
            console.error('updatePayrollStatus (paid) failed:', ledgerErr.message);
            return res.status(400).json({ error: `Payment not recorded: ${ledgerErr.message}` });
        }

        console.log(`💸 Payroll PAID: ${payroll.payrollId} — TSh ${tzs(totalAmount)}`);
        res.json(updated);
    } catch (error) {
        console.error('updatePayrollStatus error:', error);
        res.status(500).json({ error: error.message });
    }
};

// ============================================================
// 5. DELETE PAYROLL (Only Draft)
// ============================================================
exports.deletePayroll = async (req, res) => {
    try {
        const payroll = await prisma.payroll.findUnique({ where: { id: parseInt(req.params.id) } });
        if (!payroll) return res.status(404).json({ error: 'Payroll not found' });
        if (payroll.status !== 'draft') {
            return res.status(400).json({ error: 'Only draft payrolls can be deleted' });
        }
        await prisma.payroll.delete({ where: { id: parseInt(req.params.id) } });
        console.log(`🗑️ Payroll deleted: ${payroll.payrollId}`);
        res.json({ message: 'Payroll deleted successfully' });
    } catch (error) {
        console.error('deletePayroll error:', error);
        res.status(500).json({ error: error.message });
    }
};