const { prisma } = require('../config/database');

const FILE_LIMIT = 8 * 1024 * 1024;
const allowedTypes = new Set([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

const contractSummarySelect = {
    id: true,
    contractId: true,
    type: true,
    party: true,
    value: true,
    startDate: true,
    endDate: true,
    details: true,
    status: true,
    reviewNotes: true,
    reviewedBy: true,
    reviewedAt: true,
    signedBy: true,
    signedAt: true,
    submittedBy: true,
    documentName: true,
    documentType: true,
    managerNotes: true,
    managerReviewedBy: true,
    managerReviewedAt: true,
    ceoNotes: true,
    ceoReviewedBy: true,
    ceoReviewedAt: true,
    createdAt: true,
    updatedAt: true,
    reviews: {
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { fullName: true, role: true } } }
    },
    orders: { select: { orderId: true, customerName: true, paymentType: true } }
};

function publicContract(contract) {
    if (!contract) return contract;
    const { documentData, ...safeContract } = contract;
    return { ...safeContract, hasDocument: Boolean(documentData || contract.documentName) };
}

async function notifyRole(tx, role, type, title, message, link) {
    const users = await tx.user.findMany({ where: { role, status: 'Active' }, select: { id: true } });
    if (!users.length) return;
    await tx.notification.createMany({
        data: users.map(user => ({ userId: user.id, type, title, message, link }))
    });
}

async function listContracts(req, res) {
    try {
        const contracts = await prisma.contract.findMany({
            select: contractSummarySelect,
            orderBy: { updatedAt: 'desc' }
        });
        res.json(contracts.map(publicContract));
    } catch (err) {
        console.error('List contracts error:', err);
        res.status(500).json({ error: 'Failed to fetch contracts.' });
    }
}

async function createContract(req, res) {
    try {
        const {
            type, party, value, startDate, endDate, details,
            documentName, documentType, documentData, orderId
        } = req.body;

        if (typeof type !== 'string' || !type.trim() ||
            typeof party !== 'string' || !party.trim() ||
            typeof details !== 'string' || !details.trim()) {
            return res.status(400).json({ error: 'Aina ya mkataba, mteja na maelezo vinahitajika.' });
        }
        if (typeof documentName !== 'string' || !documentName ||
            !allowedTypes.has(documentType) || typeof documentData !== 'string') {
            return res.status(400).json({ error: 'Ambatisha mkataba wa PDF au Word.' });
        }
        const match = documentData.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
        if (!match || match[1] !== documentType || Buffer.byteLength(match[2], 'base64') > FILE_LIMIT) {
            return res.status(400).json({ error: 'Faili halisomeki au limezidi 8 MB.' });
        }
        if (value !== '' && value !== null && value !== undefined && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
            return res.status(400).json({ error: 'Thamani ya mkataba si sahihi.' });
        }
        if (startDate && Number.isNaN(Date.parse(startDate)) || endDate && Number.isNaN(Date.parse(endDate))) {
            return res.status(400).json({ error: 'Tarehe ya mkataba si sahihi.' });
        }
        if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
            return res.status(400).json({ error: 'Tarehe ya mwisho haiwezi kuwa kabla ya tarehe ya kuanza.' });
        }

        if (!orderId || !['Finance', 'SuperAdmin'].includes(req.user.role)) {
            return res.status(400).json({ error: 'Mkataba lazima uambatishwe na Finance kwenye order husika.' });
        }
        const order = await prisma.order.findUnique({ where: { orderId } });
        if (!order) return res.status(404).json({ error: 'Order haijapatikana.' });
        if (order.status !== 'ready-for-finance' || order.contractRecordId) {
            return res.status(409).json({ error: 'Order hii haipo tayari kuanzisha ukaguzi wa mkataba.' });
        }
        if ((order.customerName || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase() !==
            party.trim().replace(/\s+/g, ' ').toLocaleLowerCase()) {
            return res.status(400).json({ error: 'Mhusika wa mkataba lazima alingane na mteja wa order.' });
        }

        const contractId = `CTR-${new Date().getFullYear()}-${Date.now()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
        const contract = await prisma.$transaction(async tx => {
            const created = await tx.contract.create({
                data: {
                    contractId,
                    type: type.trim(),
                    party: party.trim().replace(/\s+/g, ' '),
                    value: value === '' || value === null || value === undefined ? Number(order.grandTotal || order.totalAmount) : Number(value),
                    startDate: startDate ? new Date(startDate) : null,
                    endDate: endDate ? new Date(endDate) : null,
                    details: details.trim(),
                    submittedBy: req.user.userId,
                    documentName: documentName.replace(/[\\/\r\n"]/g, '_').slice(0, 180),
                    documentType,
                    documentData,
                    status: 'pending-review',
                    reviews: {
                        create: {
                            actorId: req.user.userId,
                            actorRole: req.user.role,
                            action: 'submitted',
                            comments: `Finance imewasilisha mkataba wa order ${orderId} kwa ukaguzi wa mwanasheria.`
                        }
                    }
                }
            });
            const linked = await tx.order.updateMany({
                where: { orderId, status: 'ready-for-finance', contractRecordId: null },
                data: { contractRecordId: created.id, paymentType: 'postpaid', status: 'awaiting-contract-approval' }
            });
            if (linked.count !== 1) throw new Error('Order changed while the contract was being submitted.');
            await notifyRole(
                tx, 'Lawyer', 'contract-review-required',
                `Mkataba mpya wa order ${orderId}`,
                'Finance imewasilisha mkataba wa postpaid kwa ukaguzi wa kisheria.',
                'lawyer-dashboard.html'
            );
            return tx.contract.findUnique({ where: { id: created.id }, select: contractSummarySelect });
        });
        res.status(201).json({ message: `Mkataba umetumwa kwa mwanasheria. Order ${orderId} inasubiri idhini ya CEO.`, contract: publicContract(contract) });
    } catch (err) {
        console.error('Create contract error:', err);
        res.status(500).json({ error: 'Failed to submit contract.' });
    }
}

async function resubmitContract(req, res) {
    try {
        const contract = await prisma.contract.findUnique({
            where: { contractId: req.params.contractId },
            include: { orders: { select: { orderId: true, status: true, paymentType: true, contractRecordId: true } } }
        });
        if (!contract) return res.status(404).json({ error: 'Mkataba haujapatikana.' });
        if (contract.status !== 'returned-to-finance') {
            return res.status(409).json({ error: 'Mkataba huu haujasubiri marekebisho ya Finance.' });
        }
        const linkedOrder = contract.orders.find(order =>
            order.paymentType === 'postpaid' &&
            order.status === 'awaiting-contract-approval' &&
            order.contractRecordId === contract.id
        );
        if (!linkedOrder) {
            return res.status(409).json({ error: 'Mkataba huu haujaunganishwa na order inayosubiri idhini ya postpaid.' });
        }
        const linkedOrderInfo = await prisma.order.findUnique({
            where: { orderId: linkedOrder.orderId },
            select: { customerName: true }
        });
        const normalizeParty = name => String(name || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
        if (normalizeParty(linkedOrderInfo?.customerName) !== normalizeParty(req.body.party)) {
            return res.status(400).json({ error: 'Mhusika wa mkataba lazima alingane na mteja wa order.' });
        }
        const { type, party, value, startDate, endDate, details, documentName, documentType, documentData } = req.body;
        if (typeof type !== 'string' || !type.trim() ||
            typeof party !== 'string' || !party.trim() ||
            typeof details !== 'string' || !details.trim()) {
            return res.status(400).json({ error: 'Aina ya mkataba, mteja na maelezo vinahitajika.' });
        }
        if (value !== '' && value !== null && value !== undefined && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
            return res.status(400).json({ error: 'Thamani ya mkataba si sahihi.' });
        }
        if (startDate && Number.isNaN(Date.parse(startDate)) || endDate && Number.isNaN(Date.parse(endDate))) {
            return res.status(400).json({ error: 'Tarehe ya mkataba si sahihi.' });
        }
        if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
            return res.status(400).json({ error: 'Tarehe ya mwisho haiwezi kuwa kabla ya tarehe ya kuanza.' });
        }
        const hasNewDocument = documentData !== undefined;
        if (!hasNewDocument && !contract.documentData) {
            return res.status(400).json({ error: 'Ambatisha faili la mkataba uliorekebishwa kabla ya kutuma tena.' });
        }
        if (hasNewDocument) {
            const match = typeof documentData === 'string' && documentData.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
            if (!match || match[1] !== documentType || !allowedTypes.has(documentType) ||
                Buffer.byteLength(match[2], 'base64') > FILE_LIMIT ||
                typeof documentName !== 'string' || !documentName) {
                return res.status(400).json({ error: 'Faili mpya halisomeki au limezidi 8 MB.' });
            }
        }

        const updated = await prisma.$transaction(async tx => {
            const changed = await tx.contract.updateMany({
                where: { id: contract.id, status: 'returned-to-finance' },
                data: {
                    type: type.trim(),
                    party: party.trim(),
                    value: value === undefined ? contract.value : value === '' || value === null ? null : Number(value),
                    startDate: startDate === undefined ? contract.startDate : startDate ? new Date(startDate) : null,
                    endDate: endDate === undefined ? contract.endDate : endDate ? new Date(endDate) : null,
                    details: details.trim(),
                    ...(hasNewDocument ? {
                        documentName: documentName.replace(/[\\/\r\n"]/g, '_').slice(0, 180),
                        documentType,
                        documentData
                    } : {}),
                    status: 'pending-review'
                }
            });
            if (changed.count !== 1) return false;
            await tx.contractReview.create({
                data: {
                    contractId: contract.id,
                    actorId: req.user.userId,
                    actorRole: req.user.role,
                    action: 'resubmitted',
                    comments: 'Finance imerekebisha na kuwasilisha tena mkataba.'
                }
            });
            await notifyRole(
                tx, 'Lawyer', 'contract-review-required',
                `Mkataba umerekebishwa: ${contract.contractId}`,
                'Finance imewasilisha tena mkataba uliorekebishwa kwa ukaguzi.',
                'lawyer-dashboard.html'
            );
            return tx.contract.findUnique({
                where: { id: contract.id },
                select: contractSummarySelect
            });
        });
        if (!updated) return res.status(409).json({ error: 'Mkataba umebadilika hatua. Pakia upya orodha.' });
        res.json({ message: 'Mkataba umetumwa tena kwa mwanasheria.', contract: publicContract(updated) });
    } catch (err) {
        console.error('Resubmit contract error:', err);
        res.status(500).json({ error: 'Failed to resubmit contract.' });
    }
}

async function reviewContract(req, res) {
    return transitionContract(req, res, {
        role: 'Lawyer',
        expectedStatuses: ['pending-review', 'returned-to-lawyer'],
        approveStatus: 'manager-review',
        returnStatus: 'returned-to-finance',
        reviewField: 'reviewNotes',
        reviewedByField: 'reviewedBy',
        reviewedAtField: 'reviewedAt',
        approveAction: 'legal-review-forwarded',
        returnAction: 'legal-review-returned'
    });
}

async function managerReviewContract(req, res) {
    return transitionContract(req, res, {
        role: 'Manager',
        expectedStatuses: ['manager-review', 'returned-to-manager'],
        approveStatus: 'ceo-review',
        returnStatus: 'returned-to-lawyer',
        reviewField: 'managerNotes',
        reviewedByField: 'managerReviewedBy',
        reviewedAtField: 'managerReviewedAt',
        approveAction: 'manager-approved',
        returnAction: 'manager-returned'
    });
}

async function ceoReviewContract(req, res) {
    return transitionContract(req, res, {
        role: 'CEO',
        expectedStatuses: ['ceo-review'],
        approveStatus: 'approved',
        returnStatus: 'returned-to-manager',
        reviewField: 'ceoNotes',
        reviewedByField: 'ceoReviewedBy',
        reviewedAtField: 'ceoReviewedAt',
        approveAction: 'ceo-approved',
        returnAction: 'ceo-returned'
    });
}

async function transitionContract(req, res, config) {
    try {
        const { action, notes } = req.body;
        if (!['approve', 'return'].includes(action) || typeof notes !== 'string' || notes.trim().length < 3) {
            return res.status(400).json({ error: 'Chagua hatua na andika maoni ya ukaguzi (angalau herufi 3).' });
        }
        const contract = await prisma.contract.findUnique({ where: { contractId: req.params.contractId } });
        if (!contract) return res.status(404).json({ error: 'Mkataba haujapatikana.' });
        if (!config.expectedStatuses.includes(contract.status)) {
            return res.status(409).json({ error: 'Mkataba umebadilika hatua. Pakia upya orodha.' });
        }
        if (config.role === 'Lawyer' && !contract.documentData) {
            return res.status(409).json({ error: 'Mkataba hauna faili la kusomwa. Rudisha Finance waambatishe hati.' });
        }
        const expectedStatus = contract.status;

        const returnStatus = action === 'return';
        const newStatus = returnStatus ? config.returnStatus : config.approveStatus;
        const result = await prisma.$transaction(async tx => {
            const changed = await tx.contract.updateMany({
                where: { id: contract.id, status: expectedStatus },
                data: {
                    status: newStatus,
                    [config.reviewField]: notes.trim(),
                    [config.reviewedByField]: req.user.userId,
                    [config.reviewedAtField]: new Date()
                }
            });
            if (changed.count !== 1) return false;
            await tx.contractReview.create({
                data: {
                    contractId: contract.id,
                    actorId: req.user.userId,
                    actorRole: req.user.role,
                    action: returnStatus ? config.returnAction : config.approveAction,
                    comments: notes.trim()
                }
            });
            const nextRole = {
                Lawyer: returnStatus ? 'Finance' : 'Manager',
                Manager: returnStatus ? 'Lawyer' : 'CEO',
                CEO: returnStatus ? 'Manager' : 'Finance'
            }[config.role];
            const nextDashboard = nextRole === 'Finance' ? 'finance-dashboard.html' : 'lawyer-dashboard.html';
            await notifyRole(
                tx, nextRole, 'contract-review-update',
                `Mkataba ${contract.contractId}: ${returnStatus ? 'unahitaji marekebisho' : 'unasubiri hatua yako'}`,
                notes.trim(),
                nextDashboard
            );
            return true;
        });
        if (!result) return res.status(409).json({ error: 'Mkataba umebadilika hatua. Pakia upya orodha.' });
        res.json({ message: returnStatus ? 'Mkataba umerejeshwa kwa hatua iliyotangulia.' : 'Mkataba umepelekwa hatua inayofuata.', status: newStatus });
    } catch (err) {
        console.error('Review contract error:', err);
        res.status(500).json({ error: 'Failed to review contract.' });
    }
}

async function getDocument(req, res) {
    try {
        const contract = await prisma.contract.findUnique({
            where: { contractId: req.params.contractId },
            select: { documentName: true, documentType: true, documentData: true }
        });
        if (!contract) return res.status(404).json({ error: 'Mkataba haujapatikana.' });
        if (!contract.documentData) return res.status(404).json({ error: 'Faili la mkataba halipo.' });
        const match = contract.documentData.match(/^data:[^;]+;base64,([A-Za-z0-9+/=]+)$/);
        if (!match) return res.status(500).json({ error: 'Faili la mkataba limeharibika.' });
        const safeName = (contract.documentName || 'contract').replace(/["\r\n]/g, '_').replace(/[^\x20-\x7E]/g, '_');
        res.setHeader('Content-Type', contract.documentType || 'application/octet-stream');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
        res.send(Buffer.from(match[1], 'base64'));
    } catch (err) {
        console.error('Get contract document error:', err);
        res.status(500).json({ error: 'Failed to fetch contract document.' });
    }
}

module.exports = {
    listContracts,
    createContract,
    resubmitContract,
    reviewContract,
    managerReviewContract,
    ceoReviewContract,
    getDocument
};
