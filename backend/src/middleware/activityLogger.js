// ================================================================
// MAK DC INVESTMENT — ACTIVITY LOGGER (MIDDLEWARE) v2
// ================================================================
// Inarekodi kila shughuli ya kubadilisha data (POST/PUT/PATCH/DELETE)
// ya mtumiaji aliyeingia, pamoja na:
//   • kitambulisho cha rekodi iliyoathirika (hata ikiwa imeundwa sasa hivi)
//   • sababu / maelezo aliyoandika (reason, notes, remarks...)
//   • majina ya fields zilizobadilishwa (si thamani zake)
//
// Inatumia AuditLog iliyopo: userId?, action, entityType, entityId,
// details(Json), ipAddress, userAgent. Hakuna migration inayohitajika.
// ================================================================

const { prisma } = require('../config/database');

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const SKIP = [
    /^\/api\/health/,
    /^\/api\/activity-feed/,
    /^\/api\/analytics/,
    /^\/api\/messages\/(typing|read)/
];

const ACTION_SEGMENTS = new Set([
    'approve', 'reject', 'verify', 'send-to-finance', 'send-to-manager',
    'mark-delivered', 'complete', 'setup-payment', 'sales-edit', 'delivery',
    'negotiate', 'accept', 'respond', 'toggle-active', 'status', 'review',
    'release', 'submit', 'pay', 'cancel', 'login', 'logout'
]);

// Funguo za jibu zinazoweza kutupa "jina/namba" ya rekodi
const REF_KEYS = [
    'orderId', 'reference', 'requestNumber', 'batchNo', 'payrollId', 'transferId',
    'tenderNumber', 'assetTag', 'flowNo', 'reportId', 'strategicId',
    'businessPlanId', 'transactionId', 'receiptNumber', 'name', 'title'
];

// Maandishi ya sababu/maelezo yanayostahili kuhifadhiwa
const NOTE_KEYS = [
    'reason', 'rejectionReason', 'ceoRemarks', 'ceoFeedback', 'ceoNotes', 'managerNotes',
    'salesReviewNotes', 'procurementNotes', 'financeNotes', 'remarks', 'feedback',
    'comment', 'notes', 'note', 'revisionNotes'
];

const looksLikeId = s => /\d/.test(s);

// ---------------------------------------------------------------
// /api/orders/ORD-1/transport/negotiate  →
//   module=orders, entityId=ORD-1, collection='', extra='transport', verb='negotiate'
// /api/production/batches/12  →
//   module=production, entityId=12, collection='batches'
// ---------------------------------------------------------------
function parsePath(originalUrl) {
    const clean = String(originalUrl || '').split('?')[0];
    const segments = clean.split('/').filter(Boolean);       // ['api','orders',...]
    const moduleKey = segments[1] || 'unknown';
    const rest = segments.slice(2);

    const idIdx = rest.findIndex(s => !ACTION_SEGMENTS.has(s) && looksLikeId(s));
    const entityId = idIdx >= 0 ? rest[idIdx] : null;

    const before = idIdx >= 0 ? rest.slice(0, idIdx) : rest;
    const after = idIdx >= 0 ? rest.slice(idIdx + 1) : [];

    let verb = null;
    for (let i = rest.length - 1; i >= 0; i--) {
        if (ACTION_SEGMENTS.has(rest[i])) { verb = rest[i]; break; }
    }

    const nonAction = arr => arr.filter(s => !ACTION_SEGMENTS.has(s) && !looksLikeId(s));
    const collection = nonAction(before).join('/');
    const extra = nonAction(after).join('/');

    return { clean, moduleKey, verb, entityId, collection, extra };
}

function methodVerb(method) {
    if (method === 'POST') return 'create';
    if (method === 'DELETE') return 'delete';
    return 'update';
}

// Tafuta id na jina la rekodi kwenye jibu la server
function pickResult(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
    const candidates = [body, ...Object.values(body).filter(v => v && typeof v === 'object' && !Array.isArray(v))];
    for (const c of candidates) {
        const id = c.id ?? null;
        let ref = null;
        for (const k of REF_KEYS) {
            if ((typeof c[k] === 'string' || typeof c[k] === 'number') && String(c[k]).trim()) { ref = String(c[k]).slice(0, 120); break; }
        }
        if (id !== null || ref) return { resultId: id !== null ? String(id) : null, resultRef: ref };
    }
    return {};
}

function pickNote(reqBody) {
    if (!reqBody || typeof reqBody !== 'object') return null;
    for (const k of NOTE_KEYS) {
        const v = reqBody[k];
        if (typeof v === 'string' && v.trim()) return v.trim().slice(0, 300);
    }
    return null;
}

function activityLogger(req, res, next) {
    if (!MUTATING.has(req.method)) return next();

    const parsed = parsePath(req.originalUrl);
    const { clean, moduleKey, verb, entityId, collection, extra } = parsed;
    if (SKIP.some(rx => rx.test(clean))) return next();

    const started = Date.now();
    const isLogin = clean === '/api/auth/login';

    // Nasa jibu: login userId + id/jina la rekodi iliyoundwa
    let loginUserId = null;
    let resultId = null;
    let resultRef = null;
    const origJson = res.json.bind(res);
    res.json = (body) => {
        try {
            if (isLogin) loginUserId = body?.user?.id || body?.user?.userId || null;
            const r = pickResult(body);
            resultId = r.resultId || null;
            resultRef = r.resultRef || null;
        } catch (_) { /* usivunje jibu */ }
        return origJson(body);
    };

    res.on('finish', () => {
        try {
            const userId = req.user?.userId || loginUserId || null;
            const status = res.statusCode;
            const success = status < 400;

            const guestAllowed = isLogin || /^\/api\/orders(\/|$)/.test(clean);
            if (!userId && !guestAllowed) return;
            if (!success && status !== 403 && !isLogin) return;

            const finalVerb = isLogin ? 'login' : (verb || methodVerb(req.method));

            const bodyKeys = req.body && typeof req.body === 'object'
                ? Object.keys(req.body).filter(k => !/pass|token|secret|pic|file|data$/i.test(k)).slice(0, 25)
                : [];

            const loginEmail = isLogin && req.body && typeof req.body.email === 'string'
                ? req.body.email.toLowerCase().trim().slice(0, 120) : null;

            const finalEntityId = entityId || resultId || null;

            prisma.auditLog.create({
                data: {
                    userId: userId ? Number(userId) : null,
                    action: `api:${finalVerb}:${moduleKey}`,
                    entityType: moduleKey,
                    entityId: finalEntityId ? String(finalEntityId).slice(0, 100) : 'n/a',
                    details: {
                        source: 'auto',
                        verb: finalVerb,
                        module: moduleKey,
                        collection: collection || null,
                        extra: extra || null,
                        method: req.method,
                        path: clean,
                        statusCode: status,
                        success,
                        role: req.user?.role || null,
                        actor: userId ? 'staff' : (isLogin ? 'login-attempt' : 'customer'),
                        ...(loginEmail && { email: loginEmail }),
                        ...(resultRef && { ref: resultRef }),
                        ...(pickNote(req.body) && { note: pickNote(req.body) }),
                        bodyKeys,
                        durationMs: Date.now() - started
                    },
                    ipAddress: req.ip || 'unknown',
                    userAgent: String(req.headers['user-agent'] || '').slice(0, 255) || null
                }
            }).catch(err => console.error('⚠ activityLogger write failed:', err.message));
        } catch (err) {
            console.error('⚠ activityLogger error:', err.message);
        }
    });

    next();
}

module.exports = activityLogger;
module.exports._parsePath = parsePath;