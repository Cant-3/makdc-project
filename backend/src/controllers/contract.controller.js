// ================================================================
// MAK DC INVESTMENT — CONTRACT CONTROLLER
// Workflow (oda ya POST-PAID):
//   FINANCE anaandaa mkataba -> LAWYER -> MANAGER -> CEO -> rudi FINANCE
//   -> Finance anaendelea na taratibu + kuruhusu oda -> SALES anajulishwa
//   Reject / Request changes -> Finance EDIT -> RESUBMIT (revision +1)
// ================================================================
const { prisma } = require('../config/database');
const emailSvc = require('../services/email.service');
const ORDER_FK = 'contractId';

class HttpError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

const LIGHT_FIELDS = [
    'id', 'contractId', 'revision', 'type', 'category', 'party', 'customerPhone', 'customerEmail',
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

async function findOrder(ref) {
    const o = await prisma.order.findFirst({
        where: { OR: [{ orderId: ref }, ...(/^\d+$/.test(ref) ? [{ id: parseInt(ref) }] : [])] },
        select: {
            id: true, orderId: true, customerName: true, totalAmount: true, grandTotal: true, status: true,
            createdBy: true, reviewedBySales: true, [ORDER_FK]: true
        }
    });
    return o ? { ...o, contractId: o[ORDER_FK] } : null;   // contractId = id ya mkataba (ya ndani ya controller hii)
}

async function notifyFinance(requestedBy, title, message) {
    await notifyRoles(['Finance'], title, message, 'finance-dashboard.html');
    // mwombaji pia (hata kama si Finance Active role-list)
    await notifyUser(requestedBy, title, message, 'finance-dashboard.html');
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
    const rows = await prisma.contract.findMany({
        where, orderBy: { updatedAt: 'desc' },
        select: { ...LIGHT_SELECT, orders: { select: { id: true, orderId: true, customerName: true, totalAmount: true, status: true } } }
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
    res.json(decorate(c));
});

// ================================================================
// CREATE   POST /api/contracts   (Finance | SuperAdmin)
// Lazima iwe na oda ya post-paid (orderId) iliyo "ready-for-finance"
// ================================================================
const createContract = handle(async (req, res) => {
    const b = req.body;
    if (!clean(b.type) || !clean(b.party)) throw new HttpError(400, 'Contract type and party name are required.');
    const ref = String(b.orderId || '').trim();
    if (!ref) throw new HttpError(400, 'orderId is required — a contract is prepared for a specific post-paid order.');

    const order = await findOrder(ref);
    if (!order) throw new HttpError(404, 'Order not found.');
    if (order.status !== 'ready-for-finance') {
        throw new HttpError(400, `Order ${order.orderId} is "${order.status}" — contract can only be prepared while it is ready for Finance.`);
    }
    if (order.contractId) {
        const existing = await prisma.contract.findUnique({ where: { id: order.contractId }, select: { contractId: true, status: true, endDate: true } });
        const expired = existing && existing.status === 'approved' && existing.endDate && new Date(existing.endDate) < new Date();
        if (existing && !expired && !['rejected', 'cancelled'].includes(existing.status)) {
            throw new HttpError(400, `Order ${order.orderId} already has contract ${existing.contractId} (${existing.status}).`);
        }
    }
    const value = toNum(b.value);
    if (value !== null && value < 0) throw new HttpError(400, 'Value cannot be negative.');
    const credit = toNum(b.creditLimit);
    if (credit !== null && credit < Number(order.totalAmount)) {
        throw new HttpError(400, 'Credit limit cannot be lower than the order total.');
    }
    const start = toDate(b.startDate), end = toDate(b.endDate);
    if (start && end && end < start) throw new HttpError(400, 'End date must be after start date.');

    const attachments = Array.isArray(b.attachments) ? b.attachments : null;
    const a = actor(req);

    let contract, attempt = 0;
    while (!contract) {
        try {
            contract = await prisma.contract.create({
                data: {
                    contractId: await nextContractId(),
                    type: clean(b.type), category: b.category || 'postpaid', party: clean(b.party),
                    customerPhone: clean(b.customerPhone) || null, customerEmail: clean(b.customerEmail) || null,
                    value, creditLimit: credit,
                    paymentTermsDays: b.paymentTermsDays ? parseInt(b.paymentTermsDays) : null,
                    startDate: start, endDate: end, details: clean(b.details) || null,
                    status: 'pending-review', requestedBy: a.id, requestedByName: a.name,
                    attachments, attachmentCount: attachments ? attachments.length : 0
                },
                select: LIGHT_SELECT
            });
        } catch (e) {
            if (e.code === 'P2002' && ++attempt < 4) continue; // contractId collision
            throw e;
        }
    }
    await prisma.$transaction([
        prisma.order.update({ where: { id: order.id }, data: { [ORDER_FK]: contract.id } }),
        prisma.contractEvent.create({
            data: {
                contractId: contract.id, action: 'requested', toStatus: 'pending-review',
                actorId: a.id, actorName: a.name, actorRole: a.role,
                note: `Contract prepared for post-paid order ${order.orderId}.`
            }
        })
    ]);
    await notifyRoles(['Lawyer'], '📄 New contract for review',
        `${contract.contractId} — ${contract.party} (oda ${order.orderId}) imewasilishwa na ${a.name} (Finance).`, 'lawyer-dashboard.html');
    res.status(201).json(decorate(contract));
    emailSvc.sendLegalContractReviewAlert(contract).catch(e => console.error('Email Error (Lawyer Contract):', e.message));

});

// ================================================================
// EDIT (Finance)   PUT /api/contracts/:id
// Inaruhusiwa tu: pending-review (Lawyer hajaanza) | changes-requested | rejected
// ================================================================
const FIELD_LABELS = {
    type: 'type', party: 'party', customerPhone: 'phone', customerEmail: 'email', value: 'value',
    creditLimit: 'credit limit', paymentTermsDays: 'payment terms', startDate: 'start date',
    endDate: 'end date', details: 'details'
};
const updateContract = handle(async (req, res) => {
    const id = parseInt(req.params.id);
    const c = await prisma.contract.findUnique({ where: { id }, select: { ...LIGHT_SELECT, orders: { select: { totalAmount: true } } } });
    if (!c) throw new HttpError(404, 'Contract not found.');
    if (!['pending-review', 'changes-requested', 'rejected'].includes(c.status)) {
        throw new HttpError(400, 'Contract can only be edited before legal review starts, or after it was returned/rejected.');
    }
    const b = req.body;
    const next = {
        ...(b.type && { type: clean(b.type) }), ...(b.party && { party: clean(b.party) }),
        ...(b.customerPhone !== undefined && { customerPhone: clean(b.customerPhone) || null }),
        ...(b.customerEmail !== undefined && { customerEmail: clean(b.customerEmail) || null }),
        ...(b.value !== undefined && { value: toNum(b.value) }),
        ...(b.creditLimit !== undefined && { creditLimit: toNum(b.creditLimit) }),
        ...(b.paymentTermsDays !== undefined && { paymentTermsDays: b.paymentTermsDays ? parseInt(b.paymentTermsDays) : null }),
        ...(b.startDate !== undefined && { startDate: toDate(b.startDate) }),
        ...(b.endDate !== undefined && { endDate: toDate(b.endDate) }),
        ...(b.details !== undefined && { details: clean(b.details) || null })
    };
    const total = c.orders[0] ? Number(c.orders[0].totalAmount) : null;
    if (next.creditLimit !== undefined && next.creditLimit !== null && total !== null && next.creditLimit < total) {
        throw new HttpError(400, 'Credit limit cannot be lower than the order total.');
    }
    const s = next.startDate !== undefined ? next.startDate : c.startDate;
    const e = next.endDate !== undefined ? next.endDate : c.endDate;
    if (s && e && new Date(e) < new Date(s)) throw new HttpError(400, 'End date must be after start date.');

    const same = (x, y) => String(x instanceof Date ? x.toISOString() : x ?? '') === String(y instanceof Date ? y.toISOString() : y ?? '');
    const changed = Object.keys(next).filter(k => !same(next[k], c[k])).map(k => FIELD_LABELS[k] || k);
    if (Array.isArray(b.attachments)) {
        next.attachments = b.attachments; next.attachmentCount = b.attachments.length;
        changed.push('documents');
    }
    if (!changed.length) return res.json(decorate(c));

    const a = actor(req);
    const [updated] = await prisma.$transaction([
        prisma.contract.update({ where: { id }, data: next, select: LIGHT_SELECT }),
        prisma.contractEvent.create({
            data: {
                contractId: id, action: 'edited', fromStatus: c.status, toStatus: c.status,
                actorId: a.id, actorName: a.name, actorRole: a.role, note: 'Edited: ' + changed.join(', ')
            }
        })
    ]);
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
    emailSvc.sendContractToManagerAlert(after).catch(e => console.error('Email Error (Manager Contract):', e.message));

});

// ================================================================
// REVIEWERS (Lawyer | Manager | CEO) — REQUEST CHANGES / REJECT
//   PUT /api/contracts/:id/request-changes  { reason }  -> changes-requested (Finance ahariri + resubmit)
//   PUT /api/contracts/:id/reject           { reason }  -> rejected (Finance anaweza kuhariri + resubmit, au cancel)
// Hatua ya sasa ya mkataba ndiyo inaamua nani anaruhusiwa.
// ================================================================
const STAGE_ROLE = { 'pending-review': 'Lawyer', 'in-review': 'Lawyer', 'pending-manager': 'Manager', 'pending-ceo': 'CEO' };
const REVIEW_STAGES = Object.keys(STAGE_ROLE);

function reviewerDecision(kind) {
    const isReject = kind === 'reject';
    return handle(async (req, res) => {
        const reason = clean(req.body?.reason);
        if (!reason || reason.length < 10) throw new HttpError(400, 'Give a clear reason (at least 10 characters).');
        const a = actor(req);
        const { before, after } = await transition(req, {
            from: REVIEW_STAGES, to: isReject ? 'rejected' : 'changes-requested',
            action: isReject ? 'rejected' : 'changes-requested',
            data: {
                returnedAt: new Date(), returnedBy: `${a.name} (${a.role})`, returnedTo: 'finance', returnReason: reason,
                sentToManagerAt: null, managerVerifiedAt: null, managerVerifiedBy: null
            },
            note: reason,
            validate: (c) => {
                if (a.role !== 'SuperAdmin' && STAGE_ROLE[c.status] !== a.role) {
                    throw new HttpError(403, `Hatua hii iko kwa ${STAGE_ROLE[c.status]}, si kwako.`);
                }
            }
        });
        await notifyFinance(before.requestedBy,
            isReject ? '❌ Contract rejected' : '↩️ Contract needs changes',
            `${after.contractId} — ${after.party}: ${reason}. Hariri mkataba kisha uutume upya (resubmit).`);
        res.json(after);
    });
}
const requestChanges = reviewerDecision('changes');
const rejectContract = reviewerDecision('reject');

// ================================================================
// FINANCE — RESUBMIT   PUT /api/contracts/:id/resubmit  { note }
// Kutoka changes-requested au rejected -> pending-review (revision + 1)
// ================================================================
const resubmit = handle(async (req, res) => {
    const note = clean(req.body?.note);
    if (!note || note.length < 5) throw new HttpError(400, 'Eleza kwa ufupi nini kimebadilishwa (at least 5 characters).');
    const a = actor(req);
    const { before, after } = await transition(req, {
        from: ['changes-requested', 'rejected'], to: 'pending-review', action: 'resubmitted',
        data: {
            revision: { increment: 1 }, returnedTo: null, returnedAt: null, returnedBy: null, returnReason: null,
            sentToManagerAt: null, managerVerifiedAt: null, managerVerifiedBy: null, managerNotes: null,
            ceoApprovedAt: null, ceoApprovedBy: null, ceoNotes: null, reviewedAt: null
        },
        note
    });
    await notifyRoles(['Lawyer'], '📄 Contract resubmitted',
        `${after.contractId} — ${after.party} imetumwa upya na ${a.name} (revision ${before.revision + 1}): ${note}`, 'lawyer-dashboard.html');
    res.json({ ...after, revision: before.revision + 1 });
    emailSvc.sendLegalContractReviewAlert(after).catch(e => console.error('Email Error (Lawyer Resubmit):', e.message));

});

// ================================================================
// FINANCE — CANCEL   PUT /api/contracts/:id/cancel  { reason }
// ================================================================
const cancelContract = handle(async (req, res) => {
    const reason = clean(req.body?.reason) || null;
    const { after } = await transition(req, {
        from: ['pending-review', 'changes-requested', 'rejected'], to: 'cancelled', action: 'cancelled',
        note: reason, data: {}
    });
    await prisma.order.updateMany({ where: { [ORDER_FK]: after.id }, data: { [ORDER_FK]: null } });
    res.json(after);
});

// ================================================================
// MANAGER   PUT /api/contracts/:id/manager-decision  { decision: verify|return, notes }
//   (kwa "request changes" / "reject" tumia endpoints za juu)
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
        emailSvc.sendContractToCEOAlert(after).catch(e => console.error('Email Error (CEO Contract):', e.message));
    }
    throw new HttpError(400, 'Decision must be "verify" or "return".');
});

// ================================================================
// CEO   PUT /api/contracts/:id/ceo-decision  { decision: approve|return, notes }
// Baada ya approve -> FINANCE anajulishwa (Sales bado hajulishwi)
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
        await notifyFinance(before.requestedBy, '✅ Contract approved by CEO',
            `${after.contractId} — ${after.party} imeidhinishwa. Endelea na taratibu za oda (Setup Payment → Postpaid).`);
        await notifyRoles(['Lawyer'], '✅ Contract approved', `${after.contractId} — ${after.party} imeidhinishwa na CEO.`, 'lawyer-dashboard.html');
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
        if (process.env.FINANCE_EMAIL) {
        emailSvc.sendPaymentApprovedAlert({
            reference: after.contractId,
            vendor: after.party,
            amount: after.value || 0
        }
).catch(e => console.error('Email Error (Finance Contract Approved):', e.message));
}

    }
    throw new HttpError(400, 'Decision must be "approve" or "return".');
});

// ================================================================
// Je, mkataba unafaa kutumika kwa oda ya post-paid?
// ================================================================
async function assertContractUsable(contractId, order) {
    const c = await prisma.contract.findUnique({
        where: { id: parseInt(contractId) },
        select: { id: true, contractId: true, party: true, status: true, endDate: true, startDate: true, creditLimit: true, paymentTermsDays: true }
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
// 🔒 GUARD — itumie ndani ya order.controller (setup-payment, paymentType === 'postpaid')
//   const { assertPostpaidContract } = require('./contract.controller');
//   if (paymentType === 'postpaid') {
//       try { await assertPostpaidContract(orderId); }
//       catch (e) { return res.status(e.status || 400).json({ error: e.message }); }
//   }
// ================================================================
async function assertPostpaidContract(orderRef) {
    const order = await findOrder(String(orderRef));
    if (!order) throw new HttpError(404, 'Order not found.');
    if (!order.contractId) throw new HttpError(400, 'Post-paid order needs an approved contract. Prepare one from Finance → Post-paid Contracts.');
    return assertContractUsable(order.contractId, { totalAmount: order.grandTotal ?? order.totalAmount });
}

// ================================================================
// GET BY ORDER   GET /api/contracts/by-order/:orderRef
// (Finance, Sales, na wengine — Sales anaona hali ya mkataba wa oda tu)
// ================================================================
const getByOrder = handle(async (req, res) => {
    const order = await findOrder(String(req.params.orderRef));
    if (!order) throw new HttpError(404, 'Order not found.');
    let contract = null;
    if (order.contractId) {
        contract = decorate(await prisma.contract.findUnique({ where: { id: order.contractId }, select: LIGHT_SELECT }));
    }
    res.json({
        order: { id: order.id, orderId: order.orderId, customerName: order.customerName, totalAmount: order.totalAmount, status: order.status },
        contract,
        canProceed: !!contract && contract.status === 'approved' && !contract.isExpired
    });
});

// ================================================================
// FINANCE — ATTACH EXISTING APPROVED CONTRACT TO ANOTHER ORDER
//   PUT /api/contracts/:id/attach-order  { orderId }
// (mteja mwenye mkataba tayari — hahitaji kuanza upya)
// ================================================================
const attachToOrder = handle(async (req, res) => {
    const ref = String(req.body.orderId || '').trim();
    if (!ref) throw new HttpError(400, 'orderId is required.');
    const order = await findOrder(ref);
    if (!order) throw new HttpError(404, 'Order not found.');
    if (order.status !== 'ready-for-finance') throw new HttpError(400, `Order ${order.orderId} is "${order.status}".`);
    const c = await assertContractUsable(req.params.id, order);
    const a = actor(req);
    await prisma.$transaction([
        prisma.order.update({ where: { id: order.id }, data: { [ORDER_FK]: c.id } }),
        prisma.contractEvent.create({
            data: { contractId: c.id, action: 'linked-to-order', actorId: a.id, actorName: a.name, actorRole: a.role, note: `Existing contract used for order ${order.orderId}.` }
        })
    ]);
    res.json({ message: `Contract ${c.contractId} attached to order ${order.orderId}.`, contractId: c.contractId });
});

// ================================================================
// Inamjulisha SALES kuwa oda ya post-paid iko tayari + inaandika historia.
// Inaitwa na order.controller (releasePostpaidOrder).
// ================================================================
async function announceRelease(order, c, a) {
    await prisma.contractEvent.create({
        data: { contractId: c.id, action: 'order-released', actorId: a.id ?? null, actorName: a.name || null, actorRole: a.role || null,
                note: `Order ${order.orderId} released by Finance (post-paid).` }
    });
    const msg = `Oda ${order.orderId} (${order.customerName || '—'}) imekamilisha taratibu za post-paid (mkataba ${c.contractId}) na iko tayari kuendelea.`;
    await notifyRoles(['Sales'], '📦 Post-paid order ready', msg, 'sales-dashboard.html');
    const targets = new Set([order.createdBy, order.reviewedBySales].filter(Boolean));
    for (const uid of targets) await notifyUser(uid, '📦 Post-paid order ready', msg, 'sales-dashboard.html');
}

// ================================================================
// FINANCE — RELEASE (njia ya moja kwa moja)   PUT /api/contracts/:id/release-order  { orderId }
// Kawaida Finance anatumia PUT /api/orders/:orderId/release-postpaid (inafanya yote kwa pamoja).
// ================================================================
const releaseOrder = handle(async (req, res) => {
    const ref = String(req.body.orderId || '').trim();
    if (!ref) throw new HttpError(400, 'orderId is required.');
    const order = await findOrder(ref);
    if (!order) throw new HttpError(404, 'Order not found.');
    if (order.contractId !== parseInt(req.params.id)) throw new HttpError(400, 'This contract is not attached to that order.');
    const c = await assertContractUsable(req.params.id, null);
    await announceRelease(order, c, actor(req));
    res.json({ message: 'Sales has been notified.', contractId: c.contractId, orderId: order.orderId });
});

module.exports = {
    listContracts, listUsableContracts, getOverview, getContract, getByOrder, createContract, updateContract,
    startReview, saveAnalysis, sendToManager, requestChanges, rejectContract, resubmit, cancelContract,
    managerDecision, ceoDecision, attachToOrder, releaseOrder, announceRelease, assertContractUsable, assertPostpaidContract
};