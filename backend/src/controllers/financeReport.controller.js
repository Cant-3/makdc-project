// ================================================================
// MAK DC INVESTMENT — FINANCE REPORT CONTROLLER (TOLEO LILILOREKEBISHWA)
// ================================================================
// Mabadiliko makuu dhidi ya toleo la awali:
//  1. Uhamisho wa ndani (source 'TRANSFER') HAUHESABIWI kama mapato/matumizi.
//  2. Saa za Tanzania (UTC+3) kwenye vipindi vyote na grafu za siku.
//  3. Mauzo = oda zilizolipwa (paymentVerifiedAt) kwa kiasi cha grandTotal
//     (si oda zote). Malipo ya mteja yana status 'paid' (si 'verified').
//  4. Reconciliation ya kweli: Order <-> Payment <-> Ledger,
//     Transfer <-> OUTFLOW leg, Resource <-> Ledger, Account <-> Resource.
//  5. "Paid" kwa payroll/company payments/transfers inategemea tarehe ya
//     kulipa/kutekeleza (cash basis). "Pending" haijumuishi draft/rejected.
//  6. Opening / Closing balance ya fedha taslimu (cash + bank, TZS).
//  7. Builders za pamoja: Overall na ripoti binafsi haziwezi kutofautiana.
// Muundo wa JSON (majina ya keys) umehifadhiwa ili frontend ifanye kazi
// bila mabadiliko; sehemu mpya zimeongezwa tu.
// ================================================================

const { prisma } = require('../config/database');

// ================================================================
// CONSTANTS & HELPERS
// ================================================================
const TZ = 'Africa/Dar_es_Salaam';
const TZ_MS = 3 * 60 * 60 * 1000;               // UTC+3
const LIQUID_CATEGORIES = ['cash', 'bank'];     // fedha taslimu halisi
const WAITING = ['pending-manager', 'pending-ceo', 'approved']; // zinasubiri hatua
const TOL = 1;                                  // uvumilivu wa TSh 1

const num = (v) => Number(v || 0);
const sumBy = (arr, fn) => arr.reduce((s, x) => s + fn(x), 0);
const isTZS = (r) => !r.currency || r.currency === 'TZS';
const isTransfer = (t) => t.source === 'TRANSFER' || t.sourceModel === 'FundTransfer';
const sevOf = (diff) => (Math.abs(diff) > 100000 ? 'high' : 'medium');
const orderPayable = (o) => num(o.grandTotal || o.totalAmount);

function inRange(d, start, end) {
    if (!d) return false;
    const t = new Date(d).getTime();
    return t >= start.getTime() && t <= end.getTime();
}

// ---------- Saa za Tanzania ----------
function eatParts(date = new Date()) {
    const e = new Date(date.getTime() + TZ_MS);
    return { y: e.getUTCFullYear(), m: e.getUTCMonth(), d: e.getUTCDate(), dow: e.getUTCDay() };
}
const eatStart = (y, m, d) => new Date(Date.UTC(y, m, d, 0, 0, 0, 0) - TZ_MS);
const eatEnd = (y, m, d) => new Date(Date.UTC(y, m, d, 23, 59, 59, 999) - TZ_MS);
const dayKey = (date) => new Date(new Date(date).getTime() + TZ_MS).toISOString().slice(0, 10);
const monthKey = (date) => dayKey(date).slice(0, 7);

function formatDate(date) {
    return new Date(date).toLocaleDateString('en-GB', {
        day: '2-digit', month: 'short', year: 'numeric', timeZone: TZ
    });
}

function parseYMD(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null;
}

function calculateDateRange(period, from, to) {
    const p = eatParts();
    let startDate, endDate, label;

    if (from && to) {
        const f = parseYMD(from), t = parseYMD(to);
        if (f && t) {
            startDate = eatStart(f.y, f.m, f.d);
            endDate = eatEnd(t.y, t.m, t.d);
        } else {
            startDate = new Date(from);
            endDate = new Date(to);
        }
        label = `${formatDate(startDate)} — ${formatDate(endDate)}`;
        return { startDate, endDate, label, type: 'custom' };
    }

    switch (period) {
        case 'daily':
            startDate = eatStart(p.y, p.m, p.d);
            endDate = eatEnd(p.y, p.m, p.d);
            label = `Today — ${formatDate(startDate)}`;
            break;
        case 'weekly': {
            const back = p.dow === 0 ? 6 : p.dow - 1; // wiki inaanza Jumatatu
            startDate = eatStart(p.y, p.m, p.d - back);
            endDate = eatEnd(p.y, p.m, p.d - back + 6);
            label = `Week: ${formatDate(startDate)} — ${formatDate(endDate)}`;
            break;
        }
        case 'quarterly': {
            const q = Math.floor(p.m / 3);
            startDate = eatStart(p.y, q * 3, 1);
            endDate = eatEnd(p.y, q * 3 + 3, 0);
            label = `Q${q + 1} ${p.y}`;
            break;
        }
        case 'yearly':
            startDate = eatStart(p.y, 0, 1);
            endDate = eatEnd(p.y, 11, 31);
            label = `Year ${p.y}`;
            break;
        case 'monthly':
        default:
            startDate = eatStart(p.y, p.m, 1);
            endDate = eatEnd(p.y, p.m + 1, 0);
            label = new Date(Date.UTC(p.y, p.m, 1))
                .toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
            break;
    }
    return { startDate, endDate, label, type: period || 'monthly' };
}

// ================================================================
// LEDGER HELPERS
// ================================================================
function ledgerTotals(txns) {
    const t = {
        totalInflow: 0, totalOutflow: 0,
        salesInflow: 0, manualInflow: 0, otherInflow: 0,
        transferIn: 0, transferOut: 0, transferCount: 0,
        count: txns.length
    };
    for (const x of txns) {
        const a = num(x.amount);
        if (isTransfer(x)) {
            if (x.type === 'INFLOW') t.transferIn += a; else t.transferOut += a;
            t.transferCount += 1;
            continue;
        }
        if (x.type === 'INFLOW') {
            t.totalInflow += a;
            if (x.source === 'SALES') t.salesInflow += a;
            else if (x.source === 'MANUAL') t.manualInflow += a;
            else t.otherInflow += a;
        } else {
            t.totalOutflow += a;
        }
    }
    return t;
}

async function getBalances(startDate, endDate) {
    const resources = await prisma.financialResource.findMany({ where: { status: 'active' } });
    const tzs = resources.filter(isTZS);
    const liquid = tzs.filter((r) => LIQUID_CATEGORIES.includes(r.category));
    const liquidNow = sumBy(liquid, (r) => num(r.amount));
    const ids = liquid.map((r) => r.id);

    const netSince = async (cond) => {
        if (!ids.length) return 0;
        const rows = await prisma.transaction.groupBy({
            by: ['type'],
            where: { resourceId: { in: ids }, createdAt: cond },
            _sum: { amount: true }
        });
        return rows.reduce((n, r) => n + (r.type === 'INFLOW' ? 1 : -1) * num(r._sum.amount), 0);
    };
    const [afterStart, afterEnd] = await Promise.all([
        netSince({ gte: startDate }),
        netSince({ gt: endDate })
    ]);

    return {
        resources,
        tzs,
        totalAll: sumBy(tzs, (r) => num(r.amount)),
        liquidNow,
        opening: liquidNow - afterStart,
        closing: liquidNow - afterEnd,
        foreignCount: resources.length - tzs.length
    };
}

function groupByCategory(resources) {
    const cats = {};
    resources.forEach((r) => {
        const k = r.category || 'other';
        if (!cats[k]) cats[k] = { category: k, amount: 0, count: 0 };
        cats[k].amount += num(r.amount);
        cats[k].count += 1;
    });
    return Object.values(cats).sort((a, b) => b.amount - a.amount);
}

// Muhtasari wa hati (payroll / company payment / transfer)
function docStats(rows, { amount, paidAt, doneStatus, start, end }) {
    const created = rows.filter((r) => inRange(r.createdAt, start, end));
    const paidNow = rows.filter((r) => r.status === doneStatus && inRange(paidAt(r) || r.createdAt, start, end));
    return {
        created,
        paidNow,
        total: sumBy(created, amount),
        paidAmount: sumBy(paidNow, amount),
        pendingAmount: sumBy(created.filter((r) => WAITING.includes(r.status)), amount),
        draftAmount: sumBy(created.filter((r) => r.status === 'draft'), amount),
        rejectedAmount: sumBy(created.filter((r) => r.status === 'rejected'), amount)
    };
}

// ================================================================
// BUILDERS
// ================================================================
async function buildCashFlow({ startDate, endDate, label, type }) {
    const [transactions, bal] = await Promise.all([
        prisma.transaction.findMany({
            where: { createdAt: { gte: startDate, lte: endDate } },
            include: { resource: { select: { id: true, name: true, category: true, currency: true } } },
            orderBy: { createdAt: 'asc' }
        }),
        getBalances(startDate, endDate)
    ]);

    const tot = ledgerTotals(transactions);

    const sources = {};
    transactions.forEach((t) => {
        const src = t.source || 'OTHER';
        if (!sources[src]) sources[src] = { source: src, inflow: 0, outflow: 0, count: 0, internal: src === 'TRANSFER' };
        if (t.type === 'INFLOW') sources[src].inflow += num(t.amount); else sources[src].outflow += num(t.amount);
        sources[src].count += 1;
    });

    const resources = {};
    transactions.forEach((t) => {
        const k = t.resourceId;
        if (!resources[k]) {
            resources[k] = {
                resourceId: k, name: t.resource?.name || 'Unknown', category: t.resource?.category || 'other',
                inflow: 0, outflow: 0, transferIn: 0, transferOut: 0, count: 0
            };
        }
        const a = num(t.amount);
        if (isTransfer(t)) {
            if (t.type === 'INFLOW') resources[k].transferIn += a; else resources[k].transferOut += a;
        } else if (t.type === 'INFLOW') resources[k].inflow += a;
        else resources[k].outflow += a;
        resources[k].count += 1;
    });

    // Grafu ya siku (saa za EAT), bila uhamisho wa ndani
    const dailyMap = {};
    for (let i = 0, cur = new Date(startDate); cur <= endDate && i < 800; i += 1) {
        const key = dayKey(cur);
        dailyMap[key] = { date: key, inflow: 0, outflow: 0, net: 0 };
        cur = new Date(cur.getTime() + 24 * 60 * 60 * 1000);
    }
    transactions.forEach((t) => {
        if (isTransfer(t)) return;
        const d = dailyMap[dayKey(t.createdAt)];
        if (!d) return;
        if (t.type === 'INFLOW') d.inflow += num(t.amount); else d.outflow += num(t.amount);
        d.net = d.inflow - d.outflow;
    });

    return {
        period: { type, label, from: startDate, to: endDate },
        summary: {
            totalInflow: tot.totalInflow,
            totalOutflow: tot.totalOutflow,
            netChange: tot.totalInflow - tot.totalOutflow,
            salesInflow: tot.salesInflow,
            manualInflow: tot.manualInflow,
            otherInflow: tot.otherInflow,
            internalTransfers: { inflow: tot.transferIn, outflow: tot.transferOut, count: tot.transferCount },
            openingBalance: bal.opening,
            closingBalance: bal.closing,
            liquidBalance: bal.liquidNow,
            totalBalance: bal.totalAll,
            foreignCurrencyResources: bal.foreignCount,
            transactionCount: transactions.length,
            note: 'Uhamisho wa ndani haujahesabiwa kama mapato wala matumizi. Opening/Closing = cash + bank (TZS).'
        },
        sources: Object.values(sources).sort((a, b) => (b.inflow + b.outflow) - (a.inflow + a.outflow)),
        resources: Object.values(resources).sort((a, b) => (b.inflow + b.outflow) - (a.inflow + a.outflow)),
        dailyTrend: Object.values(dailyMap),
        _txns: transactions.length
    };
}

async function buildPayroll({ startDate, endDate, label, type }) {
    const rows = await prisma.payroll.findMany({
        where: { OR: [{ createdAt: { gte: startDate, lte: endDate } }, { paidAt: { gte: startDate, lte: endDate } }] },
        include: { items: true },
        orderBy: { createdAt: 'desc' }
    });
    const s = docStats(rows, {
        amount: (p) => num(p.totalAmount), paidAt: (p) => p.paidAt, doneStatus: 'paid', start: startDate, end: endDate
    });
    const c = s.created;
    const totalEmployees = sumBy(c, (p) => p.items?.length || 0);

    const statusBreakdown = {
        draft: c.filter((p) => p.status === 'draft').length,
        pendingManager: c.filter((p) => p.status === 'pending-manager').length,
        pendingCeo: c.filter((p) => p.status === 'pending-ceo').length,
        approved: c.filter((p) => p.status === 'approved').length,
        paid: c.filter((p) => p.status === 'paid').length,
        rejected: c.filter((p) => p.status === 'rejected').length
    };

    const monthly = {};
    c.forEach((p) => {
        const k = `${p.year}-${String(p.month).padStart(2, '0')}`;
        if (!monthly[k]) monthly[k] = { month: p.month, year: p.year, amount: 0, count: 0 };
        monthly[k].amount += num(p.totalAmount);
        monthly[k].count += 1;
    });

    return {
        period: { type, label, from: startDate, to: endDate },
        summary: {
            totalPayrolls: c.length,
            totalAmount: s.total,
            totalEmployees,
            paidAmount: s.paidAmount,
            pendingAmount: s.pendingAmount,
            draftAmount: s.draftAmount,
            rejectedAmount: s.rejectedAmount,
            averagePayroll: c.length ? Math.round(s.total / c.length) : 0
        },
        statusBreakdown,
        monthlyTrend: Object.values(monthly).sort((a, b) => (a.year * 12 + a.month) - (b.year * 12 + b.month)),
        recentPayrolls: c.slice(0, 10).map((p) => ({
            id: p.id, payrollId: p.payrollId, month: p.month, year: p.year,
            amount: num(p.totalAmount), status: p.status, employees: p.items?.length || 0, createdAt: p.createdAt
        }))
    };
}

async function buildFundTransfers({ startDate, endDate, label, type }) {
    const rows = await prisma.fundTransfer.findMany({
        where: { OR: [{ createdAt: { gte: startDate, lte: endDate } }, { executedAt: { gte: startDate, lte: endDate } }] },
        include: {
            fromAccount: { select: { id: true, name: true, accountNumber: true, type: true } },
            toAccount: { select: { id: true, name: true, accountNumber: true, type: true } }
        },
        orderBy: { createdAt: 'desc' }
    });
    const s = docStats(rows, {
        amount: (t) => num(t.amount), paidAt: (t) => t.executedAt, doneStatus: 'completed', start: startDate, end: endDate
    });
    const c = s.created;

    const statusBreakdown = {
        draft: c.filter((t) => t.status === 'draft').length,
        pendingManager: c.filter((t) => t.status === 'pending-manager').length,
        pendingCeo: c.filter((t) => t.status === 'pending-ceo').length,
        approved: c.filter((t) => t.status === 'approved').length,
        completed: c.filter((t) => t.status === 'completed').length,
        rejected: c.filter((t) => t.status === 'rejected').length
    };

    const pairs = {};
    c.filter((t) => t.status !== 'rejected').forEach((t) => {
        const k = `${t.fromAccount?.name || 'Unknown'} → ${t.toAccount?.name || 'Unknown'}`;
        if (!pairs[k]) pairs[k] = { pair: k, count: 0, amount: 0 };
        pairs[k].count += 1;
        pairs[k].amount += num(t.amount);
    });

    return {
        period: { type, label, from: startDate, to: endDate },
        summary: {
            totalTransfers: c.length,
            totalAmount: s.total,
            completedAmount: s.paidAmount,          // zilizotekelezwa ndani ya kipindi
            pendingAmount: s.pendingAmount,         // zinasubiri uidhinishaji/utekelezaji
            draftAmount: s.draftAmount,
            rejectedAmount: s.rejectedAmount,
            averageTransfer: c.length ? Math.round(s.total / c.length) : 0
        },
        statusBreakdown,
        accountPairs: Object.values(pairs).sort((a, b) => b.amount - a.amount),
        recentTransfers: c.slice(0, 10).map((t) => ({
            id: t.id, transferId: t.transferId, from: t.fromAccount?.name || '—', to: t.toAccount?.name || '—',
            amount: num(t.amount), status: t.status, createdAt: t.createdAt
        }))
    };
}

async function buildCompanyPayments({ startDate, endDate, label, type }) {
    const rows = await prisma.companyPayment.findMany({
        where: { OR: [{ createdAt: { gte: startDate, lte: endDate } }, { paidAt: { gte: startDate, lte: endDate } }] },
        orderBy: { createdAt: 'desc' }
    });
    const s = docStats(rows, {
        amount: (p) => num(p.amount), paidAt: (p) => p.paidAt, doneStatus: 'paid', start: startDate, end: endDate
    });
    const c = s.created;
    const committed = c.filter((p) => p.status !== 'rejected' && p.status !== 'draft');

    const statusBreakdown = {
        draft: c.filter((p) => p.status === 'draft').length,
        pendingManager: c.filter((p) => p.status === 'pending-manager').length,
        pendingCeo: c.filter((p) => p.status === 'pending-ceo').length,
        approved: c.filter((p) => p.status === 'approved').length,
        paid: c.filter((p) => p.status === 'paid').length,
        rejected: c.filter((p) => p.status === 'rejected').length
    };

    const types = {}, vendors = {}, monthly = {};
    committed.forEach((p) => {
        const tk = p.type || 'other';
        if (!types[tk]) types[tk] = { type: tk, amount: 0, count: 0 };
        types[tk].amount += num(p.amount); types[tk].count += 1;

        const vk = p.vendor || 'Unknown';
        if (!vendors[vk]) vendors[vk] = { vendor: vk, amount: 0, count: 0 };
        vendors[vk].amount += num(p.amount); vendors[vk].count += 1;

        const mk = monthKey(p.createdAt);
        if (!monthly[mk]) monthly[mk] = { month: Number(mk.slice(5)), year: Number(mk.slice(0, 4)), amount: 0, count: 0 };
        monthly[mk].amount += num(p.amount); monthly[mk].count += 1;
    });

    return {
        period: { type, label, from: startDate, to: endDate },
        summary: {
            totalPayments: c.length,
            totalAmount: s.total,
            paidAmount: s.paidAmount,
            pendingAmount: s.pendingAmount,
            draftAmount: s.draftAmount,
            rejectedAmount: s.rejectedAmount,
            averagePayment: c.length ? Math.round(s.total / c.length) : 0
        },
        statusBreakdown,
        byType: Object.values(types).sort((a, b) => b.amount - a.amount),
        byVendor: Object.values(vendors).sort((a, b) => b.amount - a.amount).slice(0, 15),
        monthlyTrend: Object.values(monthly).sort((a, b) => (a.year * 12 + a.month) - (b.year * 12 + b.month)),
        recentPayments: c.slice(0, 10).map((p) => ({
            id: p.id, reference: p.reference, vendor: p.vendor, type: p.type,
            amount: num(p.amount), status: p.status, createdAt: p.createdAt
        }))
    };
}

// ---------- Mauzo (cash basis: oda zilizolipwa ndani ya kipindi) ----------
async function buildSales({ startDate, endDate }) {
    const [paidOrders, createdOrders] = await Promise.all([
        prisma.order.findMany({
            where: { paymentVerifiedAt: { gte: startDate, lte: endDate }, status: { not: 'rejected' } },
            select: {
                orderId: true, grandTotal: true, totalAmount: true, receiptNumber: true,
                paymentAccountId: true, customerName: true, paymentVerifiedAt: true
            }
        }),
        prisma.order.findMany({
            where: { createdAt: { gte: startDate, lte: endDate } },
            select: { orderId: true, status: true, grandTotal: true, totalAmount: true, paymentVerifiedAt: true }
        })
    ]);

    const ids = paidOrders.map((o) => o.orderId);
    const payments = ids.length
        ? await prisma.payment.findMany({
            where: { orderId: { in: ids }, status: { in: ['paid', 'verified'] } },
            select: { orderId: true, amount: true, status: true }
        })
        : [];

    const open = createdOrders.filter((o) => o.status !== 'rejected' && !o.paymentVerifiedAt);

    return {
        paidOrders,
        payments,
        ordersCreated: createdOrders.length,
        paidCount: paidOrders.length,
        paidValue: sumBy(paidOrders, orderPayable),
        paymentsReceived: sumBy(payments, (p) => num(p.amount)),
        unpaidCreatedCount: open.length,
        unpaidCreatedValue: sumBy(open, orderPayable)
    };
}

// ---------- Reconciliation ----------
async function buildReconciliation(range, sales) {
    const { startDate, endDate } = range;
    const ids = sales.paidOrders.map((o) => o.orderId);

    const [salesTxns, transfers, transferLegs, resources] = await Promise.all([
        ids.length
            ? prisma.transaction.findMany({
                where: { source: 'SALES', type: 'INFLOW', sourceId: { in: ids } },
                select: { sourceId: true, amount: true, reference: true }
            })
            : Promise.resolve([]),
        prisma.fundTransfer.findMany({ where: { status: 'completed', executedAt: { gte: startDate, lte: endDate } } }),
        prisma.transaction.findMany({
            where: { createdAt: { gte: startDate, lte: endDate }, OR: [{ source: 'TRANSFER' }, { sourceModel: 'FundTransfer' }] },
            select: { type: true, amount: true }
        }),
        prisma.financialResource.findMany({
            where: { status: 'active' },
            select: { id: true, resourceId: true, name: true, amount: true, accountId: true }
        })
    ]);

    const discrepancies = [];
    const list = (arr) => arr.slice(0, 10).join(', ') + (arr.length > 10 ? ` … (+${arr.length - 10})` : '');

    // 1. Sales vs Payments
    const totalSales = sales.paidValue;
    const totalPaymentsReceived = sales.paymentsReceived;
    const salesVsPaymentsDiff = totalSales - totalPaymentsReceived;
    const payByOrder = {};
    sales.payments.forEach((p) => { payByOrder[p.orderId] = (payByOrder[p.orderId] || 0) + num(p.amount); });
    const noPayment = sales.paidOrders.filter((o) => !payByOrder[o.orderId]).map((o) => o.orderId);
    const mismatch = sales.paidOrders
        .filter((o) => payByOrder[o.orderId] && Math.abs(payByOrder[o.orderId] - orderPayable(o)) > TOL)
        .map((o) => o.orderId);
    if (Math.abs(salesVsPaymentsDiff) > TOL || noPayment.length || mismatch.length) {
        discrepancies.push({
            type: 'Sales vs Payments', expected: totalSales, actual: totalPaymentsReceived,
            difference: salesVsPaymentsDiff, severity: sevOf(salesVsPaymentsDiff),
            detail: [noPayment.length && `Oda bila Payment: ${list(noPayment)}`, mismatch.length && `Kiasi tofauti: ${list(mismatch)}`]
                .filter(Boolean).join(' | ') || undefined
        });
    }

    // 2. Sales vs Ledger (inapata pia nakala mbili za ledger na oda zisizo na ledger)
    const ledgerByOrder = {};
    salesTxns.forEach((t) => {
        if (!ledgerByOrder[t.sourceId]) ledgerByOrder[t.sourceId] = { sum: 0, n: 0 };
        ledgerByOrder[t.sourceId].sum += num(t.amount);
        ledgerByOrder[t.sourceId].n += 1;
    });
    const ledgerSales = sumBy(Object.values(ledgerByOrder), (x) => x.sum);
    const salesVsLedgerDiff = totalSales - ledgerSales;
    const missingLedger = ids.filter((id) => !ledgerByOrder[id]);
    const dupLedger = Object.keys(ledgerByOrder).filter((id) => ledgerByOrder[id].n > 1);
    if (Math.abs(salesVsLedgerDiff) > TOL || missingLedger.length || dupLedger.length) {
        discrepancies.push({
            type: 'Sales vs Ledger', expected: totalSales, actual: ledgerSales,
            difference: salesVsLedgerDiff, severity: sevOf(salesVsLedgerDiff),
            detail: [missingLedger.length && `Hazina ledger: ${list(missingLedger)}`, dupLedger.length && `Ledger mara mbili: ${list(dupLedger)}`]
                .filter(Boolean).join(' | ') || undefined
        });
    }

    // 3. Transfers vs Transactions (kila transfer ina legs mbili: linganisha na OUTFLOW, na pande mbili ziwe sawa)
    const totalTransfers = sumBy(transfers, (t) => num(t.amount));
    const legOut = sumBy(transferLegs.filter((t) => t.type === 'OUTFLOW'), (t) => num(t.amount));
    const legIn = sumBy(transferLegs.filter((t) => t.type === 'INFLOW'), (t) => num(t.amount));
    const transfersVsTransactionsDiff = totalTransfers - legOut;
    if (Math.abs(transfersVsTransactionsDiff) > TOL || Math.abs(legOut - legIn) > TOL) {
        discrepancies.push({
            type: 'Transfers vs Transactions', expected: totalTransfers, actual: legOut,
            difference: transfersVsTransactionsDiff, severity: sevOf(transfersVsTransactionsDiff),
            detail: Math.abs(legOut - legIn) > TOL ? `Pande mbili hazilingani: OUT ${legOut} vs IN ${legIn}` : undefined
        });
    }

    // 4. Resource vs Ledger (salio la resource lilingane na balanceAfter ya mwisho)
    const badResources = [];
    for (const r of resources) {
        const last = await prisma.transaction.findFirst({
            where: { resourceId: r.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { balanceAfter: true }
        });
        if (last && Math.abs(num(r.amount) - num(last.balanceAfter)) > TOL) {
            badResources.push({ name: r.name, resource: num(r.amount), ledger: num(last.balanceAfter) });
        }
    }
    badResources.forEach((b) => discrepancies.push({
        type: `Resource vs Ledger — ${b.name}`, expected: b.ledger, actual: b.resource,
        difference: b.ledger - b.resource, severity: sevOf(b.ledger - b.resource),
        detail: 'Salio la resource halilingani na rekodi ya mwisho ya ledger'
    }));

    // 5. Account vs Resource
    const accIds = resources.filter((r) => r.accountId).map((r) => r.accountId);
    if (accIds.length) {
        const accounts = await prisma.companyAccount.findMany({ where: { id: { in: accIds } }, select: { id: true, name: true, balance: true } });
        accounts.forEach((a) => {
            const r = resources.find((x) => x.accountId === a.id);
            if (r && Math.abs(num(a.balance) - num(r.amount)) > TOL) {
                discrepancies.push({
                    type: `Account vs Resource — ${a.name}`, expected: num(a.balance), actual: num(r.amount),
                    difference: num(a.balance) - num(r.amount), severity: sevOf(num(a.balance) - num(r.amount)),
                    detail: 'Salio la akaunti halilingani na resource yake'
                });
            }
        });
    }

    return {
        summary: {
            totalSales, totalPaymentsReceived, salesVsPaymentsDiff,
            ledgerSales, salesVsLedgerDiff,
            totalTransfers,
            totalTransferTransactions: legOut,
            transfersVsTransactionsDiff,
            discrepancyCount: discrepancies.length
        },
        discrepancies,
        salesVsPayments: { salesCount: sales.paidCount, paymentsCount: sales.payments.length }
    };
}

async function buildFinancialSummary(range) {
    const { startDate, endDate, label, type } = range;
    const [bal, transactions, approvedPayroll, approvedPayments] = await Promise.all([
        getBalances(startDate, endDate),
        prisma.transaction.findMany({ where: { createdAt: { gte: startDate, lte: endDate } } }),
        prisma.payroll.findMany({ where: { status: 'approved' }, select: { totalAmount: true } }),
        prisma.companyPayment.findMany({ where: { status: 'approved' }, select: { amount: true } })
    ]);
    const tot = ledgerTotals(transactions);
    const committed = sumBy(approvedPayroll, (p) => num(p.totalAmount)) + sumBy(approvedPayments, (p) => num(p.amount));

    return {
        period: { type, label, from: startDate, to: endDate },
        summary: {
            totalResources: bal.totalAll,
            netWorth: bal.totalAll,   // jina limehifadhiwa kwa frontend; maana: jumla ya mali (si net worth ya kihasibu)
            liquidFunds: bal.liquidNow,
            nonCashAssets: bal.totalAll - bal.liquidNow,
            committedPayments: committed,
            liquidAfterCommitments: bal.liquidNow - committed,
            openingBalance: bal.opening,
            closingBalance: bal.closing,
            totalTransactions: transactions.length,
            totalInflow: tot.totalInflow,
            totalOutflow: tot.totalOutflow,
            netChange: tot.totalInflow - tot.totalOutflow,
            internalTransfers: { inflow: tot.transferIn, outflow: tot.transferOut },
            foreignCurrencyResources: bal.foreignCount,
            note: 'netWorth = jumla ya mali (TZS) bila kutoa madeni. liquidFunds = cash + bank.'
        },
        byCategory: groupByCategory(bal.tzs),
        topResources: [...bal.tzs].sort((a, b) => num(b.amount) - num(a.amount)).slice(0, 10).map((r) => ({
            resourceId: r.resourceId, name: r.name, category: r.category, amount: num(r.amount), currency: r.currency
        }))
    };
}

// ================================================================
// HANDLERS
// ================================================================
const fail = (res, label, err) => {
    console.error(`❌ ${label} error:`, err);
    res.status(500).json({ error: `Failed to generate ${label}: ${err.message}` });
};

async function getCashFlowReport(req, res) {
    try {
        const range = calculateDateRange(req.query.period || 'monthly', req.query.from, req.query.to);
        const { _txns, ...data } = await buildCashFlow(range);
        res.json(data);
    } catch (err) { fail(res, 'cash flow report', err); }
}

async function getPayrollReport(req, res) {
    try { res.json(await buildPayroll(calculateDateRange(req.query.period || 'monthly', req.query.from, req.query.to))); }
    catch (err) { fail(res, 'payroll report', err); }
}

async function getFundTransferReport(req, res) {
    try { res.json(await buildFundTransfers(calculateDateRange(req.query.period || 'monthly', req.query.from, req.query.to))); }
    catch (err) { fail(res, 'fund transfer report', err); }
}

async function getCompanyPaymentsReport(req, res) {
    try { res.json(await buildCompanyPayments(calculateDateRange(req.query.period || 'monthly', req.query.from, req.query.to))); }
    catch (err) { fail(res, 'company payments report', err); }
}

async function getFinancialSummaryReport(req, res) {
    try { res.json(await buildFinancialSummary(calculateDateRange(req.query.period || 'monthly', req.query.from, req.query.to))); }
    catch (err) { fail(res, 'financial summary', err); }
}

async function getReconciliationReport(req, res) {
    try {
        const range = calculateDateRange(req.query.period || 'monthly', req.query.from, req.query.to);
        const sales = await buildSales(range);
        const rec = await buildReconciliation(range, sales);
        res.json({ period: { type: range.type, label: range.label, from: range.startDate, to: range.endDate }, ...rec });
    } catch (err) { fail(res, 'reconciliation report', err); }
}

async function getOverallReport(req, res) {
    try {
        const range = calculateDateRange(req.query.period || 'monthly', req.query.from, req.query.to);
        const { startDate, endDate, label, type } = range;

        const [cash, payroll, payments, transfers, summary, sales] = await Promise.all([
            buildCashFlow(range), buildPayroll(range), buildCompanyPayments(range),
            buildFundTransfers(range), buildFinancialSummary(range), buildSales(range)
        ]);
        const rec = await buildReconciliation(range, sales);

        const cf = cash.summary;
        const es = {
            netWorth: summary.summary.netWorth,
            liquidFunds: summary.summary.liquidFunds,
            totalInflow: cf.totalInflow,
            totalOutflow: cf.totalOutflow,
            netChange: cf.netChange,
            totalSales: sales.paidValue,
            totalPaymentsReceived: sales.paymentsReceived,
            salesVsPaymentsDiff: rec.summary.salesVsPaymentsDiff,
            totalPayrollAmount: payroll.summary.totalAmount,
            paidPayrollAmount: payroll.summary.paidAmount,
            totalCompanyPayments: payments.summary.totalAmount,
            paidCompanyPayments: payments.summary.paidAmount,
            totalTransfers: transfers.summary.totalAmount,
            completedTransfers: transfers.summary.completedAmount,
            totalOrders: sales.ordersCreated,
            paidOrders: sales.paidCount
        };

        const salesBlock = {
            totalOrders: sales.ordersCreated,
            paidOrders: sales.paidCount,
            totalSales: sales.paidValue,
            totalPaymentsReceived: sales.paymentsReceived,
            difference: rec.summary.salesVsPaymentsDiff,
            unpaidCreatedCount: sales.unpaidCreatedCount,
            unpaidCreatedValue: sales.unpaidCreatedValue
        };

        const narrative = generateNarrative({
            es, cash: cf, payroll: payroll.summary, companyPayments: payments.summary,
            fundTransfers: transfers.summary, sales: salesBlock, rec,
            period: label, resourcesByCategory: summary.byCategory, transactionsCount: cf.transactionCount
        });

        res.json({
            period: { type, label, from: startDate, to: endDate },
            generatedAt: new Date().toISOString(),
            narrative,
            executiveSummary: es,
            cashFlow: {
                totalInflow: cf.totalInflow, totalOutflow: cf.totalOutflow, netChange: cf.netChange,
                totalBalance: cf.totalBalance, liquidBalance: cf.liquidBalance,
                openingBalance: cf.openingBalance, closingBalance: cf.closingBalance,
                internalTransfers: cf.internalTransfers, transactionCount: cf.transactionCount
            },
            resources: {
                totalResources: summary.summary.totalResources,
                byCategory: summary.byCategory,
                topResources: summary.topResources.slice(0, 5)
            },
            payroll: { ...payroll.summary },
            companyPayments: { ...payments.summary },
            fundTransfers: { ...transfers.summary },
            sales: salesBlock,
            reconciliation: {
                salesVsPaymentsDiff: rec.summary.salesVsPaymentsDiff,
                salesVsLedgerDiff: rec.summary.salesVsLedgerDiff,
                discrepancyCount: rec.summary.discrepancyCount,
                discrepancies: rec.discrepancies,
                hasDiscrepancy: rec.summary.discrepancyCount > 0
            }
        });
    } catch (err) { fail(res, 'overall report', err); }
}

// ================================================================
// NARRATIVE — maelezo ya ripoti (yanategemea data halisi tu)
// ================================================================
function generateNarrative(d) {
    const es = d.es;
    const fmt = (n) => 'TSh ' + Number(n || 0).toLocaleString();
    const noActivity =
        d.cash.transactionCount === 0 && es.totalSales === 0 && d.sales.totalOrders === 0 &&
        d.payroll.totalPayrolls === 0 && d.companyPayments.totalPayments === 0 && d.fundTransfers.totalTransfers === 0;

    if (noActivity) {
        const msg = `Katika kipindi cha ${d.period}, hakuna shughuli ya kifedha iliyorekodiwa.`;
        return {
            health: { status: 'HAKUNA DATA', icon: '⚪', color: '#94a3b8' },
            summary: `${msg} Fedha taslimu zilizopo sasa (cash + bank) ni ${fmt(es.liquidFunds)}; hizi ni salio la sasa, si la kipindi hiki.`,
            cashFlow: 'Hakuna miamala iliyorekodiwa katika kipindi hiki.',
            payroll: 'Hakuna payroll katika kipindi hiki.',
            companyPayments: 'Hakuna malipo ya kampuni katika kipindi hiki.',
            fundTransfers: 'Hakuna uhamisho wa fedha katika kipindi hiki.',
            sales: 'Hakuna oda katika kipindi hiki.',
            resources: `Jumla ya mali zilizosajiliwa (TZS) ni ${fmt(es.netWorth)}.`,
            warnings: [{ icon: '⚪', type: 'no-data', title: 'Hakuna Data ya Kipindi Hiki', message: `Hakuna shughuli iliyorekodiwa katika ${d.period}. Chagua kipindi kingine au hakikisha data imesajiliwa.` }],
            recommendations: ['Chagua kipindi chenye shughuli ili kuona uchambuzi kamili.'],
            conclusion: `Hakuna data ya kutosha kutoa uchambuzi wa ${d.period}.`
        };
    }

    const issues = d.rec.summary.discrepancyCount;
    let health, icon, color;
    if (d.cash.transactionCount === 0) { health = 'Hakuna miamala'; icon = '⚪'; color = '#94a3b8'; }
    else if (es.netChange < 0) { health = 'Hali ya Kifedha inahitaji uangalifu'; icon = '🔴'; color = '#dc2626'; }
    else if (issues > 0) { health = 'Inahitaji ukaguzi wa rekodi'; icon = '🟡'; color = '#d97706'; }
    else if (es.netChange > 0) { health = 'Nzuri na inaridhisha'; icon = '🟢'; color = '#16a34a'; }
    else { health = 'Iko Sawa'; icon = '🟡'; color = '#d97706'; }

    const summary = `Katika kipindi cha ${d.period}, fedha taslimu (cash + bank) zilianza na ${fmt(d.cash.openingBalance)} na kuishia na ${fmt(d.cash.closingBalance)}. Hali: ${health} ${icon}.` +
        (issues > 0 ? ` Kuna tofauti ${issues} kwenye ulinganisho wa rekodi zinazohitaji kuchunguzwa.` : '');

    // --- Cash flow ---
    let cashFlow;
    if (d.cash.transactionCount > 0) {
        cashFlow = `Fedha zilizoingia kutoka nje ya kampuni ni ${fmt(es.totalInflow)} na zilizotoka ni ${fmt(es.totalOutflow)}, kwa hiyo mabadiliko ya fedha taslimu ni ${es.netChange >= 0 ? 'ongezeko' : 'upungufu'} la ${fmt(Math.abs(es.netChange))}. Hii ni mtiririko wa fedha (cash flow), si faida ya biashara.`;
        if (d.cash.salesInflow > 0 || d.cash.manualInflow > 0 || d.cash.otherInflow > 0) {
            cashFlow += ` Chanzo cha mapato: mauzo ${fmt(d.cash.salesInflow)}`;
            if (d.cash.manualInflow > 0) cashFlow += `, amana za mkono ${fmt(d.cash.manualInflow)}`;
            if (d.cash.otherInflow > 0) cashFlow += `, nyinginezo ${fmt(d.cash.otherInflow)}`;
            cashFlow += '.';
        }
        const it = d.cash.internalTransfers;
        if (it && (it.inflow > 0 || it.outflow > 0)) {
            cashFlow += ` Uhamisho wa ndani kati ya akaunti (${fmt(it.outflow)}) haujahesabiwa kama mapato wala matumizi.`;
        }
    } else {
        cashFlow = 'Hakuna miamala iliyorekodiwa katika kipindi hiki.';
    }

    // --- Payroll ---
    let payroll = 'Hakuna payroll iliyoundwa katika kipindi hiki.';
    if (d.payroll.totalPayrolls > 0 || d.payroll.paidAmount > 0) {
        payroll = `Payroll ${d.payroll.totalPayrolls} ziliundwa (wafanyakazi ${d.payroll.totalEmployees}) zenye jumla ya ${fmt(d.payroll.totalAmount)}. Mishahara iliyolipwa ndani ya kipindi: ${fmt(d.payroll.paidAmount)}.`;
        if (d.payroll.pendingAmount > 0) payroll += ` ${fmt(d.payroll.pendingAmount)} inasubiri uidhinishaji au malipo.`;
        if (d.payroll.rejectedAmount > 0) payroll += ` ${fmt(d.payroll.rejectedAmount)} ilikataliwa.`;
    }

    // --- Company payments ---
    let companyPayments = 'Hakuna malipo ya kampuni yaliyoundwa katika kipindi hiki.';
    if (d.companyPayments.totalPayments > 0 || d.companyPayments.paidAmount > 0) {
        companyPayments = `Malipo ya kampuni ${d.companyPayments.totalPayments} yaliundwa yenye jumla ya ${fmt(d.companyPayments.totalAmount)}. Yaliyolipwa ndani ya kipindi: ${fmt(d.companyPayments.paidAmount)}.`;
        if (d.companyPayments.pendingAmount > 0) companyPayments += ` ${fmt(d.companyPayments.pendingAmount)} inasubiri uidhinishaji au malipo.`;
        if (d.companyPayments.rejectedAmount > 0) companyPayments += ` ${fmt(d.companyPayments.rejectedAmount)} ilikataliwa.`;
    }

    // --- Transfers ---
    let fundTransfers = 'Hakuna uhamisho wa fedha katika kipindi hiki.';
    if (d.fundTransfers.totalTransfers > 0 || d.fundTransfers.completedAmount > 0) {
        fundTransfers = `Uhamisho ${d.fundTransfers.totalTransfers} uliombwa wenye jumla ya ${fmt(d.fundTransfers.totalAmount)}; uliotekelezwa ndani ya kipindi ni ${fmt(d.fundTransfers.completedAmount)}. Hii ni mwendo wa fedha kati ya akaunti za kampuni, haiathiri jumla ya fedha.`;
        if (d.fundTransfers.pendingAmount > 0) fundTransfers += ` ${fmt(d.fundTransfers.pendingAmount)} bado inasubiri hatua.`;
    }

    // --- Sales ---
    let sales = 'Hakuna oda wala malipo ya mauzo katika kipindi hiki.';
    if (d.sales.totalOrders > 0 || d.sales.paidOrders > 0) {
        sales = `Oda ${d.sales.totalOrders} ziliundwa. Oda ${d.sales.paidOrders} zililipwa katika kipindi hiki zenye thamani ya ${fmt(d.sales.totalSales)}; malipo yaliyorekodiwa ni ${fmt(d.sales.totalPaymentsReceived)}.`;
        if (Math.abs(d.sales.difference) <= TOL) sales += ' Mauzo na malipo vinalingana. ✅';
        else sales += ` Kuna tofauti ya ${fmt(Math.abs(d.sales.difference))} kati ya thamani ya oda na malipo yaliyorekodiwa. ⚠️`;
        if (d.sales.unpaidCreatedCount > 0) sales += ` Oda ${d.sales.unpaidCreatedCount} (${fmt(d.sales.unpaidCreatedValue)}) zilizoundwa bado hazijalipwa.`;
    }

    // --- Resources ---
    let resources = 'Hakuna mali zilizosajiliwa bado.';
    if (d.resourcesByCategory && d.resourcesByCategory.length) {
        const top = d.resourcesByCategory[0];
        const pct = es.netWorth > 0 ? ((top.amount / es.netWorth) * 100).toFixed(1) : 0;
        resources = `Jumla ya mali zilizosajiliwa (TZS) ni ${fmt(es.netWorth)}, kati yake fedha taslimu ni ${fmt(es.liquidFunds)}. Kundi kubwa ni "${top.category}" (${pct}%).`;
        if (d.resourcesByCategory.length === 1 || Number(pct) >= 80) resources += ' Mali zimejikita zaidi kwenye kundi moja.';
    }

    // --- Warnings ---
    const warnings = [];
    if (es.netChange < 0) warnings.push({ icon: '🔴', type: 'cash-flow', title: 'Matumizi Yanazidi Mapato', message: `Matumizi yalizidi mapato kwa ${fmt(Math.abs(es.netChange))} katika kipindi hiki.` });
    if (d.payroll.pendingAmount > 0) warnings.push({ icon: '🟡', type: 'payroll', title: 'Mishahara Inasubiri', message: `${fmt(d.payroll.pendingAmount)} ya mishahara iko kwenye mchakato wa uidhinishaji/malipo.` });
    if (d.companyPayments.pendingAmount > 0) warnings.push({ icon: '🟡', type: 'payments', title: 'Malipo ya Kampuni Yanasubiri', message: `${fmt(d.companyPayments.pendingAmount)} inasubiri uidhinishaji au malipo.` });
    if (d.fundTransfers.pendingAmount > 0) warnings.push({ icon: '🟡', type: 'transfers', title: 'Uhamisho Haujakamilika', message: `${fmt(d.fundTransfers.pendingAmount)} bado inasubiri hatua.` });
    if (issues > 0) {
        const hi = d.rec.discrepancies.filter((x) => x.severity === 'high').length;
        warnings.push({ icon: '⚠️', type: 'reconciliation', title: 'Tofauti Kwenye Ulinganisho', message: `Tofauti ${issues} zimepatikana (${hi} kubwa). Fungua Reconciliation Report kuona orodha kamili.` });
    }
    if (!warnings.length) warnings.push({ icon: '✅', type: 'success', title: 'Hakuna Tahadhari', message: 'Hakuna tahadhari inayohitaji hatua ya haraka katika kipindi hiki.' });

    // --- Recommendations (zinatokana na tahadhari halisi) ---
    const recommendations = [];
    if (es.netChange < 0) recommendations.push('Kagua kategoria za matumizi zilizochangia upungufu wa fedha taslimu.');
    if (d.payroll.pendingAmount > 0) recommendations.push('Hakikisha mishahara inayosubiri inaidhinishwa na kulipwa kwa wakati.');
    if (d.companyPayments.pendingAmount > 0) recommendations.push('Kamilisha uidhinishaji wa malipo ya wauzaji yanayosubiri.');
    if (d.sales.unpaidCreatedCount > 0) recommendations.push('Fuatilia oda ambazo hazijalipwa.');
    if (issues > 0) recommendations.push('Chunguza tofauti za ulinganisho kabla ya kutumia namba hizi kwa maamuzi.');
    if (!recommendations.length) recommendations.push('Endelea kufuatilia ripoti hizi mara kwa mara.');

    const real = warnings.filter((w) => w.type !== 'success');
    const conclusion = real.length
        ? `Kuna tahadhari ${real.length} zinazohitaji kushughulikiwa katika ${d.period}.`
        : `Hakuna tahadhari kubwa katika ${d.period}; rekodi za mauzo, malipo na ledger zinalingana.`;

    return {
        health: { status: health, icon, color },
        summary, cashFlow, payroll, companyPayments, fundTransfers, sales, resources,
        warnings, recommendations, conclusion
    };
}

// ================================================================
// DASHBOARD STATS
// GET /api/finance-reports/dashboard
// ================================================================
async function getDashboardStats(req, res) {
    try {
        const p = eatParts();
        const monthStart = eatStart(p.y, p.m, 1);
        const monthEnd = eatEnd(p.y, p.m + 1, 0);
        const weekStart = eatStart(p.y, p.m, p.d - 6);

        const [bal, monthTxns, weekTxns, paidOrdersAll, ordersTotal, pendingOrders,
            payrolls, companyPayments, fundTransfers,
            recentOrders, recentCompanyPayments, recentPayrolls] = await Promise.all([
            getBalances(monthStart, monthEnd),
            prisma.transaction.findMany({ where: { createdAt: { gte: monthStart, lte: monthEnd } } }),
            prisma.transaction.findMany({ where: { createdAt: { gte: weekStart } } }),
            prisma.order.findMany({
                where: { paymentVerifiedAt: { not: null }, status: { not: 'rejected' } },
                select: { grandTotal: true, totalAmount: true, paymentVerifiedAt: true }
            }),
            prisma.order.count(),
            prisma.order.count({ where: { status: { in: ['pending', 'ready-for-finance', 'awaiting-payment', 'postpaid-approved'] } } }),
            prisma.payroll.findMany({ where: { createdAt: { gte: monthStart, lte: monthEnd } } }),
            prisma.companyPayment.findMany({ where: { createdAt: { gte: monthStart, lte: monthEnd } } }),
            prisma.fundTransfer.findMany({ where: { createdAt: { gte: monthStart, lte: monthEnd } } }),
            prisma.order.findMany({ take: 5, orderBy: { createdAt: 'desc' }, select: { orderId: true, customerName: true, totalAmount: true, grandTotal: true, status: true, createdAt: true } }),
            prisma.companyPayment.findMany({ take: 5, orderBy: { createdAt: 'desc' }, select: { id: true, reference: true, vendor: true, amount: true, status: true, createdAt: true } }),
            prisma.payroll.findMany({ take: 5, orderBy: { createdAt: 'desc' }, select: { id: true, payrollId: true, month: true, year: true, totalAmount: true, status: true, createdAt: true } })
        ]);

        const month = ledgerTotals(monthTxns);
        const monthPaid = paidOrdersAll.filter((o) => inRange(o.paymentVerifiedAt, monthStart, monthEnd));

        // Grafu ya siku 7 (EAT) — inatumia query yake, haitegemei mwezi
        const last7Days = [];
        for (let i = 6; i >= 0; i -= 1) {
            const s = eatStart(p.y, p.m, p.d - i), e = eatEnd(p.y, p.m, p.d - i);
            const t = ledgerTotals(weekTxns.filter((x) => inRange(x.createdAt, s, e)));
            last7Days.push({
                date: s.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: TZ }),
                inflow: t.totalInflow,
                outflow: t.totalOutflow
            });
        }

        const paymentTypeMap = {};
        companyPayments.filter((x) => x.status !== 'rejected' && x.status !== 'draft').forEach((x) => {
            const k = x.type || 'other';
            paymentTypeMap[k] = (paymentTypeMap[k] || 0) + num(x.amount);
        });

        res.json({
            kpi: {
                totalResources: bal.totalAll,
                liquidBalance: bal.liquidNow,
                monthInflow: month.totalInflow,
                monthOutflow: month.totalOutflow,
                netChange: month.totalInflow - month.totalOutflow,
                totalSales: sumBy(paidOrdersAll, orderPayable),   // muda wote, oda zilizolipwa
                monthSales: sumBy(monthPaid, orderPayable),
                totalOrders: ordersTotal,
                paidOrders: paidOrdersAll.length,
                monthPaidOrders: monthPaid.length,
                pendingOrders
            },
            modules: {
                payroll: {
                    total: payrolls.length,
                    amount: sumBy(payrolls.filter((x) => x.status !== 'rejected'), (x) => num(x.totalAmount)),
                    pending: payrolls.filter((x) => WAITING.includes(x.status)).length
                },
                companyPayments: {
                    total: companyPayments.length,
                    amount: sumBy(companyPayments.filter((x) => x.status !== 'rejected'), (x) => num(x.amount)),
                    pending: companyPayments.filter((x) => WAITING.includes(x.status)).length
                },
                fundTransfers: {
                    total: fundTransfers.length,
                    amount: sumBy(fundTransfers.filter((x) => x.status !== 'rejected'), (x) => num(x.amount))
                }
            },
            charts: {
                cashFlowTrend: last7Days,
                resourcesByCategory: groupByCategory(bal.tzs).map((c) => ({ category: c.category, amount: c.amount })),
                paymentsByType: Object.entries(paymentTypeMap).map(([type, amount]) => ({ type, amount }))
            },
            recent: { orders: recentOrders, companyPayments: recentCompanyPayments, payrolls: recentPayrolls }
        });
    } catch (err) {
        console.error('❌ getDashboardStats error:', err);
        res.status(500).json({ error: 'Failed to load dashboard stats: ' + err.message });
    }
}

module.exports = {
    getCashFlowReport,
    getPayrollReport,
    getFundTransferReport,
    getCompanyPaymentsReport,
    getFinancialSummaryReport,
    getReconciliationReport,
    getOverallReport,
    getDashboardStats
};