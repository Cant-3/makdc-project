// ================================================================
// MAK DC INVESTMENT — LEGAL CONTROLLER (V2.0)
// Debt Recovery | Regulatory & SPV Vault | Cases & Claims | Templates
// ================================================================
const { prisma } = require('../config/database');

class HttpError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

const actor = (req) => ({
    id: req.user?.id ?? req.user?.userId ?? null,
    name: req.user?.fullName || req.user?.email || 'Legal Counsel',
    role: req.user?.role || null
});

const clean = (s) => (typeof s === 'string' ? s.trim() : s);
const toDate = (v) => (v ? new Date(v) : null);
const toNum = (v) => (v === undefined || v === null || v === '' ? null : parseFloat(v));

const handle = (fn) => async (req, res) => {
    try { await fn(req, res); }
    catch (err) {
        if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
        console.error('❌ Legal module error:', err);
        res.status(500).json({ error: 'Legal operation failed: ' + err.message });
    }
};

// ================================================================
// 1. PARTY RISK & HISTORY CHECK
// ================================================================
const getPartyHistory = handle(async (req, res) => {
    const party = clean(req.query.party);
    if (!party) return res.json({ contracts: [], unpaidPostpaidOrders: [], cases: [] }); // IMEBADILISHWA

    const [contracts, orders, cases] = await Promise.all([
        prisma.contract.findMany({
            where: { party: { contains: party, mode: 'insensitive' } },
            select: { id: true, contractId: true, type: true, status: true, riskLevel: true, creditLimit: true, value: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
            take: 10
        }),
        prisma.order.findMany({
            where: {
                customerName: { contains: party, mode: 'insensitive' },
                paymentType: 'postpaid',
                status: { notIn: ['paid', 'completed', 'rejected', 'cancelled'] }
            },
            select: {
                orderId: true, customerName: true, totalAmount: true, grandTotal: true,
                status: true, deliveredAt: true, createdAt: true,
                contract: { select: { contractId: true, paymentTermsDays: true } }
            }
        }),
        prisma.legalCase.findMany({
            where: { opposingParty: { contains: party, mode: 'insensitive' } },
            select: { id: true, caseNumber: true, title: true, status: true, claimAmount: true }
        })
    ]);

    res.json({ contracts, unpaidPostpaidOrders: orders, cases });
});

// ================================================================
// 2. DEBT RECOVERY & DEFAULT NOTICES
// ================================================================
const listPostpaidDebts = handle(async (req, res) => {
    const orders = await prisma.order.findMany({
        where: { paymentType: 'postpaid', status: { notIn: ['rejected', 'cancelled'] } },
        include: {
            contract: { select: { id: true, contractId: true, party: true, paymentTermsDays: true, creditLimit: true, status: true, customerPhone: true, customerEmail: true } },
            payments: { where: { status: 'paid' }, select: { amount: true, verifiedAt: true } }
        },
        orderBy: { createdAt: 'desc' }
    });

    const notices = await prisma.debtNotice.findMany({ orderBy: { issuedAt: 'desc' } });
    const noticeByOrder = {};
    notices.forEach(n => { (noticeByOrder[n.orderId] ||= []).push(n); });

    const now = Date.now();
    const DAY = 86400000;

    const enriched = orders.map(o => {
        const total = Number(o.grandTotal ?? o.totalAmount ?? 0);
        const paid = o.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
        const balance = Math.max(0, total - paid);
        const isSettled = ['paid', 'completed'].includes(o.status) || balance <= 0;

        const terms = o.contract?.paymentTermsDays || 30;
        const baseDate = o.deliveredAt || o.postpaidApprovedAt || o.createdAt;
        const dueDate = o.paymentDeadline ? new Date(o.paymentDeadline) : new Date(new Date(baseDate).getTime() + terms * DAY);

        const daysOverdue = isSettled ? 0 : Math.floor((now - dueDate.getTime()) / DAY);
        let debtStatus = 'settled';
        if (!isSettled) {
            if (!o.deliveredAt && o.status === 'postpaid-approved') debtStatus = 'awaiting-delivery';
            else if (daysOverdue > 0) debtStatus = 'overdue';
            else debtStatus = 'within-terms';
        }

        return {
            id: o.id, orderId: o.orderId, customerName: o.customerName || o.contract?.party || '—',
            phone: o.phone || o.contract?.customerPhone || '—', email: o.email || o.contract?.customerEmail || '—',
            orderStatus: o.status, deliveredAt: o.deliveredAt, dueDate, termsDays: terms,
            totalAmount: total, paidAmount: paid, balance, daysOverdue, debtStatus,
            contract: o.contract, notices: noticeByOrder[o.orderId] || []
        };
    });

    res.json(enriched);
});

const issueDebtNotice = handle(async (req, res) => {
    const { orderId } = req.params;
    const { noticeType, graceDays, notes, suspendContract } = req.body;

    if (!['demand-notice', 'final-warning', 'payment-plan', 'contract-suspended'].includes(noticeType)) {
        throw new HttpError(400, 'Invalid notice type.');
    }

    const order = await prisma.order.findUnique({
        where: { orderId },
        include: { contract: true, payments: { where: { status: 'paid' } } }
    });
    if (!order) throw new HttpError(404, 'Order not found.');

    const total = Number(order.grandTotal ?? order.totalAmount ?? 0);
    const paid = order.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const balance = Math.max(0, total - paid);

    const year = new Date().getFullYear();
    const count = await prisma.debtNotice.count({ where: { noticeNumber: { startsWith: `DN-${year}-` } } });
    const noticeNumber = `DN-${year}-${String(count + 1).padStart(4, '0')}`;
    const a = actor(req);

    const notice = await prisma.debtNotice.create({
        data: {
            noticeNumber, orderId: order.orderId, contractId: order.contractId || null,
            customerName: order.customerName || order.contract?.party || 'Customer',
            amountOwed: balance, noticeType, graceDays: graceDays ? parseInt(graceDays) : 7,
            notes: clean(notes) || null, issuedBy: a.id, issuedByName: a.name
        }
    });

    if ((suspendContract || noticeType === 'contract-suspended') && order.contractId) {
        await prisma.$transaction([
            prisma.contract.update({
                where: { id: order.contractId },
                data: { status: 'expired', returnReason: `Suspended due to unpaid debt on order ${order.orderId} (${noticeNumber})` }
            }),
            prisma.contractEvent.create({
                data: {
                    contractId: order.contractId, action: 'suspended-default',
                    fromStatus: order.contract?.status || 'approved', toStatus: 'expired',
                    actorId: a.id, actorName: a.name, actorRole: a.role,
                    note: `Contract suspended by Legal (${noticeNumber}) due to unpaid balance TSh ${balance.toLocaleString()} on ${order.orderId}.`
                }
            })
        ]);
    }

    res.status(201).json(notice);
});

// ================================================================
// 3. REGULATORY & SPV VAULT
// ================================================================
const listVaultItems = handle(async (req, res) => {
    const items = await prisma.legalVaultItem.findMany({
        where: { status: { not: 'archived' } },
        orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }]
    });
    res.json(items);
});

const createVaultItem = handle(async (req, res) => {
    const b = req.body;
    if (!['license', 'resolution'].includes(b.kind)) throw new HttpError(400, 'Invalid record kind.');
    if (!clean(b.title) || !b.issueDate) throw new HttpError(400, 'Title and issue/passed date are required.');

    const a = actor(req);
    const item = await prisma.$transaction(async (tx) => {
        if (b.renewedFromId) {
            await tx.legalVaultItem.update({
                where: { id: parseInt(b.renewedFromId) },
                data: { status: 'renewed' }
            }).catch(() => null);
        }
        return tx.legalVaultItem.create({
            data: {
                kind: b.kind,
                authority: b.kind === 'license' ? (clean(b.authority) || 'OTHER') : null,
                category: b.kind === 'resolution' ? (clean(b.category) || 'board-resolution') : null,
                title: clean(b.title),
                referenceNo: clean(b.referenceNo) || null,
                issueDate: new Date(b.issueDate),
                expiryDate: b.kind === 'license' && b.expiryDate ? new Date(b.expiryDate) : null,
                notes: clean(b.notes) || null,
                fileName: clean(b.fileName) || null,
                fileData: b.fileData || null,
                renewedFromId: b.renewedFromId ? parseInt(b.renewedFromId) : null,
                createdBy: a.id,
                createdByName: a.name
            }
        });
    });
    res.status(201).json(item);
});

const deleteVaultItem = handle(async (req, res) => {
    const id = parseInt(req.params.id);
    const existing = await prisma.legalVaultItem.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Record not found.');
    await prisma.legalVaultItem.update({ where: { id }, data: { status: 'archived' } });
    res.json({ message: 'Record archived.' });
});

// ================================================================
// 4. CASES, CLAIMS & LITIGATION TRACKER
// ================================================================
const listCases = handle(async (req, res) => {
    const rows = await prisma.legalCase.findMany({
        orderBy: [{ nextHearingDate: 'asc' }, { updatedAt: 'desc' }]
    });
    res.json(rows);
});

const createCase = handle(async (req, res) => {
    const b = req.body;
    if (!clean(b.title) || !clean(b.opposingParty) || !clean(b.category)) {
        throw new HttpError(400, 'Title, category, and opposing party are required.');
    }
    const year = new Date().getFullYear();
    const count = await prisma.legalCase.count({ 
        where: { caseNumber: { startsWith: `CASE-${year}-` } } 
    });
    const caseNumber = `CASE-${year}-${String(count + 1).padStart(4, '0')}`;
    const a = actor(req);
    const created = await prisma.legalCase.create({
        data: {
            caseNumber, category: clean(b.category), title: clean(b.title),
            opposingParty: clean(b.opposingParty), courtOrForum: clean(b.courtOrForum) || null,
            claimAmount: toNum(b.claimAmount), externalCounsel: clean(b.externalCounsel) || null,
            status: b.status || 'open', nextHearingDate: toDate(b.nextHearingDate),
            summary: clean(b.summary) || null, latestUpdate: clean(b.latestUpdate) || 'Case opened.',
            orderId: clean(b.orderId) || null, contractId: b.contractId ? parseInt(b.contractId) : null,
            attachments: Array.isArray(b.attachments) ? b.attachments : [],
            createdBy: a.id, createdByName: a.name
        }
    });
    res.status(201).json(created);
});

const updateCase = handle(async (req, res) => {
    const id = parseInt(req.params.id);
    const b = req.body;
    const updated = await prisma.legalCase.update({
        where: { id },
        data: {
            ...(b.status && { status: b.status }),
            ...(b.nextHearingDate !== undefined && { nextHearingDate: toDate(b.nextHearingDate) }),
            ...(b.courtOrForum !== undefined && { courtOrForum: clean(b.courtOrForum) || null }),
            ...(b.externalCounsel !== undefined && { externalCounsel: clean(b.externalCounsel) || null }),
            ...(b.latestUpdate !== undefined && { latestUpdate: clean(b.latestUpdate) || null })
        }
    });
    res.json(updated);
});

// ================================================================
// 5. STANDARD LEGAL TEMPLATES
// ================================================================
const listTemplates = handle(async (req, res) => {
    const rows = await prisma.legalTemplate.findMany({
        where: { isActive: true },
        orderBy: { updatedAt: 'desc' }
    });
    res.json(rows);
});

const createTemplate = handle(async (req, res) => {
    const b = req.body;
    if (!clean(b.title) || !b.fileData || !b.fileName) {
        throw new HttpError(400, 'Title and template file are required.');
    }
    const a = actor(req);
    const tpl = await prisma.legalTemplate.create({
        data: {
            title: clean(b.title), category: clean(b.category) || 'postpaid',
            version: clean(b.version) || 'v1.0', description: clean(b.description) || null,
            fileName: clean(b.fileName), fileData: b.fileData,
            uploadedBy: a.id, uploadedByName: a.name
        }
    });
    res.status(201).json(tpl);
});

const deleteTemplate = handle(async (req, res) => {
    const id = parseInt(req.params.id);
    const existing = await prisma.legalTemplate.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Template not found.');
    await prisma.legalTemplate.update({ where: { id }, data: { isActive: false } });
    res.json({ message: 'Template removed.' });
});

module.exports = {
    getPartyHistory,
    listPostpaidDebts,
    issueDebtNotice,
    listVaultItems,
    createVaultItem,
    deleteVaultItem,
    listCases,
    createCase,
    updateCase,
    listTemplates,
    createTemplate,
    deleteTemplate
};