const { prisma } = require('../config/database');
const { _parsePath } = require('../middleware/activityLogger');

const ROLES = ['SuperAdmin', 'CEO', 'Manager', 'Procurement', 'Finance', 'Engineer', 'Sales'];
const GUEST = 'Guest';

const ROLE_DEPT = {
    SuperAdmin: 'Administration', CEO: 'Executive', Manager: 'Management',
    Procurement: 'Procurement', Finance: 'Finance', Engineer: 'Engineering / Production',
    Sales: 'Sales', Guest: 'Customers / Public'
};

const MODULE_LABELS = {
    orders: 'order', payments: 'payment', accounts: 'company account', employees: 'employee',
    users: 'user account', auth: 'session', content: 'website content', products: 'product',
    payrolls: 'payroll', transactions: 'transaction', 'fund-transfers': 'fund transfer',
    'finance-reports': 'finance report', 'financial-resources': 'financial resource',
    'company-payments': 'company payment', budgets: 'budget', procurement: 'procurement request',
    tenders: 'tender', assets: 'asset', production: 'production', 'product-flow': 'product flow',
    reports: 'report', 'manager-reports': 'manager report', kpis: 'KPI',
    'strategic-plans': 'strategic plan', 'business-plans': 'business plan',
    'marketing-plans': 'marketing plan', 'market-research': 'market research',
    messages: 'internal message', projects: 'website project', hero: 'website banner',
    stats: 'website statistic', news: 'website news', testimonials: 'website testimonial',
    leadership: 'website leadership profile', audit: 'audit record'
};
// Majina ya zamani ya entityType (singular) → module
const SINGULAR_TO_MODULE = {
    user: 'users', order: 'orders', payment: 'payments', account: 'accounts',
    employee: 'employees', product: 'products', asset: 'assets', tender: 'tenders'
};

const VERB_PAST = {
    create: 'Created', update: 'Updated', delete: 'Deleted', login: 'Signed in', logout: 'Signed out',
    approve: 'Approved', reject: 'Rejected', verify: 'Verified',
    'send-to-finance': 'Sent to Finance:', 'send-to-manager': 'Sent to Manager:',
    'mark-delivered': 'Marked as delivered:', complete: 'Completed',
    'setup-payment': 'Set up payment for', 'sales-edit': 'Edited (sales review):',
    delivery: 'Set delivery for', negotiate: 'Negotiated transport for', accept: 'Accepted',
    respond: 'Responded to', 'toggle-active': 'Toggled active state of',
    status: 'Changed status of', review: 'Reviewed', release: 'Released',
    submit: 'Submitted', pay: 'Paid', cancel: 'Cancelled'
};
const MAIN_VERBS = ['create', 'update', 'delete', 'approve', 'reject', 'login'];
const HIDDEN_BY_DEFAULT = ['login', 'logout'];
const NOISE_FIELDS = new Set(['id', 'createdAt', 'updatedAt']);

const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const money = v => 'TSh ' + Number(v || 0).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const words = k => String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ').toLowerCase();
const parseDate = v => { if (!v) return null; const d = new Date(v); return isNaN(d.getTime()) ? null : d; };
const nonEmpty = (label, v) => (v === null || v === undefined || v === '' ? null : [label, String(v)]);

// ---------------------------------------------------------------
// RESOLVERS — tafuta rekodi halisi kwa module + id, kisha eleza.
// Zinaonyesha hali ya SASA ya rekodi (status ya sasa, kiasi, n.k.)
// ---------------------------------------------------------------
const RESOLVERS = {
    orders: {
        model: 'order', keys: ['orderId'],
        select: { orderId: true, customerName: true, totalAmount: true, status: true, deliveryType: true },
        build: o => ({
            subject: `${o.orderId}${o.customerName ? ' — customer ' + o.customerName : ''}`,
            facts: [nonEmpty('Amount', o.totalAmount != null && money(o.totalAmount)), nonEmpty('Status', o.status), nonEmpty('Delivery', o.deliveryType)]
        })
    },
    accounts: {
        model: 'companyAccount', keys: [],
        select: { name: true, type: true, status: true, purpose: true, currency: true, rejectionReason: true },
        build: a => ({
            subject: `${a.name}`,
            facts: [nonEmpty('Type', a.type), nonEmpty('Purpose', a.purpose), nonEmpty('Status', a.status), nonEmpty('Rejection reason', a.rejectionReason)]
        })
    },
    'company-payments': {
        model: 'companyPayment', keys: ['reference'],
        select: { reference: true, vendor: true, amount: true, status: true, type: true, description: true, rejectionReason: true },
        build: p => ({
            subject: `${p.reference} — ${p.vendor}`,
            facts: [nonEmpty('Amount', money(p.amount)), nonEmpty('Type', p.type), nonEmpty('Status', p.status), nonEmpty('Purpose', p.description), nonEmpty('Rejection reason', p.rejectionReason)]
        })
    },
    procurement: {
        model: 'procurementRequest', keys: ['requestNumber'],
        select: { requestNumber: true, title: true, totalAmount: true, status: true, department: true, supplierName: true, urgency: true, rejectionReason: true },
        build: r => ({
            subject: `${r.requestNumber}${r.title ? ' — ' + r.title : ''}`,
            facts: [nonEmpty('Amount', money(r.totalAmount)), nonEmpty('Status', r.status), nonEmpty('Supplier', r.supplierName), nonEmpty('Urgency', r.urgency), nonEmpty('Requested for', r.department), nonEmpty('Rejection reason', r.rejectionReason)]
        })
    },
    payrolls: {
        model: 'payroll', keys: ['payrollId'],
        select: { payrollId: true, month: true, year: true, totalAmount: true, status: true, rejectionReason: true },
        build: p => ({
            subject: `${p.payrollId} — ${p.month}/${p.year}`,
            facts: [nonEmpty('Total', money(p.totalAmount)), nonEmpty('Status', p.status), nonEmpty('Rejection reason', p.rejectionReason)]
        })
    },
    'fund-transfers': {
        model: 'fundTransfer', keys: ['transferId'],
        select: { transferId: true, amount: true, currency: true, status: true, reason: true, rejectionReason: true },
        build: t => ({
            subject: `${t.transferId}`,
            facts: [nonEmpty('Amount', money(t.amount)), nonEmpty('Status', t.status), nonEmpty('Reason', t.reason), nonEmpty('Rejection reason', t.rejectionReason)]
        })
    },
    'production/batches': {
        model: 'productionBatch', keys: ['batchNo'],
        select: { batchNo: true, quantityGood: true, quantityDamaged: true, qcStatus: true, status: true, shift: true, product: { select: { name: true } } },
        build: b => ({
            subject: `${b.batchNo}${b.product?.name ? ' — ' + b.product.name : ''}`,
            facts: [nonEmpty('Good units', b.quantityGood), nonEmpty('Damaged', b.quantityDamaged), nonEmpty('QC', b.qcStatus), nonEmpty('Shift', b.shift), nonEmpty('Status', b.status)]
        })
    },
    tenders: {
        model: 'tender', keys: ['tenderNumber'],
        select: { tenderNumber: true, title: true, clientName: true, status: true, estimatedBudget: true, awardedAmount: true },
        build: t => ({
            subject: `${t.tenderNumber} — ${t.title}`,
            facts: [nonEmpty('Client', t.clientName), nonEmpty('Budget', t.estimatedBudget != null && money(t.estimatedBudget)), nonEmpty('Awarded', t.awardedAmount != null && money(t.awardedAmount)), nonEmpty('Status', t.status)]
        })
    },
    assets: {
        model: 'asset', keys: ['assetTag'],
        select: { assetTag: true, name: true, category: true, status: true, currentValue: true, location: true },
        build: a => ({
            subject: `${a.assetTag} — ${a.name}`,
            facts: [nonEmpty('Category', a.category), nonEmpty('Value', money(a.currentValue)), nonEmpty('Location', a.location), nonEmpty('Status', a.status)]
        })
    },
    'manager-reports': {
        model: 'managerReport', keys: ['reportId'],
        select: { reportId: true, periodType: true, status: true, createdBy: true, ceoFeedback: true },
        build: r => ({
            subject: `${r.reportId} (${r.periodType})`,
            facts: [nonEmpty('Status', r.status), nonEmpty('Author', r.createdBy), nonEmpty('CEO feedback', r.ceoFeedback)]
        })
    },
    budgets: {
        model: 'masterBudget', keys: [],
        select: { title: true, period: true, year: true, totalAmount: true, status: true, rejectionReason: true },
        build: b => ({
            subject: `${b.title} (${b.period} ${b.year})`,
            facts: [nonEmpty('Total', money(b.totalAmount)), nonEmpty('Status', b.status), nonEmpty('Rejection reason', b.rejectionReason)]
        })
    },
    kpis: {
        model: 'employeeKpi', keys: [],
        select: { employeeName: true, department: true, metricLabel: true, targetValue: true, actualValue: true, periodLabel: true, status: true },
        build: k => ({
            subject: `${k.metricLabel} — ${k.employeeName} (${k.department})`,
            facts: [nonEmpty('Period', k.periodLabel), nonEmpty('Target', k.targetValue), nonEmpty('Actual', k.actualValue), nonEmpty('Status', k.status)]
        })
    },
    'strategic-plans': {
        model: 'strategicPlan', keys: ['strategicId'],
        select: { strategicId: true, title: true, year: true, status: true, ceoRejectionReason: true, revisionNotes: true },
        build: p => ({
            subject: `${p.title} (${p.year})`,
            facts: [nonEmpty('Status', p.status), nonEmpty('Rejection reason', p.ceoRejectionReason), nonEmpty('Revision notes', p.revisionNotes)]
        })
    },
    'business-plans': {
        model: 'businessPlan', keys: ['businessPlanId'],
        select: { businessPlanId: true, title: true, estimatedBudget: true, status: true, ceoRejectionReason: true, ceoRemarks: true },
        build: p => ({
            subject: `${p.title}`,
            facts: [nonEmpty('Budget', p.estimatedBudget != null && money(p.estimatedBudget)), nonEmpty('Status', p.status), nonEmpty('CEO remarks', p.ceoRemarks), nonEmpty('Rejection reason', p.ceoRejectionReason)]
        })
    },
    products: {
        model: 'product', keys: [],
        select: { name: true, price: true, stock: true, isActive: true },
        build: p => ({
            subject: `${p.name}`,
            facts: [nonEmpty('Price', money(p.price)), nonEmpty('Stock', p.stock), nonEmpty('Active', p.isActive ? 'yes' : 'no')]
        })
    },
    'marketing-plans': {
        model: 'marketingPlan', keys: [],
        select: { title: true, budget: true, status: true, progress: true },
        build: m => ({
            subject: `${m.title}`,
            facts: [nonEmpty('Budget', money(m.budget)), nonEmpty('Status', m.status), nonEmpty('Progress', m.progress + '%')]
        })
    },
    employees: {
        model: 'employee', keys: ['employeeId'],
        select: { employeeId: true, fullName: true, position: true, department: true, status: true },
        build: e => ({
            subject: `${e.fullName} (${e.employeeId})`,
            facts: [nonEmpty('Position', e.position), nonEmpty('Department', e.department), nonEmpty('Status', e.status)]
        })
    },
    users: {
        model: 'user', keys: [],
        select: { fullName: true, role: true, status: true },
        build: u => ({ subject: `${u.fullName}`, facts: [nonEmpty('Role', u.role), nonEmpty('Status', u.status)] })
    },
    'product-flow': {
        model: 'productFlow', keys: ['flowNo'],
        select: { flowNo: true, stage: true, targetQty: true, rejectReason: true },
        build: f => ({
            subject: `${f.flowNo}`,
            facts: [nonEmpty('Stage', f.stage), nonEmpty('Target qty', f.targetQty), nonEmpty('Reject reason', f.rejectReason)]
        })
    },
    payments: {
        model: 'payment', keys: ['receiptNumber'],
        select: { orderId: true, amount: true, status: true, paymentMethod: true, rejectionReason: true },
        build: p => ({
            subject: `Order ${p.orderId}`,
            facts: [nonEmpty('Amount', money(p.amount)), nonEmpty('Method', p.paymentMethod), nonEmpty('Status', p.status), nonEmpty('Rejection reason', p.rejectionReason)]
        })
    }
};

// Pata kitufe cha resolver kutoka kwenye rekodi
function resolverKeyFor(info) {
    const mod = RESOLVERS[info.module] ? info.module : (SINGULAR_TO_MODULE[info.module] || info.module);
    if (info.collection && RESOLVERS[`${mod}/${info.collection}`]) return `${mod}/${info.collection}`;
    if (!info.collection && RESOLVERS[mod]) return mod;
    return null;
}

// Kusanya ids → maswali ya DB (kundi kwa kila model) → ramani ya matokeo
async function resolveEntities(infos) {
    const groups = {};
    infos.forEach(i => {
        if (!i.resolverKey || !i.entityId) return;
        (groups[i.resolverKey] = groups[i.resolverKey] || new Set()).add(String(i.entityId));
    });

    const found = new Map(); // `${resolverKey}|${id}` -> built {subject, facts}
    await Promise.all(Object.entries(groups).map(async ([key, idSet]) => {
        const def = RESOLVERS[key];
        try {
            const ids = [...idSet];
            const nums = ids.filter(s => /^\d+$/.test(s)).map(Number);
            const OR = [];
            if (nums.length) OR.push({ id: { in: nums } });
            def.keys.forEach(k => OR.push({ [k]: { in: ids } }));
            if (!OR.length) return;
            const rows = await prisma[def.model].findMany({
                where: { OR },
                select: { id: true, ...def.keys.reduce((a, k) => ({ ...a, [k]: true }), {}), ...def.select },
                take: 500
            });
            rows.forEach(r => {
                const built = def.build(r);
                built.facts = (built.facts || []).filter(Boolean);
                found.set(`${key}|${r.id}`, built);
                def.keys.forEach(k => r[k] != null && found.set(`${key}|${r[k]}`, built));
            });
        } catch (err) {
            // Resolver moja ikishindwa, feed inaendelea bila maelezo ya module hiyo
            console.error(`⚠ activity resolver "${key}" failed:`, err.message);
        }
    }));
    return found;
}

// Chambua safu moja ya AuditLog kuwa muundo wa pamoja
function parseRow(row) {
    const d = row.details && typeof row.details === 'object' ? row.details : {};
    if (d.source === 'auto') {
        const p = _parsePath(d.path || '');
        const module = d.module || p.moduleKey;
        const entityId = p.entityId || (row.entityId && row.entityId !== 'n/a' ? row.entityId : null);
        const collection = d.collection ?? p.collection ?? '';
        const extra = d.extra ?? p.extra ?? '';
        const info = { module, collection, extra, entityId, auto: true, verb: d.verb || 'update', success: d.success !== false, d };
        info.resolverKey = resolverKeyFor(info);
        return info;
    }
    // Rekodi za zamani zilizoandikwa na controllers (mf. create_user, login)
    const [rawVerb, ...rest] = String(row.action || 'activity').split('_');
    const info = {
        module: SINGULAR_TO_MODULE[row.entityType] || row.entityType, collection: '', extra: '',
        entityId: row.entityId && row.entityId !== 'n/a' ? row.entityId : null,
        auto: false, verb: (rawVerb || 'activity').toLowerCase(), success: true, d,
        manualNoun: rest.join(' ')
    };
    info.resolverKey = resolverKeyFor(info);
    return info;
}

function buildAction(info) {
    const verbText = VERB_PAST[info.verb] || cap(info.verb);
    if (info.verb === 'login') return info.success ? 'Signed in to the system' : `Failed sign-in attempt${info.d.email ? ' — ' + info.d.email : ''}`;
    if (info.verb === 'logout') return 'Signed out';
    const base = MODULE_LABELS[info.module] || (info.module || 'record').replace(/-/g, ' ');
    const sub = info.collection || info.extra;
    const noun = info.auto
        ? (sub ? `${base} ${sub.replace(/[-/]/g, ' ')}` : base)
        : (info.manualNoun ? info.manualNoun.replace(/_/g, ' ') : base);
    const denied = info.success ? '' : ' — DENIED (no permission)';
    return `${verbText} ${noun}${denied}`;
}

async function getActivityFeed(req, res) {
    try {
        const { role, userId, verb, q } = req.query;
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 200, 1), 1000);

        const from = parseDate(req.query.from) || new Date(Date.now() - 24 * 3600 * 1000);
        const to = parseDate(req.query.to);
        const createdAt = { gte: from };
        if (to) createdAt.lte = to;
        const where = { createdAt };

        // ---- idara / mtumiaji ----
        let roleIds = null, guestOnly = false;
        if (role === GUEST) guestOnly = true;
        else if (role) {
            if (!ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role.' });
            roleIds = (await prisma.user.findMany({ where: { role }, select: { id: true } })).map(u => u.id);
        }
        const uid = userId ? parseInt(userId) : null;
        if (userId && Number.isNaN(uid)) return res.status(400).json({ error: 'Invalid userId.' });

        if (guestOnly) where.userId = null;
        else if (uid && roleIds) where.userId = roleIds.includes(uid) ? uid : -1;
        else if (uid) where.userId = uid;
        else if (roleIds) where.userId = { in: roleIds };

        const rows = await prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: 3000 });

        // ---- watumiaji (bila profilePic) ----
        const ids = [...new Set(rows.map(r => r.userId).filter(Boolean))];
        const users = ids.length
            ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true, role: true, department: true } })
            : [];
        const userMap = new Map(users.map(u => [u.id, u]));

        // ---- ondoa nakala (auto karibu na rekodi ya mkono ndani ya sekunde 3) ----
        const manualTimes = new Map();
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

        // ---- chambua + tafuta maelezo ya rekodi ----
        const infos = deduped.map(parseRow);

        // Ficha login/logout isipokuwa ombi maalum
        const keep = deduped.map((r, i) => i).filter(i => {
            const v = infos[i].verb;
            if (verb === 'login') return v === 'login';
            return !HIDDEN_BY_DEFAULT.includes(v);
        });

        const entities = await resolveEntities(keep.map(i => infos[i]));

        let items = keep.map(i => {
            const r = deduped[i], info = infos[i], d = info.d;
            const u = userMap.get(r.userId);
            const resolved = info.resolverKey && info.entityId ? entities.get(`${info.resolverKey}|${info.entityId}`) : null;

            const subject = resolved?.subject || d.ref || (info.entityId ? `#${info.entityId}` : '');
            const facts = (resolved?.facts || []).map(([label, value]) => ({ label, value }));
            const changed = info.verb === 'update' && Array.isArray(d.bodyKeys)
                ? d.bodyKeys.filter(k => !NOISE_FIELDS.has(k)).map(words) : [];

            return {
                id: r.id,
                time: r.createdAt,
                oldest: r.createdAt,
                count: 1,
                userId: r.userId,
                userName: u?.fullName || (r.userId ? `User #${r.userId}` : (d.actor === 'login-attempt' ? 'Unknown visitor' : 'Customer / Guest')),
                role: u?.role || (r.userId ? 'Unknown' : GUEST),
                department: ROLE_DEPT[u?.role] || u?.department || (r.userId ? 'Unknown' : ROLE_DEPT.Guest),
                module: info.module,
                verb: info.verb,
                action: buildAction(info),
                subject,
                facts,
                note: d.note || null,
                changed,
                success: info.success,
                entityId: info.entityId,
                ip: r.ipAddress,
                meta: d.source === 'auto'
                    ? { method: d.method, path: d.path, status: d.statusCode, ms: d.durationMs }
                    : d
            };
        });

        // ---- unganisha vitendo vinavyojirudia (mtu mmoja, kitu kimoja, ndani ya dk 2) ----
        const lastByKey = new Map();
        const merged = [];
        items.forEach(it => {
            const key = [it.userId, it.module, it.verb, it.entityId || '', it.success].join('|');
            const prev = lastByKey.get(key);
            if (prev && new Date(prev.oldest) - new Date(it.time) <= 120000) {
                prev.count += 1;
                prev.oldest = it.time;
                if (!prev.note && it.note) prev.note = it.note;
            } else {
                lastByKey.set(key, it);
                merged.push(it);
            }
        });
        items = merged;

        // ---- vichujio ----
        if (verb && verb !== 'login') {
            items = items.filter(i => verb === 'other' ? !MAIN_VERBS.includes(i.verb) : i.verb === verb);
        }
        if (q) {
            const needle = String(q).toLowerCase();
            items = items.filter(i =>
                `${i.userName} ${i.role} ${i.action} ${i.subject} ${i.note || ''} ${i.facts.map(f => f.value).join(' ')}`.toLowerCase().includes(needle)
            );
        }

        // ---- muhtasari ----
        const byRole = {}, byUser = {};
        let total = 0;
        items.forEach(i => {
            total += i.count;
            byRole[i.role] = (byRole[i.role] || 0) + i.count;
            const key = i.userId ?? 'guest';
            byUser[key] = byUser[key] || { name: i.userName, role: i.role, count: 0 };
            byUser[key].count += i.count;
        });

        res.json({
            items: items.slice(0, limit),
            summary: { total, activeUsers: Object.keys(byUser).filter(k => k !== 'guest').length, byRole, byUser },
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