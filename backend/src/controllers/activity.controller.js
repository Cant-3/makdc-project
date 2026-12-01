// ================================================================
// MAK DC INVESTMENT — ACTIVITY FEED CONTROLLER
// ================================================================
// GET /api/activity-feed
//   ?from=ISO &to=ISO        (kipindi; default = masaa 24 yaliyopita)
//   &role=Finance            (idara / role)
//   &userId=12               (mtumiaji mmoja)
//   &verb=create|update|delete|approve|reject|other|login
//   &module=orders           (sehemu ya mfumo)
//   &q=maneno                (tafuta)
//   &limit=200               (max 1000)
// ================================================================

const { prisma } = require('../config/database');

const ROLES = ['SuperAdmin', 'CEO', 'Manager', 'Procurement', 'Finance', 'Engineer', 'Sales'];
const GUEST = 'Guest'; // wateja / majaribio ya login (userId = null)

const ROLE_DEPT = {
    SuperAdmin: 'Administration',
    CEO: 'Executive',
    Manager: 'Management',
    Procurement: 'Procurement',
    Finance: 'Finance',
    Engineer: 'Engineering / Production',
    Sales: 'Sales',
    Guest: 'Customers / Public'
};

const MODULE_LABELS = {
    orders: 'order', payments: 'payment', accounts: 'account', employees: 'employee',
    users: 'user', auth: 'session', content: 'site content', products: 'product',
    payrolls: 'payroll', transactions: 'transaction', 'fund-transfers': 'fund transfer',
    'finance-reports': 'finance report', 'financial-resources': 'financial resource',
    'company-payments': 'company payment', budgets: 'budget', procurement: 'procurement request',
    tenders: 'tender', assets: 'asset', production: 'production record',
    'product-flow': 'product flow', reports: 'report', 'manager-reports': 'manager report',
    kpis: 'KPI', 'strategic-plans': 'strategic plan', 'business-plans': 'business plan',
    'marketing-plans': 'marketing plan', 'market-research': 'market research',
    messages: 'message', projects: 'project', hero: 'hero banner', stats: 'stat',
    news: 'news item', testimonials: 'testimonial', leadership: 'leadership profile',
    audit: 'audit record'
};

const VERB_PAST = {
    create: 'Created', update: 'Updated', delete: 'Deleted', login: 'Signed in',
    approve: 'Approved', reject: 'Rejected', verify: 'Verified',
    'send-to-finance': 'Sent to Finance', 'send-to-manager': 'Sent to Manager',
    'mark-delivered': 'Marked delivered', complete: 'Completed',
    'setup-payment': 'Set up payment for', 'sales-edit': 'Edited (sales)',
    delivery: 'Set delivery for', negotiate: 'Negotiated', accept: 'Accepted',
    respond: 'Responded to', 'toggle-active': 'Toggled active state of',
    status: 'Changed status of', review: 'Reviewed', release: 'Released',
    submit: 'Submitted', pay: 'Paid', cancel: 'Cancelled'
};

const MAIN_VERBS = ['create', 'update', 'delete', 'approve', 'reject', 'login'];

const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function parseDate(v) {
    if (!v) return null;
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
}

// Geuza safu ya AuditLog kuwa maelezo yanayosomeka
function describe(row) {
    const d = row.details && typeof row.details === 'object' ? row.details : {};

    if (d.source === 'auto') {
        const verb = d.verb || 'update';
        const noun = MODULE_LABELS[d.module] || d.module || 'record';
        const ref = row.entityId && row.entityId !== 'n/a' ? ` (${row.entityId})` : '';
        const denied = d.success === false ? ' — DENIED (no permission)' : '';
        const text = verb === 'login'
            ? (d.success === false ? `Failed sign-in attempt${d.email ? ' — ' + d.email : ''}` : 'Signed in to the system')
            : `${VERB_PAST[verb] || cap(verb)} ${noun}${ref}${denied}`;
        return { verb, module: d.module || row.entityType, text, auto: true, success: d.success !== false };
    }

    // Rekodi za zamani zilizoandikwa na controllers (mf. create_user)
    const [rawVerb, ...rest] = String(row.action || 'activity').split('_');
    const verb = (rawVerb || 'activity').toLowerCase();
    const noun = rest.join(' ') || row.entityType || 'record';
    const extra = d.email ? ` — ${d.email}` : '';
    return {
        verb,
        module: row.entityType,
        text: `${VERB_PAST[verb] || cap(verb)} ${noun}${extra}`,
        auto: false,
        success: true
    };
}

async function getActivityFeed(req, res) {
    try {
        const { role, userId, verb, module: moduleFilter, q } = req.query;
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 200, 1), 1000);

        // ---- Kipindi ----
        const from = parseDate(req.query.from) || new Date(Date.now() - 24 * 3600 * 1000);
        const to = parseDate(req.query.to);
        const createdAt = { gte: from };
        if (to) createdAt.lte = to;

        const where = { createdAt };

        // ---- Mtumiaji / idara ----
        let roleIds = null;
        let guestOnly = false;
        if (role === GUEST) {
            guestOnly = true;
        } else if (role) {
            if (!ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role.' });
            roleIds = (await prisma.user.findMany({ where: { role }, select: { id: true } })).map(u => u.id);
        }
        const uid = userId ? parseInt(userId) : null;
        if (userId && Number.isNaN(uid)) return res.status(400).json({ error: 'Invalid userId.' });

        if (guestOnly) where.userId = null;
        else if (uid && roleIds) where.userId = roleIds.includes(uid) ? uid : -1;
        else if (uid) where.userId = uid;
        else if (roleIds) where.userId = { in: roleIds };

        // ---- Vuta rekodi ----
        const rows = await prisma.auditLog.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: 3000
        });

        // ---- Watumiaji (bila profilePic — ni kubwa) ----
        const ids = [...new Set(rows.map(r => r.userId).filter(Boolean))];
        const users = ids.length
            ? await prisma.user.findMany({
                where: { id: { in: ids } },
                select: { id: true, fullName: true, role: true, department: true }
            })
            : [];
        const userMap = new Map(users.map(u => [u.id, u]));

        // ---- Ondoa nakala: rekodi ya auto inayofuata rekodi ya mkono ndani ya sekunde 3 ----
        const manualTimes = new Map(); // userId -> [ms...]
        rows.forEach(r => {
            if (!(r.details && r.details.source === 'auto')) {
                const arr = manualTimes.get(r.userId) || [];
                arr.push(new Date(r.createdAt).getTime());
                manualTimes.set(r.userId, arr);
            }
        });
        const deduped = rows.filter(r => {
            if (!(r.details && r.details.source === 'auto')) return true;
            if (r.details.success === false) return true;
            const t = new Date(r.createdAt).getTime();
            return !(manualTimes.get(r.userId) || []).some(m => Math.abs(m - t) <= 3000);
        });

        // ---- Tengeneza items ----
        let items = deduped.map(r => {
            const u = userMap.get(r.userId);
            const info = describe(r);
            const d = r.details && typeof r.details === 'object' ? r.details : {};
            return {
                id: r.id,
                time: r.createdAt,
                userId: r.userId,
                userName: u?.fullName || (r.userId ? `User #${r.userId}` : (d.actor === 'login-attempt' ? 'Unknown visitor' : 'Customer / Guest')),
                role: u?.role || (r.userId ? 'Unknown' : GUEST),
                department: ROLE_DEPT[u?.role] || u?.department || 'Unknown',
                module: info.module,
                verb: info.verb,
                text: info.text,
                success: info.success,
                entityType: r.entityType,
                entityId: r.entityId,
                ip: r.ipAddress,
                meta: d.source === 'auto'
                    ? { method: d.method, path: d.path, status: d.statusCode, fields: d.bodyKeys, ms: d.durationMs }
                    : d
            };
        });

        // ---- Vichujio vya ndani ----
        if (verb) {
            items = items.filter(i => verb === 'other' ? !MAIN_VERBS.includes(i.verb) : i.verb === verb);
        }
        if (moduleFilter) items = items.filter(i => i.module === moduleFilter);
        if (q) {
            const needle = String(q).toLowerCase();
            items = items.filter(i =>
                `${i.userName} ${i.role} ${i.text} ${i.entityId} ${i.module}`.toLowerCase().includes(needle)
            );
        }

        // ---- Muhtasari (kabla ya kukata kwa limit) ----
        const byRole = {};
        const byModule = {};
        const active = new Set();
        items.forEach(i => {
            byRole[i.role] = (byRole[i.role] || 0) + 1;
            byModule[i.module] = (byModule[i.module] || 0) + 1;
            active.add(i.userId);
        });

        res.json({
            items: items.slice(0, limit),
            summary: { total: items.length, activeUsers: active.size, byRole, byModule },
            range: { from, to: to || null },
            truncated: rows.length >= 3000,
            generatedAt: new Date().toISOString()
        });

    } catch (err) {
        console.error('❌ Activity feed error:', err);
        res.status(500).json({ error: 'Failed to load activity feed.' });
    }
}

module.exports = { getActivityFeed };