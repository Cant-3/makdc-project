// ================================================================
// MAK DC INVESTMENT — CONTRACT CONTROLLER
// Workflow: Sales/Lawyer -> LAWYER review -> MANAGER verify -> CEO approve
//           -> Sales attaches approved contract to POST-PAID order
// ================================================================
const { prisma } = require('../config/database');

class HttpError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

// ---------- helpers ----------
const LIGHT_FIELDS = [
    'id', 'contractId', 'type', 'category', 'party', 'customerPhone', 'customerEmail',
    'value', 'creditLimit', 'paymentTermsDays', 'startDate', 'endDate', 'details', 'status',
    'requestedBy', 'requestedByName', 'requestedAt', 'attachmentCount',
    'riskLevel', 'recommendation', 'conditions', 'reviewNotes', 'reviewedAt',
    'sentToManagerAt', 'managerVerifiedAt', 'managerNotes', 'ceoApprovedAt', 'ceoNotes',
    'returnedAt', 'returnedBy', 'returnedTo', 'returnReason', 'createdAt', 'updatedAt'
];
const LIGHT_SELECT = Object.fromEntries(LIGHT_FIELDS.map(f => [f, true]));

const actor = (req) => ({
    id: req.user?.id ?? req.user?.userId ?? null,
    name: req.user?.fullName || req.user?.email || 'User',
    role: req.user?.role || null
});

const toDate = (v) => (v ? new Date(v) : null);
const toNum = (v) => (v === undefined || v === null || v === '' ? null : parseFloat(v));
const clean = (s) => (typeof s === 'string' ? s.trim() : s);

function decorate(c) {
    if (!c) return c;
    const now = Date.now();
    const end = c.endDate ? new Date(c.endDate).getTime() : null;
    const daysToExpiry = end ? Math.ceil((end - now) / 86400000) : null;
    const isExpired = c.status === 'approved' && end !== null && end < now;
    return { ...c, isExpired, daysToExpiry, effectiveStatus: isExpired ? 'expired' : c.status };
}

async function notifyRoles(roles, title, message, link) {
    try {
        const users = await prisma.user.findMany({
            where: { role: { in: roles }, status: 'Active' }, select: { id: true }
        });
        if (!users.length) return;
        await prisma.notification.createMany({
            data: users.map(u => ({ userId: u.id, type: 'contract', title, message, link: link || null }))
        });
    } catch (e) { console.error('⚠️ Contract notify error:', e.message); }
}

async function notifyUser(userId, title, message, link) {
    if (!userId) return;
    try {
        await prisma.notification.create({ data: { userId, type: 'contract', title, message, link: link || null } });
    } catch (e) { console.error('⚠️ Contract notify error:', e.message); }
}

async function nextContractId() {
    const year = new Date().getFullYear();
    const count = await prisma.contract.count({ where: { contractId: { startsWith: `CTR-${year}-` } } });
    return `CTR-${year}-${String(count + 1).padStart(4, '0')}`;
}

// Hamisha status + andika historia kwa pamoja (transaction)
async function transition(req, { from, to, action, data = {}, note = null, validate }) {
    const id = parseInt(req.params.id);
    const c = await prisma.contract.findUnique({ where: { id } });
    if (!c) throw new HttpError(404, 'Contract not found.');
    if (!from.includes(c.status)) {
        throw new HttpError(400, `Action not allowed while the contract is "${c.status}".`);
    }
    if (validate) validate(c);
    const a = actor(req);
    const [updated] = await prisma.$transaction([
        prisma.contract.update({ where: { id }, data: { status: to, ...data }, select: LIGHT_SELECT }),
        prisma.contractEvent.create({
            data: {
                contractId: id, action, fromStatus: c.status, toStatus: to,
                actorId: a.id, actorName: a.name, actorRole: a.role, note
            }
        })
    ]);
    return { before: c, after: decorate(updated) };
}

const handle = (fn) => async (req, res) => {
    try { await fn(req, res); }
    catch (err) {
        if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
        console.error('❌ Contract error:', err);
        res.status(500).json({ error: 'Contract operation failed: ' + err.message });
    }
};

// ================================================================
// LIST   GET /api/contracts?status=a,b&category=&q=
// ================================================================
const listContracts = handle(async (req, res) => {
    const { status, category, q } = req.query;
    const where = {};
    if (status) where.status = { in: String(status).split(',') };
    if (category) where.category = category;
    if (q) {
        where.OR = [
            { party: { contains: q, mode: 'insensitive' } },
            { contractId: { contains: q, mode: 'insensitive' } }
        ];
    }
    // Sales anaona maombi yake mwenyewe + yaliyoidhinishwa tu
    if (req.user.role === 'Sales') {
        const mine = { OR: [{ requestedBy: actor(req).id }, { status: 'approved' }] };
        where.AND = [mine];
    }
    const rows = await prisma.contract.findMany({
        where, select: LIGHT_SELECT, orderBy: { updatedAt: 'desc' }
    });
    res.json(rows.map(decorate));
});

// ================================================================
// USABLE (kwa Sales dropdown)   GET /api/contracts/usable?party=
// ================================================================
const listUsableContracts = handle(async (req, res) => {
    const where = { status: 'approved', OR: [{ endDate: null }, { endDate: { gte: new Date() } }] };
    if (req.query.party) where.party = { contains: req.query.party, mode: 'insensitive' };
    const rows = await prisma.contract.findMany({
        where, select: LIGHT_SELECT, orderBy: { ceoApprovedAt: 'desc' }
    });
    res.json(rows.map(decorate));
});

// ================================================================
// OVERVIEW   GET /api/contracts/overview
// ================================================================
const getOverview = handle(async (req, res) => {
    const rows = await prisma.contract.findMany({
        select: {
            id: true, contractId: true, party: true, type: true, category: true, value: true,
            status: true, riskLevel: true, endDate: true, requestedAt: true, updatedAt: true,
            reviewedAt: true, returnedTo: true, sentToManagerAt: true, managerVerifiedAt: true
        }
    });
    const now = Date.now();
    const DAY = 86400000;
    const by = {};
    let approvedValue = 0, expired = 0, returned = 0;
    const expiring = [], waiting = [], risk = { low: 0, medium: 0, high: 0, unrated: 0 };
    const reviewDays = [];

    for (const c of rows) {
        by[c.status] = (by[c.status] || 0) + 1;
        const end = c.endDate ? new Date(c.endDate).getTime() : null;
        if (c.status === 'approved') {
            if (end !== null && end < now) expired++;
            else {
                approvedValue += Number(c.value || 0);
                if (end !== null && end - now <= 30 * DAY) {
                    expiring.push({ ...c, daysToExpiry: Math.ceil((end - now) / DAY) });
                }
            }
        }
        if (['pending-review', 'in-review'].includes(c.status)) {
            waiting.push({ ...c, waitingDays: Math.floor((now - new Date(c.updatedAt).getTime()) / DAY) });
            risk[c.riskLevel || 'unrated']++;
        }
        if (c.status === 'in-review' && c.returnedTo === 'lawyer') returned++;
        if (c.reviewedAt) reviewDays.push((new Date(c.reviewedAt) - new Date(c.requestedAt)) / DAY);
    }
    expiring.sort((a, b) => a.daysToExpiry - b.daysToExpiry);
    waiting.sort((a, b) => b.waitingDays - a.waitingDays);

    const events = await prisma.contractEvent.findMany({
        take: 12, orderBy: { createdAt: 'desc' },
        include: { contract: { select: { contractId: true, party: true } } }
    });

    res.json({
        total: rows.length,
        counts: {
            awaitingReview: (by['pending-review'] || 0) + (by['in-review'] || 0),
            newRequests: by['pending-review'] || 0,
            returnedToMe: returned,
            pendingManager: by['pending-manager'] || 0,
            pendingCeo: by['pending-ceo'] || 0,
            approved: (by['approved'] || 0) - expired,
            expired,
            changesRequested: by['changes-requested'] || 0,
            rejected: by['rejected'] || 0,
            expiringSoon: expiring.length
        },
        approvedValue,
        avgReviewDays: reviewDays.length ? +(reviewDays.reduce((a, b) => a + b, 0) / reviewDays.length).toFixed(1) : null,
        risk,
        waiting: waiting.slice(0, 6),
        expiring: expiring.slice(0, 6),
        recentEvents: events.map(e => ({
            id: e.id, action: e.action, toStatus: e.toStatus, actorName: e.actorName,
            actorRole: e.actorRole, note: e.note, createdAt: e.createdAt,
            contractId: e.contract.contractId, party: e.contract.party
        }))
    });
});

// ================================================================
// GET ONE (na historia + attachments)   GET /api/contracts/:id
// ================================================================
const getContract = handle(async (req, res) => {
    const c = await prisma.contract.findUnique({
        where: { id: parseInt(req.params.id) },
        include: {
            events: { orderBy: { createdAt: 'asc' } },
            orders: { select: { id: true, orderId: true, customerName: true, totalAmount: true, status: true } }
        }
    });
    if (!c) throw new HttpError(404, 'Contract not found.');
    if (req.user.role === 'Sales' && c.status !== 'approved' && c.requestedBy !== actor(req).id) {
        throw new HttpError(403, 'Huna ruhusa ya kuona mkataba huu.');
    }
    res.json(decorate(c));
});

// ================================================================
// CREATE   POST /api/contracts   (Sales | Lawyer | SuperAdmin)
// ================================================================
const createContract = handle(async (req, res) => {
    const b = req.body;
    if (!clean(b.type) || !clean(b.party)) throw new HttpError(400, 'Contract type and party name are required.');
    const value = toNum(b.value);
    if (value !== null && value < 0) throw new HttpError(400, 'Value cannot be negative.');
    const start = toDate(b.startDate), end = toDate(b.endDate);
    if (start && end && end < start) throw new HttpError(400, 'End date must be after start date.');

    const attachments = Array.isArray(b.attachments) ? b.attachments : null;
    const a = actor(req);
    const fromLawyer = ['Lawyer', 'SuperAdmin'].includes(a.role);
    const status = fromLawyer ? 'in-review' : 'pending-review';

    let contract, attempt = 0;
    while (!contract) {
        try {
            contract = await prisma.contract.create({
                data: {
                    contractId: await nextContractId(),
                    type: clean(b.type), category: b.category || 'supply', party: clean(b.party),
                    customerPhone: clean(b.customerPhone) || null, customerEmail: clean(b.customerEmail) || null,
                    value, creditLimit: toNum(b.creditLimit),
                    paymentTermsDays: b.paymentTermsDays ? parseInt(b.paymentTermsDays) : null,
                    startDate: start, endDate: end, details: clean(b.details) || null,
                    status, requestedBy: a.id, requestedByName: a.name,
                    attachments, attachmentCount: attachments ? attachments.length : 0
                },
                select: LIGHT_SELECT
            });
        } catch (e) {
            if (e.code === 'P2002' && ++attempt < 4) continue; // contractId collision
            throw e;
        }
    }
    await prisma.contractEvent.create({
        data: {
            contractId: contract.id, action: fromLawyer ? 'created' : 'requested', toStatus: status,
            actorId: a.id, actorName: a.name, actorRole: a.role,
            note: fromLawyer ? 'Contract drafted by Legal.' : 'Contract submitted for legal review.'
        }
    });
    if (!fromLawyer) {
        await notifyRoles(['Lawyer'], '📄 New contract for review',
            `${contract.contractId} — ${contract.party} imewasilishwa na ${a.name}.`, 'lawyer-dashboard.html');
    }
    res.status(201).json(decorate(contract));
});

// ================================================================
// UPDATE (kabla haijaenda kwa Manager)   PUT /api/contracts/:id
// ================================================================
const updateContract = handle(async (req, res) => {
    const id = parseInt(req.params.id);
    const c = await prisma.contract.findUnique({ where: { id }, select: { status: true, requestedBy: true } });
    if (!c) throw new HttpError(404, 'Contract not found.');
    if (!['pending-review', 'in-review', 'changes-requested'].includes(c.status)) {
        throw new HttpError(400, 'Contract can no longer be edited at this stage.');
    }
    const a = actor(req);
    if (a.role === 'Sales' && c.requestedBy !== a.id) throw new HttpError(403, 'Unaweza kuhariri maombi yako tu.');
    const b = req.body;
    const data = {
        ...(b.type && { type: clean(b.type) }), ...(b.category && { category: b.category }),
        ...(b.party && { party: clean(b.party) }),
        ...(b.customerPhone !== undefined && { customerPhone: clean(b.customerPhone) || null }),
        ...(b.customerEmail !== undefined && { customerEmail: clean(b.customerEmail) || null }),
        ...(b.value !== undefined && { value: toNum(b.value) }),
        ...(b.creditLimit !== undefined && { creditLimit: toNum(b.creditLimit) }),
        ...(b.paymentTermsDays !== undefined && { paymentTermsDays: b.paymentTermsDays ? parseInt(b.paymentTermsDays) : null }),
        ...(b.startDate !== undefined && { startDate: toDate(b.startDate) }),
        ...(b.endDate !== undefined && { endDate: toDate(b.endDate) }),
        ...(b.details !== undefined && { details: clean(b.details) || null }),
        ...(Array.isArray(b.attachments) && { attachments: b.attachments, attachmentCount: b.attachments.length })
    };
    const updated = await prisma.contract.update({ where: { id }, data, select: LIGHT_SELECT });
    res.json(decorate(updated));
});

// ================================================================
// LAWYER — START REVIEW   PUT /api/contracts/:id/start-review
// ================================================================
const startReview = handle(async (req, res) => {
    const a = actor(req);
    const { after } = await transition(req, {
        from: ['pending-review'], to: 'in-review', action: 'review-started',
        data: { reviewedBy: a.id }, note: 'Legal started reviewing the contract.'
    });
    res.json(after);
});

// ================================================================
// LAWYER — SAVE ANALYSIS (draft)   PUT /api/contracts/:id/analysis
// ================================================================
const saveAnalysis = handle(async (req, res) => {
    const id = parseInt(req.params.id);
    const c = await prisma.contract.findUnique({ where: { id }, select: { status: true } });
    if (!c) throw new HttpError(404, 'Contract not found.');
    if (!['pending-review', 'in-review'].includes(c.status)) {
        throw new HttpError(400, 'Analysis can only be edited while the contract is under legal review.');
    }
    const b = req.body;
    if (b.riskLevel && !['low', 'medium', 'high'].includes(b.riskLevel)) throw new HttpError(400, 'Invalid risk level.');
    if (b.recommendation && !['approve', 'approve-with-conditions', 'not-recommended'].includes(b.recommendation)) {
        throw new HttpError(400, 'Invalid recommendation.');
    }
    const a = actor(req);
    const updated = await prisma.contract.update({
        where: { id },
        data: {
            status: 'in-review', reviewedBy: a.id,
            ...(b.riskLevel !== undefined && { riskLevel: b.riskLevel || null }),
            ...(b.recommendation !== undefined && { recommendation: b.recommendation || null }),
            ...(b.conditions !== undefined && { conditions: clean(b.conditions) || null }),
            ...(b.legalAnalysis !== undefined && { legalAnalysis: clean(b.legalAnalysis) || null }),
            ...(b.checklist !== undefined && { checklist: b.checklist }),
            ...(b.reviewNotes !== undefined && { reviewNotes: clean(b.reviewNotes) || null }),
            ...(b.creditLimit !== undefined && { creditLimit: toNum(b.creditLimit) }),
            ...(b.paymentTermsDays !== undefined && { paymentTermsDays: b.paymentTermsDays ? parseInt(b.paymentTermsDays) : null })
        },
        select: LIGHT_SELECT
    });
    res.json(decorate(updated));
});

// ================================================================
// LAWYER — SEND TO MANAGER   PUT /api/contracts/:id/send-to-manager
// ================================================================
const sendToManager = handle(async (req, res) => {
    const a = actor(req);
    const { after } = await transition(req, {
        from: ['in-review'], to: 'pending-manager', action: 'sent-to-manager',
        data: { sentToManagerAt: new Date(), reviewedAt: new Date(), reviewedBy: a.id, returnedTo: null, returnReason: null },
        note: req.body?.note || null,
        validate: (c) => {
            if (!c.riskLevel) throw new HttpError(400, 'Select a risk level before sending.');
            if (!c.recommendation) throw new HttpError(400, 'Select a legal recommendation before sending.');
            if (!c.legalAnalysis || c.legalAnalysis.trim().length < 30) {
                throw new HttpError(400, 'Write your legal analysis (at least 30 characters) before sending.');
            }
            if (c.recommendation === 'approve-with-conditions' && !(c.conditions || '').trim()) {
                throw new HttpError(400, 'List the conditions for "approve with conditions".');
            }
        }
    });
    await notifyRoles(['Manager'], '⚖️ Contract awaiting verification',
        `${after.contractId} — ${after.party} (risk: ${after.riskLevel}) imechambuliwa na Legal.`, 'manager-dashboard.html');
    res.json(after);
});

// ================================================================
// LAWYER — RETURN TO SALES   PUT /api/contracts/:id/return-to-sales
// ================================================================
const returnToSales = handle(async (req, res) => {
    const reason = clean(req.body?.reason);
    if (!reason || reason.length < 10) throw new HttpError(400, 'Give a clear reason (at least 10 characters).');
    const a = actor(req);
    const { before, after } = await transition(req, {
        from: ['pending-review', 'in-review'], to: 'changes-requested', action: 'returned-to-sales',
        data: { returnedAt: new Date(), returnedBy: a.name, returnedTo: 'sales', returnReason: reason }, note: reason
    });
    await notifyUser(before.requestedBy, '↩️ Contract needs changes',
        `${after.contractId} — ${after.party}: ${reason}`, 'sales-dashboard.html');
    res.json(after);
});

// ================================================================
// SALES — RESUBMIT   PUT /api/contracts/:id/resubmit
// ================================================================
const resubmit = handle(async (req, res) => {
    const a = actor(req);
    const { after } = await transition(req, {
        from: ['changes-requested'], to: 'pending-review', action: 'resubmitted',
        data: { returnedTo: null }, note: req.body?.note || 'Resubmitted after changes.',
        validate: (c) => {
            if (a.role === 'Sales' && c.requestedBy !== a.id) throw new HttpError(403, 'Unaweza kutuma upya maombi yako tu.');
        }
    });
    await notifyRoles(['Lawyer'], '📄 Contract resubmitted', `${after.contractId} — ${after.party} imetumwa upya.`, 'lawyer-dashboard.html');
    res.json(after);
});

// ================================================================
// MANAGER   PUT /api/contracts/:id/manager-decision  { decision: verify|return, notes }
// ================================================================
const managerDecision = handle(async (req, res) => {
    const { decision } = req.body;
    const notes = clean(req.body.notes);
    const a = actor(req);
    if (decision === 'verify') {
        const { after } = await transition(req, {
            from: ['pending-manager'], to: 'pending-ceo', action: 'manager-verified',
            data: { managerVerifiedAt: new Date(), managerVerifiedBy: a.id, managerNotes: notes || null }, note: notes
        });
        await notifyRoles(['CEO'], '✍️ Contract awaiting final approval',
            `${after.contractId} — ${after.party} imehakikiwa na Manager.`, 'ceo-dashboard.html');
        return res.json(after);
    }
    if (decision === 'return') {
        if (!notes) throw new HttpError(400, 'Provide a reason for returning the contract to Legal.');
        const { after } = await transition(req, {
            from: ['pending-manager'], to: 'in-review', action: 'manager-returned',
            data: { returnedAt: new Date(), returnedBy: a.name, returnedTo: 'lawyer', returnReason: notes, managerNotes: notes }, note: notes
        });
        await notifyRoles(['Lawyer'], '↩️ Manager returned a contract', `${after.contractId} — ${after.party}: ${notes}`, 'lawyer-dashboard.html');
        return res.json(after);
    }
    throw new HttpError(400, 'Decision must be "verify" or "return".');
});

// ================================================================
// CEO   PUT /api/contracts/:id/ceo-decision  { decision: approve|return|reject, notes }
// ================================================================
const ceoDecision = handle(async (req, res) => {
    const { decision } = req.body;
    const notes = clean(req.body.notes);
    const a = actor(req);
    if (decision === 'approve') {
        const { before, after } = await transition(req, {
            from: ['pending-ceo'], to: 'approved', action: 'ceo-approved',
            data: { ceoApprovedAt: new Date(), ceoApprovedBy: a.id, ceoNotes: notes || null, signedAt: new Date(), signedBy: a.id }, note: notes
        });
        await notifyRoles(['Sales', 'Lawyer'], '✅ Contract approved',
            `${after.contractId} — ${after.party} imeidhinishwa na CEO. Sasa inaweza kutumika kwa oda za post-paid.`, 'sales-dashboard.html');
        await notifyUser(before.requestedBy, '✅ Contract approved', `${after.contractId} — ${after.party} imeidhinishwa.`, 'sales-dashboard.html');
        return res.json(after);
    }
    if (decision === 'return') {
        if (!notes) throw new HttpError(400, 'Provide a reason for returning the contract to Legal.');
        const { after } = await transition(req, {
            from: ['pending-ceo'], to: 'in-review', action: 'ceo-returned',
            data: { returnedAt: new Date(), returnedBy: a.name, returnedTo: 'lawyer', returnReason: notes, ceoNotes: notes }, note: notes
        });
        await notifyRoles(['Lawyer'], '↩️ CEO returned a contract', `${after.contractId} — ${after.party}: ${notes}`, 'lawyer-dashboard.html');
        return res.json(after);
    }
    if (decision === 'reject') {
        if (!notes) throw new HttpError(400, 'Provide a reason for rejecting the contract.');
        const { before, after } = await transition(req, {
            from: ['pending-ceo'], to: 'rejected', action: 'ceo-rejected',
            data: { returnedAt: new Date(), returnedBy: a.name, returnReason: notes, ceoNotes: notes }, note: notes
        });
        await notifyUser(before.requestedBy, '❌ Contract rejected', `${after.contractId} — ${after.party}: ${notes}`, 'sales-dashboard.html');
        await notifyRoles(['Lawyer'], '❌ Contract rejected', `${after.contractId} — ${after.party}: ${notes}`, 'lawyer-dashboard.html');
        return res.json(after);
    }
    throw new HttpError(400, 'Decision must be "approve", "return" or "reject".');
});

// ================================================================
// Je, mkataba unafaa kuambatishwa kwenye oda ya post-paid?
// Tumia pia ndani ya order.controller (setup-payment / postpaid approve)
// ================================================================
async function assertContractUsable(contractId, order) {
    const c = await prisma.contract.findUnique({
        where: { id: parseInt(contractId) },
        select: { id: true, contractId: true, party: true, status: true, endDate: true, startDate: true, creditLimit: true }
    });
    if (!c) throw new HttpError(404, 'Contract not found.');
    if (c.status !== 'approved') throw new HttpError(400, `Contract ${c.contractId} is not approved yet (status: ${c.status}).`);
    if (c.endDate && new Date(c.endDate) < new Date()) throw new HttpError(400, `Contract ${c.contractId} has expired.`);
    if (c.startDate && new Date(c.startDate) > new Date()) throw new HttpError(400, `Contract ${c.contractId} has not started yet.`);
    if (order && c.creditLimit && Number(order.totalAmount) > Number(c.creditLimit)) {
        throw new HttpError(400,
            `Order total (TSh ${Number(order.totalAmount).toLocaleString()}) exceeds the contract credit limit (TSh ${Number(c.creditLimit).toLocaleString()}).`);
    }
    return c;
}

// ================================================================
// SALES — LINK TO ORDER   PUT /api/contracts/:id/link-order  { orderId }
// ================================================================
const linkToOrder = handle(async (req, res) => {
    const ref = String(req.body.orderId || '').trim();
    if (!ref) throw new HttpError(400, 'orderId is required.');
    const order = await prisma.order.findFirst({
        where: { OR: [{ orderId: ref }, ...(/^\d+$/.test(ref) ? [{ id: parseInt(ref) }] : [])] },
        select: { id: true, orderId: true, totalAmount: true, customerName: true }
    });
    if (!order) throw new HttpError(404, 'Order not found.');
    const c = await assertContractUsable(req.params.id, order);
    const a = actor(req);
    await prisma.$transaction([
        prisma.order.update({ where: { id: order.id }, data: { contractId: c.id } }),
        prisma.contractEvent.create({
            data: {
                contractId: c.id, action: 'linked-to-order', actorId: a.id, actorName: a.name, actorRole: a.role,
                note: `Attached to order ${order.orderId} (post-paid).`
            }
        })
    ]);
    res.json({ message: `Contract ${c.contractId} attached to order ${order.orderId}.`, contractId: c.contractId, orderId: order.orderId });
});

module.exports = {
    listContracts, listUsableContracts, getOverview, getContract, createContract, updateContract,
    startReview, saveAnalysis, sendToManager, returnToSales, resubmit,
    managerDecision, ceoDecision, linkToOrder, assertContractUsable
};