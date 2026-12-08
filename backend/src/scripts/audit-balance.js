// ================================================================
// MAK DC INVESTMENT — AUDIT YA SALIO NA LEDGER (READ-ONLY)
// ================================================================
// Haibadilishi chochote kwenye database. Inaonyesha:
//   1. Resource: salio lake vs jumla halisi ya transactions zake (cash/bank)
//   2. Resource vs companyAccount iliyounganishwa nayo
//   3. Oda zilizolipwa: zisizo na ledger / zenye ledger mara mbili / bila Payment
//   4. Dalili ya "double count" ya verifyPayment ya zamani
// Matumizi (kutoka folda ya backend):  node scripts/audit-balances.js
// ================================================================

const { prisma } = require('../config/database');

const n = (v) => Number(v || 0);
const fmt = (v) => 'TSh ' + n(v).toLocaleString();
const TOL = 1;
const issues = [];
const add = (kind, msg) => { issues.push({ kind, msg }); console.log(`  ✖ [${kind}] ${msg}`); };

(async () => {
    console.log('\n=== 1. RESOURCE vs LEDGER vs ACCOUNT ===');
    const resources = await prisma.financialResource.findMany({ where: { status: 'active' } });
    const accounts = await prisma.companyAccount.findMany({ select: { id: true, name: true, balance: true } });

    for (const r of resources) {
        const txns = await prisma.transaction.findMany({
            where: { resourceId: r.id }, select: { type: true, amount: true, source: true, balanceAfter: true, createdAt: true, id: true },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
        });
        const ledgerSum = txns.reduce((s, t) => s + (t.type === 'INFLOW' ? 1 : -1) * n(t.amount), 0);
        const last = txns[txns.length - 1];
        const isLiquid = ['cash', 'bank'].includes(r.category);
        const salesIn = txns.filter((t) => t.source === 'SALES' && t.type === 'INFLOW').reduce((s, t) => s + n(t.amount), 0);

        console.log(`- ${r.name} [${r.category}] balance=${fmt(r.amount)} ledger=${fmt(ledgerSum)} txns=${txns.length}`);

        if (last && Math.abs(n(r.amount) - n(last.balanceAfter)) > TOL) {
            add('RESOURCE≠LAST_TXN', `${r.name}: resource ${fmt(r.amount)} vs balanceAfter ya mwisho ${fmt(last.balanceAfter)}`);
        }
        if (isLiquid && txns.length && Math.abs(n(r.amount) - ledgerSum) > TOL) {
            const diff = n(r.amount) - ledgerSum;
            let hint = '';
            if (salesIn > 0 && Math.abs(diff - salesIn) <= TOL) hint = '  → INAFANANA na double-count ya verifyPayment ya zamani (ziada = jumla ya SALES zote)';
            add('RESOURCE≠LEDGER_SUM', `${r.name}: resource ${fmt(r.amount)} vs jumla ya transactions ${fmt(ledgerSum)} (tofauti ${fmt(diff)})${hint}`);
        }
        if (r.accountId) {
            const acc = accounts.find((a) => a.id === r.accountId);
            if (acc && Math.abs(n(acc.balance) - n(r.amount)) > TOL) {
                add('ACCOUNT≠RESOURCE', `${acc.name}: akaunti ${fmt(acc.balance)} vs resource ${fmt(r.amount)} (tofauti ${fmt(n(r.amount) - n(acc.balance))})`);
            }
        }
    }

    console.log('\n=== 2. ODA ZILIZOLIPWA vs LEDGER vs PAYMENT ===');
    const paid = await prisma.order.findMany({
        where: { paymentVerifiedAt: { not: null }, status: { not: 'rejected' } },
        select: { orderId: true, grandTotal: true, totalAmount: true, receiptNumber: true, paymentAccountId: true }
    });
    const ids = paid.map((o) => o.orderId);
    const sales = ids.length ? await prisma.transaction.findMany({
        where: { source: 'SALES', type: 'INFLOW', sourceId: { in: ids } }, select: { sourceId: true, amount: true }
    }) : [];
    const pays = ids.length ? await prisma.payment.findMany({
        where: { orderId: { in: ids }, status: { in: ['paid', 'verified'] } }, select: { orderId: true, amount: true }
    }) : [];

    const ledgerBy = {}; sales.forEach((t) => { (ledgerBy[t.sourceId] = ledgerBy[t.sourceId] || []).push(n(t.amount)); });
    const payBy = {}; pays.forEach((p) => { payBy[p.orderId] = (payBy[p.orderId] || 0) + n(p.amount); });

    paid.forEach((o) => {
        const payable = n(o.grandTotal || o.totalAmount);
        const l = ledgerBy[o.orderId] || [];
        if (!l.length) add('ORDER_NO_LEDGER', `${o.orderId} (${o.receiptNumber || 'bila risiti'}) ${fmt(payable)} — haina INFLOW kwenye ledger`);
        if (l.length > 1) add('ORDER_DUP_LEDGER', `${o.orderId}: INFLOW ${l.length} (${l.map(fmt).join(', ')}) — inatakiwa moja ${fmt(payable)}`);
        if (l.length === 1 && Math.abs(l[0] - payable) > TOL) add('ORDER_LEDGER_AMOUNT', `${o.orderId}: ledger ${fmt(l[0])} vs oda ${fmt(payable)}`);
        if (!payBy[o.orderId]) add('ORDER_NO_PAYMENT', `${o.orderId}: haina Payment row`);
        else if (Math.abs(payBy[o.orderId] - payable) > TOL) add('ORDER_PAYMENT_AMOUNT', `${o.orderId}: Payment ${fmt(payBy[o.orderId])} vs oda ${fmt(payable)}`);
    });

    console.log('\n=== 3. UHAMISHO (legs mbili) ===');
    const legs = await prisma.transaction.findMany({
        where: { OR: [{ source: 'TRANSFER' }, { sourceModel: 'FundTransfer' }] }, select: { sourceId: true, type: true, amount: true }
    });
    const byTransfer = {};
    legs.forEach((t) => { const k = t.sourceId || '?'; byTransfer[k] = byTransfer[k] || { out: 0, in: 0 }; byTransfer[k][t.type === 'OUTFLOW' ? 'out' : 'in'] += n(t.amount); });
    Object.entries(byTransfer).forEach(([k, v]) => { if (Math.abs(v.out - v.in) > TOL) add('TRANSFER_LEGS', `Transfer ${k}: OUT ${fmt(v.out)} vs IN ${fmt(v.in)}`); });

    console.log('\n=== MUHTASARI ===');
    if (!issues.length) console.log('✔ Hakuna tofauti zilizopatikana.');
    else {
        const counts = issues.reduce((m, i) => (m[i.kind] = (m[i.kind] || 0) + 1, m), {});
        console.log(`Tofauti ${issues.length}:`, counts);
        console.log('Kumbuka: script hii HAIBADILISHI data. Rekebisha salio kwa Manual Deposit/Withdraw (inaacha alama kwenye ledger) baada ya kuthibitisha kila tofauti.');
    }
    await prisma.$disconnect();
})().catch(async (e) => { console.error('Audit failed:', e); try { await prisma.$disconnect(); } catch (_) {} process.exit(1); });