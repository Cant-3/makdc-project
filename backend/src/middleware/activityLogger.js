// ================================================================
// MAK DC INVESTMENT — ACTIVITY LOGGER (MIDDLEWARE)
// ================================================================
// Inarekodi AUTOMATICALLY kila shughuli ya kubadilisha data
// (POST / PUT / PATCH / DELETE) inayofanywa na mtumiaji aliyeingia,
// kutoka idara yoyote, bila kuhitaji kuhariri controller moja moja.
//
// Inatumia jedwali lililopo la AuditLog (hakuna migration inayohitajika):
//   userId (nullable), action, entityType, entityId, details, ipAddress, userAgent
//
// WEKA app.use(activityLogger) BAADA ya express.json() NA KABLA ya routes.
// ================================================================

const { prisma } = require('../config/database');

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Njia ambazo hatuzirekodi (kuzuia kelele / mzunguko usio na mwisho)
const SKIP = [
    /^\/api\/health/,
    /^\/api\/activity-feed/,
    /^\/api\/analytics/,
    /^\/api\/messages\/(typing|read)/
];

// Maneno ya mwisho kwenye URL yanayoonyesha kitendo maalum
const ACTION_SEGMENTS = new Set([
    'approve', 'reject', 'verify', 'send-to-finance', 'send-to-manager',
    'mark-delivered', 'complete', 'setup-payment', 'sales-edit', 'delivery',
    'negotiate', 'accept', 'respond', 'toggle-active', 'status', 'review',
    'release', 'submit', 'pay', 'cancel', 'login'
]);

function methodVerb(method) {
    if (method === 'POST') return 'create';
    if (method === 'DELETE') return 'delete';
    return 'update'; // PUT, PATCH
}

function parsePath(originalUrl) {
    const clean = String(originalUrl || '').split('?')[0];
    const segments = clean.split('/').filter(Boolean); // ['api','orders','123','approve']
    const moduleKey = segments[1] || 'unknown';
    const rest = segments.slice(2);

    let verb = null;
    for (let i = rest.length - 1; i >= 0; i--) {
        if (ACTION_SEGMENTS.has(rest[i])) { verb = rest[i]; break; }
    }
    const entityId = rest.find(s => !ACTION_SEGMENTS.has(s)) || null;

    return { clean, moduleKey, verb, entityId };
}

function activityLogger(req, res, next) {
    if (!MUTATING.has(req.method)) return next();

    const { clean, moduleKey, verb, entityId } = parsePath(req.originalUrl);
    if (SKIP.some(rx => rx.test(clean))) return next();

    const started = Date.now();
    const isLogin = clean === '/api/auth/login';

    // Login: mtumiaji bado hajawekwa kwenye req.user, kwa hiyo tunasoma jibu
    let loginUserId = null;
    if (isLogin) {
        const origJson = res.json.bind(res);
        res.json = (body) => {
            try { loginUserId = body?.user?.id || body?.user?.userId || null; } catch (_) {}
            return origJson(body);
        };
    }

    res.on('finish', () => {
        try {
            // req.user imewekwa na authenticate() wakati route inaendeshwa
            const userId = req.user?.userId || loginUserId || null;
            const status = res.statusCode;
            const success = status < 400;

            // Wageni (userId = null) wanarekodiwa kwa kesi mbili tu:
            //  1. Wateja kwenye /api/orders (kuagiza, usafiri) — AuditLog.userId inaruhusu null
            //  2. Majaribio ya login (hasa yaliyoshindwa) — kwa usalama
            const guestAllowed = isLogin || /^\/api\/orders(\/|$)/.test(clean);
            if (!userId && !guestAllowed) return;

            // Makosa ya kawaida hayarekodiwi; 403 = jaribio lililokataliwa; login iliyoshindwa inarekodiwa
            if (!success && status !== 403 && !isLogin) return;

            const finalVerb = isLogin ? 'login' : (verb || methodVerb(req.method));

            // Tunahifadhi MAJINA ya fields tu — kamwe si thamani (nywila, picha, n.k.)
            const bodyKeys = req.body && typeof req.body === 'object'
                ? Object.keys(req.body).filter(k => !/pass|token|secret|pic/i.test(k)).slice(0, 25)
                : [];

            const loginEmail = isLogin && req.body && typeof req.body.email === 'string'
                ? req.body.email.toLowerCase().trim().slice(0, 120) : null;

            prisma.auditLog.create({
                data: {
                    userId: userId ? Number(userId) : null,
                    action: `api:${finalVerb}:${moduleKey}`,
                    entityType: moduleKey,
                    entityId: entityId ? String(entityId).slice(0, 100) : 'n/a',
                    details: {
                        source: 'auto',
                        verb: finalVerb,
                        module: moduleKey,
                        method: req.method,
                        path: clean,
                        statusCode: status,
                        success,
                        role: req.user?.role || null,
                        actor: userId ? 'staff' : (isLogin ? 'login-attempt' : 'customer'),
                        ...(loginEmail && { email: loginEmail }),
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
module.exports._parsePath = parsePath; // kwa majaribio