// ================================================================
// MAK DC INVESTMENT — LEDGER SERVICE (TOLEO LILILOREKEBISHWA)
// ================================================================
// Service ya kati ya kurekodi kila transaction ya fedha.
// Mabadiliko:
//  - recordTransaction(params, client?) inakubali Prisma transaction client
//    (tx) ili mhusika aweze kuiweka ndani ya prisma.$transaction yake
//    (order + payment + ledger zote zinafanikiwa au zote zinashindwa).
//  - Resource ikiwa imeunganishwa na akaunti (accountId), salio la
//    companyAccount linabadilishwa kwa kiasi hicho hicho (increment/decrement)
//    ndani ya transaction hiyo hiyo. Wahusika WASIBADILISHE
//    companyAccount.balance au financialResource.amount kwa mkono tena.
//  - Uhamisho wa fedha (fundTransfer) hauhusiki: unaandika legs zake wenyewe.
// ================================================================

const { prisma } = require('../config/database');

const MAIN_CASH_RESOURCE_ID = 'MAIN-CASH-001';

/**
 * @param {Object} params
 * @param {number} params.resourceId  ID ya FinancialResource (id ya database)
 * @param {'INFLOW'|'OUTFLOW'} params.type
 * @param {number} params.amount
 * @param {string} params.source  'SALES' | 'PAYMENT' | 'PAYROLL' | 'ACCOUNT' | 'MANUAL' ...
 * @param {string|number} [params.sourceId]
 * @param {string} [params.sourceModel]
 * @param {string} params.reference
 * @param {string} [params.description]
 * @param {string} params.createdBy
 * @param {Object} [client]  Prisma tx client (hiari)
 */
async function recordTransaction({
    resourceId,
    type,
    amount,
    source,
    sourceId = null,
    sourceModel = null,
    reference,
    description = null,
    createdBy
}, client = null) {
    if (!resourceId) throw new Error('resourceId is required');
    if (!type || !['INFLOW', 'OUTFLOW'].includes(type)) {
        throw new Error('type must be INFLOW or OUTFLOW');
    }
    if (!amount || Number(amount) <= 0) throw new Error('amount must be greater than 0');
    if (!source) throw new Error('source is required');
    if (!reference) throw new Error('reference is required');
    if (!createdBy) throw new Error('createdBy is required');

    const run = async (tx) => {
        const resource = await tx.financialResource.findUnique({
            where: { id: parseInt(resourceId) }
        });
        if (!resource) throw new Error(`Resource with ID ${resourceId} not found`);
        if (resource.status !== 'active') throw new Error('Resource is not active');

        const balanceBefore = Number(resource.amount);
        const numAmount = Number(amount);
        const balanceAfter = type === 'INFLOW'
            ? balanceBefore + numAmount
            : balanceBefore - numAmount;

        if (balanceAfter < 0) {
            throw new Error(`Insufficient balance. Available: TSh ${balanceBefore.toLocaleString()}, Required: TSh ${numAmount.toLocaleString()}`);
        }

        const transactionId = `TXN-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

        const transaction = await tx.transaction.create({
            data: {
                transactionId,
                resourceId: parseInt(resourceId),
                type,
                amount: numAmount,
                currency: resource.currency || 'TZS',
                source,
                sourceId: sourceId ? String(sourceId) : null,
                sourceModel,
                reference,
                description,
                balanceBefore,
                balanceAfter,
                createdBy
            }
        });

        await tx.financialResource.update({
            where: { id: parseInt(resourceId) },
            data: { amount: balanceAfter }
        });

        // Linganisha akaunti ya kampuni (kama resource imeunganishwa nayo)
        if (resource.accountId) {
            await tx.companyAccount.update({
                where: { id: resource.accountId },
                data: { balance: type === 'INFLOW' ? { increment: numAmount } : { decrement: numAmount } }
            });
        }

        console.log(`✅ Ledger: ${type} TSh ${numAmount.toLocaleString()} → ${resource.name} (${reference})`);
        return transaction;
    };

    return client ? run(client) : prisma.$transaction(run);
}

// ================================================================
// MAIN CASH
// ================================================================
async function getMainCashResource() {
    try {
        let resource = await prisma.financialResource.findUnique({
            where: { resourceId: MAIN_CASH_RESOURCE_ID }
        });

        if (!resource) {
            console.log('📝 Ledger: Creating default Main Cash (MAIN-CASH-001)...');
            resource = await prisma.financialResource.create({
                data: {
                    resourceId: MAIN_CASH_RESOURCE_ID,
                    name: 'Main Cash',
                    category: 'cash',
                    amount: 0,
                    currency: 'TZS',
                    location: 'Head Office',
                    description: 'Default cash account — system managed',
                    status: 'active',
                    createdBy: 'System'
                }
            });
            console.log(`✅ Ledger: Main Cash created (ID: ${resource.id})`);
        }
        return resource;
    } catch (error) {
        console.error('❌ getMainCashResource error:', error.message);
        return null;
    }
}

async function getResourceByCategory(category) {
    try {
        return await prisma.financialResource.findFirst({ where: { category, status: 'active' } });
    } catch (error) {
        console.error('❌ getResourceByCategory error:', error.message);
        return null;
    }
}

async function getResourceByAccount(accountId) {
    try {
        return await prisma.financialResource.findUnique({ where: { accountId: parseInt(accountId) } });
    } catch (error) {
        console.error('❌ getResourceByAccount error:', error.message);
        return null;
    }
}

module.exports = {
    recordTransaction,
    getMainCashResource,
    getResourceByCategory,
    getResourceByAccount
};