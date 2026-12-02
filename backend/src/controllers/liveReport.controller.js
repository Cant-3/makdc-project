
const { prisma } = require('../config/database');

const TZ_MS = 3 * 3600 * 1000;
const DAY = 86400000;
const PALETTE = ['#0288D1', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#14b8a6', '#ec4899', '#64748b'];

const num = v => Number(v || 0);
const tsh = v => 'TSh ' + Math.round(num(v)).toLocaleString('en-US');
const int = v => Math.round(num(v)).toLocaleString('en-US');
const pct = (cur, prev) => (num(prev) > 0 ? Number((((num(cur) - num(prev)) / num(prev)) * 100).toFixed(1)) : null);
const trendWords = d => (d === null ? '' : d === 0 ? ' (unchanged from the previous period)' : d > 0 ? ` (up ${d}% on the previous period)` : ` (down ${Math.abs(d)}% on the previous period)`);
const safe = async (label, fn, fallback) => {
    try { return await fn(); } catch (e) { console.error(`⚠ liveReport [${label}] failed:`, e.message); return fallback; }
};

// ---------------------------------------------------------------
// Kipindi + buckets za trend
// ---------------------------------------------------------------
function resolveRange(q) {
    let to = q.to ? new Date(q.to) : new Date();
    let from = q.from ? new Date(q.from) : null;
    if (isNaN(to)) to = new Date();
    if (!from || isNaN(from)) {
        const eat = new Date(Date.now() + TZ_MS);
        from = new Date(Date.UTC(eat.getUTCFullYear(), eat.getUTCMonth(), 1) - TZ_MS);
    }
    if (from > to) [from, to] = [to, from];
    if (to - from > 400 * DAY) from = new Date(to.getTime() - 400 * DAY);
    const span = to - from + 1;
    const prevTo = new Date(from.getTime() - 1);
    const prevFrom = new Date(prevTo.getTime() - span + 1);
    return { from, to, prevFrom, prevTo };
}

function makeBuckets(from, to) {
    const days = Math.ceil((to - from) / DAY) + 1;
    const monthly = days > 62;
    const keyOf = d => {
        const k = new Date(new Date(d).getTime() + TZ_MS).toISOString().slice(0, 10);
        return monthly ? k.slice(0, 7) : k;
    };
    const keys = [];
    const seen = new Set();
    for (let t = from.getTime(); t <= to.getTime(); t += DAY) {
        const k = keyOf(t);
        if (!seen.has(k)) { seen.add(k); keys.push(k); }
    }
    const last = keyOf(to);
    if (!seen.has(last)) keys.push(last);
    const label = k => monthly
        ? new Date(k + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
        : new Date(k + 'T00:00:00Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
    const empty = () => Object.fromEntries(keys.map(k => [k, 0]));
    return { keys, keyOf, labels: keys.map(label), monthly, empty, arr: m => keys.map(k => Math.round(m[k] * 100) / 100) };
}

const periodLabel = (from, to) => {
    const f = d => new Date(new Date(d).getTime() + TZ_MS).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
    return `${f(from)} — ${f(to)}`;
};

// ---------------------------------------------------------------
// Vyanzo vya pamoja
// ---------------------------------------------------------------
// Malipo ya wateja yaliyothibitishwa kwenye kipindi (msingi wa pesa taslimu)
async function collectedOrders(from, to) {
    return prisma.order.findMany({
        where: {
            OR: [
                { paymentVerifiedAt: { gte: from, lte: to } },
                // Orders zilizolipwa ambazo paymentVerifiedAt haikuwekwa: tumia updatedAt
                { paymentVerifiedAt: null, status: { in: ['paid', 'delivered', 'completed'] }, updatedAt: { gte: from, lte: to } }
            ]
        },
        select: { totalAmount: true, paymentVerifiedAt: true, updatedAt: true }
    });
}

// Daftari la pesa bila pande za Fund Transfer
async function ledger(from, to) {
    const [rows, transfers] = await Promise.all([
        prisma.transaction.findMany({
            where: { createdAt: { gte: from, lte: to } },
            select: { transactionId: true, type: true, amount: true, source: true, createdAt: true }
        }),
        prisma.fundTransfer.findMany({
            where: { executedAt: { gte: from, lte: to } },
            select: { transactionOutId: true, transactionInId: true, amount: true }
        }).catch(() => [])
    ]);
    const legs = new Set();
    transfers.forEach(t => { if (t.transactionOutId) legs.add(t.transactionOutId); if (t.transactionInId) legs.add(t.transactionInId); });
    const real = rows.filter(r => !legs.has(r.transactionId));
    return { rows: real, internalLegs: rows.length - real.length, transfers };
}

const sumBy = (rows, type) => rows.filter(r => String(r.type).toUpperCase() === type).reduce((s, r) => s + num(r.amount), 0);

// Vitu vinavyosubiri idhini SASA (snapshot, si kwa kipindi)
async function computePendingSnapshot() {
    const defs = [
        ['Company payments', 'companyPayment', 'amount'],
        ['Payrolls', 'payroll', 'totalAmount'],
        ['Fund transfers', 'fundTransfer', 'amount'],
        ['Procurement requests', 'procurementRequest', 'totalAmount'],
        ['Budgets', 'masterBudget', 'totalAmount'],
        ['Company accounts', 'companyAccount', null]
    ];
    const rows = [];
    await Promise.all(defs.map(([label, model, field]) => safe(`pending:${label}`, async () => {
        const g = await prisma[model].groupBy({
            by: ['status'],
            _count: { _all: true },
            ...(field ? { _sum: { [field]: true } } : {})
        });
        g.forEach(x => {
            if (String(x.status).toLowerCase().includes('pending')) {
                rows.push({ label, status: x.status, count: x._count._all, amount: field ? num(x._sum[field]) : null });
            }
        });
    }, null)));
    rows.sort((a, b) => (b.amount || 0) - (a.amount || 0) || b.count - a.count);
    const awaitingCeo = rows.filter(r => String(r.status).toLowerCase().includes('ceo'));
    return {
        rows,
        ceoCount: awaitingCeo.reduce((s, r) => s + r.count, 0),
        ceoAmount: awaitingCeo.reduce((s, r) => s + (r.amount || 0), 0)
    };
}

// Inahesabiwa mara moja kwa kila ombi (All Departments inaitumia mara mbili)
function pendingSnapshot(R) {
    if (!R._pending) R._pending = computePendingSnapshot();
    return R._pending;
}

// ================================================================
// SALES
// ================================================================
async function salesReport(R, B) {
    const [orders, prevAgg, collected, prevCollected, awaiting, items, deliveredCount] = await Promise.all([
        prisma.order.findMany({
            where: { createdAt: { gte: R.from, lte: R.to } },
            select: { status: true, totalAmount: true, createdAt: true }
        }),
        prisma.order.aggregate({
            where: { createdAt: { gte: R.prevFrom, lte: R.prevTo }, status: { not: 'rejected' } },
            _sum: { totalAmount: true }, _count: true
        }),
        collectedOrders(R.from, R.to),
        collectedOrders(R.prevFrom, R.prevTo),
        prisma.order.findMany({
            where: { status: { in: ['awaiting-payment', 'postpaid-approved'] } },
            select: { totalAmount: true, paymentDeadline: true }
        }),
        prisma.orderItem.findMany({
            where: { order: { createdAt: { gte: R.from, lte: R.to }, status: { not: 'rejected' } } },
            select: { productName: true, quantity: true, subtotal: true }
        }),
        prisma.order.count({ where: { deliveredAt: { gte: R.from, lte: R.to } } })
    ]);

    const live = orders.filter(o => o.status !== 'rejected');
    const salesValue = live.reduce((s, o) => s + num(o.totalAmount), 0);
    const collectedTotal = collected.reduce((s, o) => s + num(o.totalAmount), 0);
    const prevCollectedTotal = prevCollected.reduce((s, o) => s + num(o.totalAmount), 0);
    const outstanding = awaiting.reduce((s, o) => s + num(o.totalAmount), 0);
    const overdue = awaiting.filter(o => o.paymentDeadline && new Date(o.paymentDeadline) < new Date());
    const overdueAmt = overdue.reduce((s, o) => s + num(o.totalAmount), 0);

    const byStatus = {};
    orders.forEach(o => { byStatus[o.status] = (byStatus[o.status] || 0) + 1; });
    const rejected = byStatus.rejected || 0;

    const prodMap = {};
    items.forEach(i => {
        const p = prodMap[i.productName] || (prodMap[i.productName] = { name: i.productName, qty: 0, revenue: 0 });
        p.qty += num(i.quantity); p.revenue += num(i.subtotal);
    });
    const topProducts = Object.values(prodMap).sort((a, b) => b.revenue - a.revenue).slice(0, 8);

    // trend
    const ordersByDay = B.empty(), collectedByDay = B.empty();
    live.forEach(o => { const k = B.keyOf(o.createdAt); if (k in ordersByDay) ordersByDay[k] += 1; });
    collected.forEach(o => { const k = B.keyOf(o.paymentVerifiedAt || o.updatedAt); if (k in collectedByDay) collectedByDay[k] += num(o.totalAmount); });

    const salesDelta = pct(salesValue, prevAgg._sum.totalAmount);
    const collDelta = pct(collectedTotal, prevCollectedTotal);

    const narrative = [];
    if (!live.length && !collected.length) {
        narrative.push('Sales recorded no orders and no verified customer payments in this period.');
    } else {
        narrative.push(`Sales received ${int(live.length)} order(s) worth ${tsh(salesValue)}${trendWords(salesDelta)}${rejected ? `; ${rejected} order(s) were rejected` : ''}.`);
        narrative.push(`${tsh(collectedTotal)} was collected from verified customer payments${trendWords(collDelta)}.`);
    }
    if (awaiting.length) narrative.push(`${tsh(outstanding)} is still outstanding across ${awaiting.length} order(s) awaiting payment${overdue.length ? `, of which ${overdue.length} order(s) worth ${tsh(overdueAmt)} are past their payment deadline` : ''}.`);
    if (deliveredCount) narrative.push(`${deliveredCount} order(s) were delivered to customers.`);
    if (topProducts[0]) narrative.push(`Best-selling product by value: ${topProducts[0].name} (${int(topProducts[0].qty)} units, ${tsh(topProducts[0].revenue)}).`);

    const statusLabels = Object.keys(byStatus);
    return {
        raw: { salesValue, collectedTotal, outstanding, orderCount: live.length, byStatus, collectedByDay },
        kpis: [
            { icon: '🛒', label: 'Sales Value', value: salesValue, format: 'money', tone: 'primary', delta: salesDelta, sub: `${int(live.length)} order(s)` },
            { icon: '💰', label: 'Collected', value: collectedTotal, format: 'money', tone: 'green', delta: collDelta, sub: 'verified payments' },
            { icon: '⏳', label: 'Outstanding', value: outstanding, format: 'money', tone: overdue.length ? 'red' : 'gold', sub: `${awaiting.length} order(s) awaiting payment` },
            { icon: '📦', label: 'Delivered', value: deliveredCount, format: 'number', tone: 'primary', sub: 'in this period' }
        ],
        narrative,
        table: [{
            name: '🛒 Sales Orders', count: live.length, value: collectedTotal, valueFormat: 'money',
            notes: `${(byStatus.paid || 0) + (byStatus.completed || 0) + (byStatus.delivered || 0)} paid/delivered, ${byStatus.pending || 0} pending, ${rejected} rejected · Outstanding ${tsh(outstanding)}`
        }],
        sections: [{
            title: '🏆 Top Products', columns: ['Product', 'Units', 'Revenue'],
            rows: topProducts.map(p => [p.name, int(p.qty), tsh(p.revenue)])
        }],
        charts: [
            { title: '📈 Orders vs Money Collected', type: 'line', format: 'mixed',
              labels: B.labels,
              datasets: [
                  { label: 'Collected (TSh)', data: B.arr(collectedByDay), color: '#16a34a', yAxis: 'money' },
                  { label: 'New orders', data: B.arr(ordersByDay), color: '#0288D1', yAxis: 'count' }
              ] },
            { title: '🎯 Order Status', type: 'doughnut', format: 'number', labels: statusLabels,
              datasets: [{ label: 'Orders', data: statusLabels.map(s => byStatus[s]), colors: PALETTE }] },
            { title: '🏆 Top Products (revenue)', type: 'bar', format: 'money', labels: topProducts.map(p => p.name),
              datasets: [{ label: 'Revenue', data: topProducts.map(p => Math.round(p.revenue)), colors: [PALETTE[0]] }] },
            { title: '💳 Collected vs Outstanding', type: 'doughnut', format: 'money', labels: ['Collected (period)', 'Outstanding now'],
              datasets: [{ label: 'TSh', data: [Math.round(collectedTotal), Math.round(outstanding)], colors: ['#16a34a', '#f59e0b'] }] }
        ],
        checks: []
    };
}

// ================================================================
// FINANCE
// ================================================================
async function financeReport(R, B) {
    const [cur, prev, resources, companyPaid, payrollPaid, transfersDone, pending, salesCollected] = await Promise.all([
        ledger(R.from, R.to),
        ledger(R.prevFrom, R.prevTo),
        prisma.financialResource.findMany({ where: { status: 'active' }, select: { name: true, category: true, amount: true, currency: true } }),
        prisma.companyPayment.aggregate({ where: { paidAt: { gte: R.from, lte: R.to } }, _sum: { amount: true }, _count: true }),
        prisma.payroll.aggregate({ where: { paidAt: { gte: R.from, lte: R.to } }, _sum: { totalAmount: true }, _count: true }),
        prisma.fundTransfer.aggregate({ where: { executedAt: { gte: R.from, lte: R.to } }, _sum: { amount: true }, _count: true }),
        pendingSnapshot(R),
        collectedOrders(R.from, R.to)
    ]);

    const inflow = sumBy(cur.rows, 'INFLOW');
    const outflow = sumBy(cur.rows, 'OUTFLOW');
    const net = inflow - outflow;
    const prevIn = sumBy(prev.rows, 'INFLOW');
    const prevOut = sumBy(prev.rows, 'OUTFLOW');

    const tzs = resources.filter(r => !r.currency || r.currency === 'TZS');
    const otherCur = resources.filter(r => r.currency && r.currency !== 'TZS');
    const balance = tzs.reduce((s, r) => s + num(r.amount), 0);
    const byCat = {};
    tzs.forEach(r => { byCat[r.category] = (byCat[r.category] || 0) + num(r.amount); });
    const catKeys = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);

    const bySource = {};
    cur.rows.forEach(r => {
        const s = bySource[r.source] || (bySource[r.source] = { source: r.source, inflow: 0, outflow: 0, count: 0 });
        if (String(r.type).toUpperCase() === 'INFLOW') s.inflow += num(r.amount); else s.outflow += num(r.amount);
        s.count += 1;
    });
    const sources = Object.values(bySource).sort((a, b) => (b.inflow + b.outflow) - (a.inflow + a.outflow));
    const outSources = sources.filter(s => s.outflow > 0).sort((a, b) => b.outflow - a.outflow);

    const inByDay = B.empty(), outByDay = B.empty();
    cur.rows.forEach(r => {
        const k = B.keyOf(r.createdAt);
        if (!(k in inByDay)) return;
        if (String(r.type).toUpperCase() === 'INFLOW') inByDay[k] += num(r.amount); else outByDay[k] += num(r.amount);
    });

    const pendingByLabel = pending.rows.map(p => `${p.label}: ${p.count}`).slice(0, 4).join(', ');
    const narrative = [];
    if (!cur.rows.length) {
        narrative.push('No money movements were recorded in the finance ledger during this period.');
    } else {
        narrative.push(`Cash received was ${tsh(inflow)}${trendWords(pct(inflow, prevIn))} and cash paid out was ${tsh(outflow)}${trendWords(pct(outflow, prevOut))}, giving a net movement of ${net < 0 ? '−' : ''}${tsh(Math.abs(net))}.`);
        if (outSources[0]) narrative.push(`The largest outflow category was ${outSources[0].source} at ${tsh(outSources[0].outflow)} (${Math.round((outSources[0].outflow / (outflow || 1)) * 100)}% of all cash paid out).`);
    }
    if (num(companyPaid._count) || num(payrollPaid._count)) {
        narrative.push(`Documents marked paid in this period: ${companyPaid._count} company payment(s) worth ${tsh(companyPaid._sum.amount)} and ${payrollPaid._count} payroll(s) worth ${tsh(payrollPaid._sum.totalAmount)}.`);
    }
    if (transfersDone._count) narrative.push(`${transfersDone._count} internal fund transfer(s) worth ${tsh(transfersDone._sum.amount)} were executed; these move money between accounts and are not counted as income or expense.`);
    narrative.push(`Company funds currently stand at ${tsh(balance)} across ${tzs.length} active resource(s).`);
    if (pending.rows.length) narrative.push(`Awaiting approval right now: ${pendingByLabel}${pending.ceoCount ? `. ${pending.ceoCount} item(s) worth ${tsh(pending.ceoAmount)} are waiting for the CEO` : ''}.`);

    // Ukaguzi wa ulinganifu — kuonyesha kasoro badala ya kuzificha
    const checks = [];
    const collectedTotal = salesCollected.reduce((s, o) => s + num(o.totalAmount), 0);
    const ledgerSales = (bySource.SALES ? bySource.SALES.inflow : 0);
    if (collectedTotal > 0 && Math.abs(collectedTotal - ledgerSales) > Math.max(1000, collectedTotal * 0.01)) {
        checks.push(`Customer payments verified in Sales (${tsh(collectedTotal)}) differ from SALES inflows in the finance ledger (${tsh(ledgerSales)}). Please reconcile.`);
    }
    if (num(companyPaid._count) > 0 && outflow === 0) checks.push('Company payments are marked paid but the ledger shows no outflows for this period.');
    if (cur.internalLegs) checks.push(`${cur.internalLegs} ledger entr${cur.internalLegs === 1 ? 'y' : 'ies'} from fund transfers were excluded from cash in/out.`);
    if (otherCur.length) checks.push(`${otherCur.length} resource(s) in other currencies are not included in the TSh balance.`);

    return {
        raw: { inflow, outflow, net, balance, outByDay, bySource: outSources, pending },
        kpis: [
            { icon: '📥', label: 'Cash In', value: inflow, format: 'money', tone: 'green', delta: pct(inflow, prevIn), sub: `${cur.rows.filter(r => String(r.type).toUpperCase() === 'INFLOW').length} entries` },
            { icon: '📤', label: 'Cash Out', value: outflow, format: 'money', tone: 'red', delta: pct(outflow, prevOut), invertDelta: true, sub: `${cur.rows.filter(r => String(r.type).toUpperCase() === 'OUTFLOW').length} entries` },
            { icon: '⚖️', label: 'Net Movement', value: net, format: 'money', tone: net >= 0 ? 'green' : 'red', sub: 'cash in − cash out' },
            { icon: '🏦', label: 'Funds Available', value: balance, format: 'money', tone: 'primary', sub: `${tzs.length} active resource(s)` },
            { icon: '🕓', label: 'Awaiting CEO', value: pending.ceoCount, format: 'number', tone: pending.ceoCount ? 'gold' : 'green', sub: pending.ceoCount ? tsh(pending.ceoAmount) : 'nothing pending' }
        ],
        narrative,
        table: [
            { name: '📥 Cash In (ledger)', count: cur.rows.filter(r => String(r.type).toUpperCase() === 'INFLOW').length, value: inflow, valueFormat: 'money', notes: sources.filter(s => s.inflow > 0).slice(0, 3).map(s => `${s.source} ${tsh(s.inflow)}`).join(' · ') || '—' },
            { name: '📤 Cash Out (ledger)', count: cur.rows.filter(r => String(r.type).toUpperCase() === 'OUTFLOW').length, value: outflow, valueFormat: 'money', notes: outSources.slice(0, 3).map(s => `${s.source} ${tsh(s.outflow)}`).join(' · ') || '—' },
            { name: '🧾 Company payments paid', count: companyPaid._count, value: num(companyPaid._sum.amount), valueFormat: 'money', notes: 'marked paid in period' },
            { name: '👥 Payrolls paid', count: payrollPaid._count, value: num(payrollPaid._sum.totalAmount), valueFormat: 'money', notes: 'marked paid in period' },
            { name: '🔁 Fund transfers (internal)', count: transfersDone._count, value: num(transfersDone._sum.amount), valueFormat: 'money', notes: 'not income or expense' }
        ],
        sections: [
            { title: '📊 Money by Source', columns: ['Source', 'Cash In', 'Cash Out', 'Entries'],
              rows: sources.map(s => [s.source, tsh(s.inflow), tsh(s.outflow), int(s.count)]) },
            { title: '🏦 Funds by Account Type (now)', columns: ['Type', 'Balance'],
              rows: catKeys.map(c => [c, tsh(byCat[c])]) },
            { title: '🕓 Awaiting Approval (now)', columns: ['Item', 'Status', 'Count', 'Amount'],
              rows: pending.rows.map(p => [p.label, p.status, int(p.count), p.amount === null ? '—' : tsh(p.amount)]) }
        ],
        charts: [
            { title: '📈 Cash In vs Cash Out', type: 'line', format: 'money', labels: B.labels,
              datasets: [
                  { label: 'Cash In', data: B.arr(inByDay), color: '#16a34a' },
                  { label: 'Cash Out', data: B.arr(outByDay), color: '#ef4444' }
              ] },
            { title: '📤 Cash Out by Source', type: 'doughnut', format: 'money', labels: outSources.map(s => s.source),
              datasets: [{ label: 'TSh', data: outSources.map(s => Math.round(s.outflow)), colors: PALETTE }] },
            { title: '🏦 Funds by Account Type', type: 'bar', format: 'money', labels: catKeys,
              datasets: [{ label: 'Balance', data: catKeys.map(c => Math.round(byCat[c])), colors: [PALETTE[0]] }] },
            { title: '🕓 Awaiting Approval (amount)', type: 'bar', format: 'money', labels: pending.rows.map(p => `${p.label} · ${p.status}`),
              datasets: [{ label: 'TSh', data: pending.rows.map(p => Math.round(p.amount || 0)), colors: ['#f59e0b'] }] }
        ],
        checks
    };
}

// ================================================================
// PROCUREMENT
// ================================================================
async function procurementReport(R, B) {
    const [reqs, prevAgg, paid, pending] = await Promise.all([
        prisma.procurementRequest.findMany({
            where: { createdAt: { gte: R.from, lte: R.to } },
            select: { status: true, totalAmount: true, department: true, createdAt: true }
        }),
        prisma.procurementRequest.aggregate({ where: { createdAt: { gte: R.prevFrom, lte: R.prevTo } }, _sum: { totalAmount: true }, _count: true }),
        prisma.procurementRequest.aggregate({ where: { paidAt: { gte: R.from, lte: R.to } }, _sum: { totalAmount: true }, _count: true }),
        pendingSnapshot(R)
    ]);

    const total = reqs.reduce((s, r) => s + num(r.totalAmount), 0);
    const byStatus = {}, byDept = {};
    reqs.forEach(r => {
        byStatus[r.status] = (byStatus[r.status] || 0) + 1;
        const d = r.department || 'Unassigned';
        const x = byDept[d] || (byDept[d] = { name: d, count: 0, value: 0 });
        x.count += 1; x.value += num(r.totalAmount);
    });
    const depts = Object.values(byDept).sort((a, b) => b.value - a.value).slice(0, 8);
    const pendProc = pending.rows.filter(r => r.label === 'Procurement requests');
    const pendCeo = pendProc.filter(r => String(r.status).toLowerCase().includes('ceo')).reduce((s, r) => ({ c: s.c + r.count, a: s.a + (r.amount || 0) }), { c: 0, a: 0 });
    const pendAll = pendProc.reduce((s, r) => ({ c: s.c + r.count, a: s.a + (r.amount || 0) }), { c: 0, a: 0 });

    const cntByDay = B.empty(), valByDay = B.empty();
    reqs.forEach(r => { const k = B.keyOf(r.createdAt); if (k in cntByDay) { cntByDay[k] += 1; valByDay[k] += num(r.totalAmount); } });

    const delta = pct(total, prevAgg._sum.totalAmount);
    const narrative = [];
    if (!reqs.length) narrative.push('Procurement raised no new requests in this period.');
    else narrative.push(`Procurement raised ${int(reqs.length)} request(s) worth ${tsh(total)}${trendWords(delta)}.`);
    narrative.push(paid._count ? `${paid._count} request(s) worth ${tsh(paid._sum.totalAmount)} were paid in this period.` : 'No procurement requests were paid in this period.');
    if (pendAll.c) narrative.push(`${pendAll.c} request(s) worth ${tsh(pendAll.a)} are still awaiting approval${pendCeo.c ? `, ${pendCeo.c} of them (${tsh(pendCeo.a)}) with the CEO` : ''}.`);

    const statusKeys = Object.keys(byStatus);
    return {
        raw: { count: reqs.length, total, paid: num(paid._sum.totalAmount) },
        kpis: [
            { icon: '📋', label: 'Requests Raised', value: reqs.length, format: 'number', tone: 'primary', sub: 'in this period' },
            { icon: '💵', label: 'Requested Value', value: total, format: 'money', tone: 'primary', delta: delta },
            { icon: '✅', label: 'Paid', value: num(paid._sum.totalAmount), format: 'money', tone: 'green', sub: `${paid._count} request(s)` },
            { icon: '🕓', label: 'Awaiting Approval', value: pendAll.c, format: 'number', tone: pendAll.c ? 'gold' : 'green', sub: pendAll.c ? tsh(pendAll.a) : 'nothing pending' }
        ],
        narrative,
        table: [{
            name: '📋 Procurement', count: reqs.length, value: total, valueFormat: 'money',
            notes: `${tsh(num(paid._sum.totalAmount))} paid · ${pendAll.c} awaiting approval (${pendCeo.c} with CEO)`
        }],
        sections: [{
            title: '🏢 Requests by Department', columns: ['Department', 'Requests', 'Value'],
            rows: depts.map(d => [d.name, int(d.count), tsh(d.value)])
        }],
        charts: [
            { title: '📈 Requests Raised', type: 'line', format: 'mixed', labels: B.labels,
              datasets: [
                  { label: 'Value (TSh)', data: B.arr(valByDay), color: '#0288D1', yAxis: 'money' },
                  { label: 'Requests', data: B.arr(cntByDay), color: '#f59e0b', yAxis: 'count' }
              ] },
            { title: '🎯 Requests by Status', type: 'doughnut', format: 'number', labels: statusKeys,
              datasets: [{ label: 'Requests', data: statusKeys.map(s => byStatus[s]), colors: PALETTE }] },
            { title: '🏢 Value by Department', type: 'bar', format: 'money', labels: depts.map(d => d.name),
              datasets: [{ label: 'Value', data: depts.map(d => Math.round(d.value)), colors: [PALETTE[4]] }] },
            { title: '💳 Paid vs Awaiting Approval', type: 'doughnut', format: 'money', labels: ['Paid (period)', 'Awaiting approval'],
              datasets: [{ label: 'TSh', data: [Math.round(num(paid._sum.totalAmount)), Math.round(pendAll.a)], colors: ['#16a34a', '#f59e0b'] }] }
        ],
        checks: []
    };
}

// ================================================================
// PRODUCTION
// ================================================================
async function productionReport(R, B) {
    const [batches, prevAgg] = await Promise.all([
        prisma.productionBatch.findMany({
            where: { productionDate: { gte: R.from, lte: R.to }, status: { notIn: ['draft', 'cancelled'] } },
            select: {
                quantityProduced: true, quantityGood: true, quantityDamaged: true, qcStatus: true,
                releasedToSales: true, productionDate: true, product: { select: { name: true } }
            }
        }),
        prisma.productionBatch.aggregate({ where: { productionDate: { gte: R.prevFrom, lte: R.prevTo }, status: { notIn: ['draft', 'cancelled'] } }, _sum: { quantityProduced: true } })
    ]);

    const produced = batches.reduce((s, b) => s + num(b.quantityProduced), 0);
    const good = batches.reduce((s, b) => s + num(b.quantityGood), 0);
    const damaged = batches.reduce((s, b) => s + num(b.quantityDamaged), 0);
    const waste = produced > 0 ? Number(((damaged / produced) * 100).toFixed(1)) : 0;
    const released = batches.filter(b => b.releasedToSales).length;

    const qc = {}, byProduct = {};
    const prodByDay = B.empty();
    batches.forEach(b => {
        const q = b.qcStatus || 'not checked';
        qc[q] = (qc[q] || 0) + 1;
        const n = b.product?.name || 'Unknown product';
        const p = byProduct[n] || (byProduct[n] = { name: n, batches: 0, produced: 0, good: 0, damaged: 0 });
        p.batches += 1; p.produced += num(b.quantityProduced); p.good += num(b.quantityGood); p.damaged += num(b.quantityDamaged);
        const k = B.keyOf(b.productionDate); if (k in prodByDay) prodByDay[k] += num(b.quantityProduced);
    });
    const products = Object.values(byProduct).sort((a, b) => b.produced - a.produced);
    const delta = pct(produced, prevAgg._sum.quantityProduced);

    const narrative = [];
    if (!batches.length) narrative.push('No production batches were recorded in this period.');
    else {
        narrative.push(`Production completed ${int(batches.length)} batch(es) totalling ${int(produced)} unit(s)${trendWords(delta)}: ${int(good)} good and ${int(damaged)} damaged (waste rate ${waste}%).`);
        narrative.push(`${released} of ${batches.length} batch(es) have been released to Sales.`);
        if (products[0]) narrative.push(`Highest output: ${products[0].name} with ${int(products[0].produced)} unit(s).`);
        if (waste >= 10) narrative.push(`The waste rate of ${waste}% is high and may need attention.`);
    }

    const qcKeys = Object.keys(qc);
    return {
        raw: { produced, good, damaged, waste, batches: batches.length },
        kpis: [
            { icon: '🏭', label: 'Units Produced', value: produced, format: 'number', tone: 'primary', delta, sub: `${batches.length} batch(es)` },
            { icon: '✅', label: 'Good Units', value: good, format: 'number', tone: 'green' },
            { icon: '♻️', label: 'Waste Rate', value: waste, format: 'percent', tone: waste >= 10 ? 'red' : 'gold', sub: `${int(damaged)} damaged` },
            { icon: '🚚', label: 'Released to Sales', value: released, format: 'number', tone: 'primary', sub: 'batches' }
        ],
        narrative,
        table: [{
            name: '🏭 Production', count: batches.length, value: produced, valueFormat: 'units',
            notes: `${waste}% waste · ${released} batch(es) released`
        }],
        sections: [{
            title: '📦 Output by Product', columns: ['Product', 'Batches', 'Produced', 'Good', 'Damaged'],
            rows: products.map(p => [p.name, int(p.batches), int(p.produced), int(p.good), int(p.damaged)])
        }],
        charts: [
            { title: '📈 Units Produced', type: 'line', format: 'number', labels: B.labels,
              datasets: [{ label: 'Units', data: B.arr(prodByDay), color: '#0288D1' }] },
            { title: '🔬 QC Status (batches)', type: 'doughnut', format: 'number', labels: qcKeys,
              datasets: [{ label: 'Batches', data: qcKeys.map(k => qc[k]), colors: PALETTE }] },
            { title: '📦 Output by Product', type: 'bar', format: 'number', labels: products.map(p => p.name),
              datasets: [{ label: 'Produced', data: products.map(p => Math.round(p.produced)), colors: [PALETTE[1]] }] },
            { title: '♻️ Good vs Damaged', type: 'doughnut', format: 'number', labels: ['Good units', 'Damaged'],
              datasets: [{ label: 'Units', data: [Math.round(good), Math.round(damaged)], colors: ['#22c55e', '#ef4444'] }] }
        ],
        checks: []
    };
}

// ================================================================
// ENDPOINT
// ================================================================
const DEPT_ALIASES = { all: 'all', sales: 'Sales', finance: 'Finance', procurement: 'Procurement', production: 'Production', engineer: 'Production' };
const ROLE_DEPT = { Sales: 'Sales', Finance: 'Finance', Procurement: 'Procurement', Engineer: 'Production' };
const FULL_ACCESS = ['SuperAdmin', 'CEO', 'Manager'];

async function getLiveReport(req, res) {
    try {
        const dept = DEPT_ALIASES[String(req.query.dept || 'all').toLowerCase()];
        if (!dept) return res.status(400).json({ error: 'Invalid department.' });

        // Wakurugenzi/Manager wanaona vyote; idara nyingine zinaona yao tu
        const role = req.user?.role;
        if (!FULL_ACCESS.includes(role) && ROLE_DEPT[role] !== dept) {
            return res.status(403).json({ error: 'You can only view your own department report.' });
        }

        const R = resolveRange(req.query);
        const B = makeBuckets(R.from, R.to);

        const [sales, finance, procurement, production, staff, users] = await Promise.all([
            (dept === 'all' || dept === 'Sales') ? safe('sales', () => salesReport(R, B), null) : null,
            (dept === 'all' || dept === 'Finance') ? safe('finance', () => financeReport(R, B), null) : null,
            (dept === 'all' || dept === 'Procurement') ? safe('procurement', () => procurementReport(R, B), null) : null,
            (dept === 'all' || dept === 'Production') ? safe('production', () => productionReport(R, B), null) : null,
            dept === 'all' ? safe('staff', () => prisma.employee.count({ where: { status: { equals: 'Active', mode: 'insensitive' } } }), 0) : 0,
            dept === 'all' ? safe('users', () => prisma.user.count({ where: { status: 'Active' } }), 0) : 0
        ]);

        const failed = [];
        const parts = { Sales: sales, Finance: finance, Procurement: procurement, Production: production };
        Object.entries(parts).forEach(([k, v]) => { if ((dept === 'all' || dept === k) && !v) failed.push(k); });

        let out;
        if (dept !== 'all') {
            out = parts[dept] || { kpis: [], narrative: [], table: [], sections: [], charts: [], checks: [] };
        } else {
            const collected = sales?.raw.collectedTotal || 0;
            const cashOut = finance?.raw.outflow || 0;
            const net = collected - cashOut;
            const pending = finance?.raw.pending || { ceoCount: 0, ceoAmount: 0, rows: [] };

            const narrative = [];
            narrative.push(`Money collected from customers was ${tsh(collected)} while ${tsh(cashOut)} was paid out, a net cash result of ${net < 0 ? '−' : ''}${tsh(Math.abs(net))}.`);
            ['Sales', 'Finance', 'Procurement', 'Production'].forEach(k => {
                if (parts[k]) narrative.push(...parts[k].narrative.slice(0, k === 'Finance' ? 3 : 2));
            });

            // Chati ya pamoja: pesa iliyokusanywa dhidi ya iliyolipwa
            const collectedSeries = sales?.charts[0].datasets[0].data || B.arr(B.empty());
            const outSeries = finance?.charts[0].datasets[1].data || B.arr(B.empty());

            out = {
                kpis: [
                    { icon: '💰', label: 'Revenue Collected', value: collected, format: 'money', tone: 'primary', sub: 'verified customer payments', delta: sales?.kpis[1].delta ?? null },
                    { icon: '💸', label: 'Cash Paid Out', value: cashOut, format: 'money', tone: 'red', sub: 'from finance ledger', delta: finance?.kpis[1].delta ?? null, invertDelta: true },
                    { icon: '⚖️', label: 'Net Cash Result', value: net, format: 'money', tone: net >= 0 ? 'green' : 'red', sub: 'collected − paid out' },
                    { icon: '👥', label: 'Active Staff', value: staff, format: 'number', tone: 'gold', sub: `${users} system user(s)` },
                    { icon: '🕓', label: 'Awaiting CEO', value: pending.ceoCount, format: 'number', tone: pending.ceoCount ? 'gold' : 'green', sub: pending.ceoCount ? tsh(pending.ceoAmount) : 'nothing pending' }
                ],
                narrative,
                table: [sales, procurement, production, finance].filter(Boolean).flatMap(p => (p === finance ? p.table.slice(0, 2) : p.table)),
                sections: [
                    { title: '🕓 Awaiting Approval (now)', columns: ['Item', 'Status', 'Count', 'Amount'],
                      rows: pending.rows.map(p => [p.label, p.status, int(p.count), p.amount === null ? '—' : tsh(p.amount)]) }
                ],
                charts: [
                    { title: '📈 Money Collected vs Paid Out', type: 'line', format: 'money', labels: B.labels,
                      datasets: [
                          { label: 'Collected', data: collectedSeries, color: '#16a34a' },
                          { label: 'Paid out', data: outSeries, color: '#ef4444' }
                      ] },
                    sales?.charts[1] || { title: '🎯 Order Status', type: 'doughnut', format: 'number', labels: [], datasets: [{ label: '', data: [], colors: PALETTE }] },
                    production?.charts[3] || { title: '♻️ Good vs Damaged', type: 'doughnut', format: 'number', labels: [], datasets: [{ label: '', data: [], colors: PALETTE }] },
                    finance?.charts[1] || { title: '📤 Cash Out by Source', type: 'doughnut', format: 'money', labels: [], datasets: [{ label: '', data: [], colors: PALETTE }] }
                ],
                checks: [...(finance?.checks || [])]
            };
        }

        if (failed.length) out.checks = [...(out.checks || []), `Could not load data for: ${failed.join(', ')}. Check server logs.`];

        res.json({
            dept,
            period: { from: R.from, to: R.to, label: periodLabel(R.from, R.to), bucket: B.monthly ? 'month' : 'day' },
            previous: { from: R.prevFrom, to: R.prevTo },
            kpis: out.kpis, narrative: out.narrative, table: out.table,
            sections: out.sections, charts: out.charts, checks: out.checks || [],
            generatedAt: new Date().toISOString()
        });
    } catch (err) {
        console.error('❌ Live report error:', err);
        res.status(500).json({ error: 'Failed to generate live report.' });
    }
}

module.exports = { getLiveReport, _internal: { resolveRange, makeBuckets } };