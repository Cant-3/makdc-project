const { prisma } = require('../config/database');

const FILE_LIMIT = 8 * 1024 * 1024;
const allowedTypes = new Set([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

function publicContract(contract) {
    if (!contract) return contract;
    const { documentData, ...safeContract } = contract;
    return { ...safeContract, hasDocument: Boolean(documentData) };
}

async function listContracts(req, res) {
    try {
        const contracts = await prisma.contract.findMany({
            include: {
                reviews: {
                    orderBy: { createdAt: 'desc' },
                    include: { actor: { select: { fullName: true, role: true } } }
                },
                orders: { select: { orderId: true, customerName: true, paymentType: true } }
            },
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
            documentName, documentType, documentData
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

        const contractId = `CTR-${new Date().getFullYear()}-${Date.now()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
        const contract = await prisma.contract.create({
            data: {
                contractId,
                type: type.trim(),
                party: party.trim(),
                value: value === '' || value === null || value === undefined ? null : Number(value),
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
                        comments: 'Mkataba umewasilishwa kwa ukaguzi wa mwanasheria.'
                    }
                }
            }
        });
        res.status(201).json({ message: 'Mkataba umetumwa kwa mwanasheria.', contract: publicContract(contract) });
    } catch (err) {
        console.error('Create contract error:', err);
        res.status(500).json({ error: 'Failed to submit contract.' });
    }
}

async function resubmitContract(req, res) {
    try {
        const contract = await prisma.contract.findUnique({ where: { contractId: req.params.contractId } });
        if (!contract) return res.status(404).json({ error: 'Mkataba haujapatikana.' });
        if (contract.status !== 'returned-to-sales') {
            return res.status(409).json({ error: 'Mkataba huu haujasubiri marekebisho ya Sales.' });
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
                where: { id: contract.id, status: 'returned-to-sales' },
                data: {
                    type: type.trim(),
                    party: party.trim(),
                    value: value === '' || value === null || value === undefined ? null : Number(value),
                    startDate: startDate ? new Date(startDate) : null,
                    endDate: endDate ? new Date(endDate) : null,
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
                    comments: 'Sales imewasilisha tena mkataba baada ya marekebisho.'
                }
            });
            return tx.contract.findUnique({ where: { id: contract.id } });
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
        returnStatus: 'returned-to-sales',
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
            return res.status(409).json({ error: 'Mkataba hauna faili la kusomwa. Rudisha kwa Sales waambatishe hati.' });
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
