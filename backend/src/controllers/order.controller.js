const { prisma } = require('../config/database');
const marketingController = require('./marketing.controller');
const { 
    sendSalesNewOrder, 
    sendFinanceNewOrder, 
    sendManagerApproval, 
    sendCEOApproval, 
    sendOrderApprovedForDelivery,
    sendCustomerUpdate,
    sendCEOAlert,
    sendOrderPaidAlert,
    sendPostpaidOrderReleased
} = require('../services/email.service');

// ================================================================
// HELPER: Generate Order ID
// ================================================================
function generateOrderId() {
    const year = new Date().getFullYear();
    const random = Math.floor(Math.random() * 900000) + 100000;
    return `MAK-${year}-${random}`;
}
const isCompanyDelivery = o => ['Company Delivery', 'company'].includes(o.deliveryType);
const normPhone = p => (p || '').replace(/\s+/g, '').replace(/^\+?255/, '0');
const isSelfPickup = o => ['Self Pickup', 'self-pickup', 'SelfPickup'].includes(o.deliveryType);
// Ujumbe kwa mteja: unasoma taarifa za sasa za order, bila kuchelewesha jibu
async function emailCustomer(orderId, event, extra) {
    const order = await prisma.order.findUnique({
        where: { orderId },
        include: {
            items: true,
            paymentAccount: true,
            transportNegotiations: { orderBy: { createdAt: 'desc' }, take: 1 }
        }
    });
    if (order) await sendCustomerUpdate(order, event, extra);
}
const notifyCustomer = (orderId, event, extra) => {
    emailCustomer(orderId, event, extra)
        .catch(err => console.error(`⚠️ Email ya mteja (${event}):`, err.message));
};
// Kazi zisizo za lazima kwa jibu zinaendelea nyuma, mtumiaji asisubiri
const inBackground = (label, job) => job.catch(err => console.error(`⚠️ ${label}:`, err.message));
const transportBlocksFinance = o =>
    isCompanyDelivery(o) && !['agreed', 'not-required'].includes(o.transportFeeStatus);
const legalContractForRole = role => ({
    select: role === 'Sales'
        ? { id: true, contractId: true, status: true }
        : {
            id: true, contractId: true, party: true, status: true,
            type: true, value: true, startDate: true, endDate: true, details: true,
            documentName: true, reviewNotes: true, managerNotes: true, ceoNotes: true,
            reviews: {
                orderBy: { createdAt: 'desc' },
                include: { actor: { select: { fullName: true, role: true } } }
            }
        }
});
// ================================================================
// HELPER: Generate Receipt Number
// Format: RCPT-MAKDC-YYYYMM-XXXX
// ================================================================
async function generateReceiptNumber() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const prefix = `RCPT-MAKDC-${year}${month}-`;

    const lastOrder = await prisma.order.findFirst({
        where: {
            receiptNumber: {
                startsWith: prefix
            }
        },
        orderBy: {
            receiptNumber: 'desc'
        }
    });

    let nextNumber = 1;
    if (lastOrder && lastOrder.receiptNumber) {
        const lastNum = parseInt(lastOrder.receiptNumber.split('-').pop());
        nextNumber = lastNum + 1;
    }

    return `${prefix}${String(nextNumber).padStart(4, '0')}`;
}

// ================================================================
// CREATE ORDER — Customer/Sales anaunda
// POST /api/orders
// ================================================================
async function createOrder(req, res) {
    try {
        const {
            customerName, phone, email, region, district,
            deliveryAddress, deliveryType, expectedDate, timeSlot,
            notes, items, source, marketingPlanId,
            transportFeeStatus, transportFeeNote,
            initialNegotiation, acceptedProduction
        } = req.body;

        // 1. Validation ya Msingi
        if (!customerName || !phone || !items || items.length === 0) {
            return res.status(400).json({ error: 'Name, phone, and items are required.' });
        }
        // 2. Tafuta bidhaa zote zilizotajwa kwenye order
        const productNames = items.map(item => item.productName || item.product);
        
        const products = await prisma.product.findMany({
            where: { 
                name: { in: productNames },
                isActive: true
            }
        });

        // 3. Unda map ya product kwa jina
        const productMap = {};
        products.forEach(p => { productMap[p.name] = p; });

                // 3b. Kila bidhaa lazima ipatikane
        const missing = productNames.filter(n => !productMap[n]);
        if (missing.length) {
            return res.status(400).json({ error: `Bidhaa hazipatikani: ${missing.join(', ')}` });
        }
        if (items.some(i => !Number.isInteger(Number(i.quantity)) || Number(i.quantity) <= 0)) {
            return res.status(400).json({ error: 'Quantity si sahihi.' });
        }

        // 4. STOCK — bei inatoka database, si kwa mteja
        // Bidhaa ikirudiwa kwenye order, stock isihesabiwe mara mbili
        const remainingStock = {};
        products.forEach(p => { remainingStock[p.name] = Math.max(0, Number(p.stock) || 0); });

        const itemsWithStock = items.map(item => {
            const productName = item.productName || item.product;
            const product = productMap[productName];
            const quantity = Number(item.quantity);
            const unitPrice = Number(product.price);
            const stockQty = remainingStock[productName];
            const availableQty = Math.min(stockQty, quantity);
            const productionQty = Math.max(0, quantity - stockQty);

            remainingStock[productName] = stockQty - availableQty;

            let productionStatus = 'in-stock';
            if (productionQty > 0 && availableQty > 0) productionStatus = 'partially-in-stock';
            if (availableQty === 0) productionStatus = 'out-of-stock';

            return {
                productName, unitPrice, quantity, availableQty, productionQty, productionStatus,
                estimatedReadyDate: productionQty > 0
                    ? new Date(Date.now() + 10 * 24 * 60 * 60 * 1000) : null
            };
        });
        const hasProductionItems = itemsWithStock.some(i => i.productionQty > 0);

        // 4b. Mteja lazima akubali kusubiri kabla order yenye upungufu haijapokelewa
        const shortages = {};
        itemsWithStock.filter(i => i.productionQty > 0).forEach(i => {
            const s = shortages[i.productName] ||= { productName: i.productName, availableQty: 0, productionQty: 0 };
            s.availableQty += i.availableQty;
            s.productionQty += i.productionQty;
        });
        const notAccepted = Object.values(shortages).some(
            s => !(Number(acceptedProduction?.[s.productName]) >= s.productionQty));
        if (source !== 'Sales Dashboard' && notAccepted) {
            return res.status(409).json({
                code: 'PRODUCTION_CONSENT_REQUIRED',
                error: 'Baadhi ya bidhaa hazipo stock. Zitakuwa tayari ndani ya siku 10 au chini ya hapo. Tafadhali kubali kusubiri ili order ipokelewe.',
                items: Object.values(shortages)
            });
        }

        // 5. Calculate totals (transport = 0 hadi wakubaliane)
        const totalItems = itemsWithStock.length;
        const totalQuantity = itemsWithStock.reduce((s, i) => s + i.quantity, 0);
        const itemsTotal = itemsWithStock.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
        // 6. Generate order ID
        const orderId = generateOrderId();

        // 7. Amua transport status
        const companyDel = isCompanyDelivery({ deliveryType });
        const hasInitialNegotiation = companyDel && Number(initialNegotiation?.amount) > 0;

        let finalTransportStatus = 'not-required';
        if (companyDel) {
            finalTransportStatus = hasInitialNegotiation ? 'negotiation-requested' : 'company-to-fill';
        }

        // 8. TRANSACTION: CREATE ORDER + DEDUCT STOCK + CREATE NEGOTIATION
        const order = await prisma.$transaction(async (tx) => {
            // 8a. Unda order
            const newOrder = await tx.order.create({
                data: {
                    orderId,
                    customerName,
                    phone,
                    email,
                    region,
                    district,
                    deliveryAddress,
                    deliveryType,
                    expectedDate: expectedDate ? new Date(expectedDate) : null,
                    timeSlot,
                    notes,
                    totalAmount: itemsTotal,
                    totalItems,
                    totalQuantity,
                    status: 'pending',
                    source: source || 'Customer Portal',
                    marketingPlanId: marketingPlanId ? parseInt(marketingPlanId) : null,
                    createdBy: req.user?.userId || null,
                    
                    // TRANSPORT
                    transportFee: 0,
                    transportFeeStatus: finalTransportStatus,
                    transportFeeNote: transportFeeNote || null,
                    grandTotal: itemsTotal,
                    
                    // PRODUCTION FLAG
                    hasProductionItems,
                    
                    items: {
                        create: itemsWithStock.map(item => ({
                            productName: item.productName,
                            unitPrice: item.unitPrice,
                            quantity: item.quantity,
                            subtotal: item.unitPrice * item.quantity,
                            availableQty: item.availableQty,
                            productionQty: item.productionQty,
                            productionStatus: item.productionStatus,
                            estimatedReadyDate: item.estimatedReadyDate
                        }))
                    }
                },
                include: {
                    items: true,
                    legalContract: { select: { id: true, contractId: true, party: true, status: true } }
                }
            });

            // 8b. 🆕 Unda negotiation ya kwanza (mara MOJA tu)
            if (hasInitialNegotiation) {
                await tx.transportNegotiation.create({
                    data: {
                        orderId,
                        proposedBy: 'customer',
                        amount: Number(initialNegotiation.amount),
                        note: initialNegotiation.note || null,
                        status: 'pending'
                    }
                });
                console.log(`💬 Initial negotiation created: ${orderId} — TSh ${initialNegotiation.amount}`);
            }

            // 8c. Deduct stock kwa availableQty pekee
            for (const item of itemsWithStock) {
                const product = productMap[item.productName];
                if (product && item.availableQty > 0) {
                    await tx.product.update({
                        where: { id: product.id },
                        data: { stock: { decrement: item.availableQty } }
                    });
                    console.log(`📦 Stock reduced: ${item.productName} -${item.availableQty} (production: ${item.productionQty})`);
                }
            }

            return newOrder;
        }, {
            timeout: 15000
        });

        // 9. Audit log
        if (req.user?.userId) {
            inBackground('Audit log', prisma.auditLog.create({
                data: {
                    userId: req.user.userId,
                    action: 'create_order',
                    entityType: 'order',
                    entityId: orderId,
                    details: { 
                        customerName, 
                        totalAmount: itemsTotal, 
                        hasProductionItems,
                        transportStatus: finalTransportStatus,
                        negotiationAmount: hasInitialNegotiation ? initialNegotiation.amount : 0
                    },
                    ipAddress: req.ip || 'unknown'
                }
            }));
        }

        // 10. Marketing KPI
        if (marketingPlanId) {
            inBackground('Marketing KPI', marketingController.recalculateKpiFromOrders(marketingPlanId));
        }

        // 11. Emails
        notifyCustomer(order.orderId, 'received');
        sendSalesNewOrder(order).catch(err => console.error('Email Error (Sales):', err));
        sendCEOAlert(order).catch(err => console.error('Email Error (CEO):', err));

        // 12. Response
        const response = {
            message: hasProductionItems 
                ? 'Order received! Some items are under production (ready within or before 10 days).'
                : 'Order created successfully!',
            order,
            productionNotice: hasProductionItems ? {
                message: 'Baadhi ya bidhaa hazipo stock. Zinatengenezwa na zitakuwa tayari within au kabla ya siku 10.',
                items: order.items
                    .filter(i => i.productionQty > 0)
                    .map(i => ({
                        productName: i.productName,
                        productionQty: i.productionQty,
                        availableQty: i.availableQty,
                        estimatedReadyDate: i.estimatedReadyDate
                    }))
            } : null,
            transportNotice: hasInitialNegotiation ? {
                message: 'Offer yako ya usafiri imewasilishwa. Sales watajibu hivi punde kwenye tracking page.',
                offerAmount: initialNegotiation.amount
            } : null
        };

        res.status(201).json(response);

    } catch (err) {
        console.error('❌ Create order error:', err);
        res.status(500).json({ error: 'Failed to create order.' });
    }
}
async function listOrders(req, res) {
    try {
        const { status, source } = req.query;

        const where = {};
        if (status) where.status = status;
        if (source) where.source = source;

        const orders = await prisma.order.findMany({
            where,
            include: {
                items: true,
                payments: true,
                creator: { select: { id: true, fullName: true, email: true, role: true } },
                salesReviewer: { select: { id: true, fullName: true } },
                paymentVerifier: { select: { id: true, fullName: true } },
                deliverer: { select: { id: true, fullName: true } },
                receiptIssuer: { select: { id: true, fullName: true } },
                transportNegotiations: { orderBy: { createdAt: 'asc' } },
                paymentAccount: true,
                legalContract: legalContractForRole(req.user.role)
            },
            orderBy: { createdAt: 'desc' }
        });

        res.json(orders);

    } catch (err) {
        console.error('❌ List orders error:', err);
        res.status(500).json({ error: 'Failed to fetch orders.' });
    }
}
async function getOrder(req, res) {
    try {
        const { orderId } = req.params;

        const order = await prisma.order.findUnique({
            where: { orderId },
            include: {
                items: true,
                salesReviewer: { select: { id: true, fullName: true } },
                paymentVerifier: { select: { id: true, fullName: true } },
                deliverer: { select: { id: true, fullName: true } },
                transportNegotiations: { orderBy: { createdAt: 'asc' } },
                legalContract: legalContractForRole(req.user.role)
            }
        });

        if (!order) {
            return res.status(404).json({ error: 'Order not found.' });
        }

        let paymentAccount = null;
        if (order.paymentAccountId) {
            paymentAccount = await prisma.companyAccount.findUnique({
                where: { id: order.paymentAccountId },
                select: { id: true, name: true, type: true, accountNumber: true, accountName: true }
            });
        }

        res.json({
            ...order,
            paymentAccount
        });

    } catch (err) {
        console.error('❌ Get order error:', err);
        res.status(500).json({ error: 'Failed to fetch order.' });
    }
}
async function trackOrder(req, res) {
    try {
        const { orderId } = req.params;
        const { phone } = req.query;

        const order = await prisma.order.findUnique({
            where: { orderId },
            include: {
                items: true,
                paymentAccount: { select: { name: true, type: true, accountNumber: true, accountName: true, branch: true, instructions: true } },
                transportNegotiations: { orderBy: { createdAt: 'asc' } } // 🆕 Ongeza hii
            }
        });

        if (!order) {
            return res.status(404).json({ error: 'Order not found.' });
        }
        if (!phone || normPhone(order.phone) !== normPhone(phone)) {
            return res.status(403).json({ error: 'Namba ya simu inahitajika na lazima ilingane na order.' });
        }

        res.json(order);

    } catch (err) {
        console.error('❌ Track order error:', err);
        res.status(500).json({ error: 'Failed to track order.' });
    }
}
async function sendToFinance(req, res) {
    try {
        const { orderId } = req.params;
        const existing = await prisma.order.findUnique({ where: { orderId } });
        if (!existing) return res.status(404).json({ error: 'Order not found.' });
        if (existing.status !== 'pending')
            return res.status(400).json({ error: `Order iko "${existing.status}", haiwezi kutumwa Finance.` });
        if (transportBlocksFinance(existing))
            return res.status(400).json({ error: 'Gharama ya usafiri bado haijakubaliwa.' });
        const { salesReviewNotes } = req.body;

        // Inabadilisha tu kama bado iko "pending" (kinga ya maombi mawili kwa pamoja)
        const claimed = await prisma.order.updateMany({
            where: { orderId, status: 'pending' },
            data: {
                status: 'ready-for-finance',
                reviewedBySales: req.user.userId,
                reviewedAtSales: new Date(),
                grandTotal: Number(existing.totalAmount) + Number(existing.transportFee || 0),
                salesReviewNotes: salesReviewNotes || existing.salesReviewNotes
            }
        });
        if (claimed.count === 0)
            return res.status(400).json({ error: 'Order imeshatumwa au imebadilishwa.' });
        const order = await prisma.order.findUnique({ where: { orderId }, include: { items: true } });
        notifyCustomer(orderId, 'reviewed');
        sendFinanceNewOrder(order).catch(err => console.error('Email Error (Finance):', err));

        inBackground('Audit log', prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'send_order_to_finance',
                entityType: 'order',
                entityId: orderId,
                details: { notes: salesReviewNotes },
                ipAddress: req.ip || 'unknown'
            }
        }));

        res.json({
            message: 'Order sent to Finance successfully!',
            order
        });

    } catch (err) {
        console.error('❌ Send to finance error:', err);
        if (err.code === 'P2025') return res.status(404).json({ error: 'Order not found.' });
        res.status(500).json({ error: 'Failed to send order.' });
    }
}
async function setupPayment(req, res) {
    try {
        const { orderId } = req.params;
        const { paymentType, paymentAccountId, paymentInstructions, paymentDeadline } = req.body;

        if (!paymentType || !['prepaid', 'postpaid'].includes(paymentType)) {
            return res.status(400).json({ error: 'Payment type must be "prepaid" or "postpaid".' });
        }

        if (paymentType === 'prepaid' && !paymentAccountId) {
            return res.status(400).json({ error: 'Payment account is required for prepaid orders.' });
        }
        if (paymentType === 'postpaid') {
            return res.status(409).json({ error: 'Postpaid lazima ipitie ukaguzi wa mkataba, idhini ya CEO, kisha Finance iachie order.' });
        }

        const existingOrder = await prisma.order.findUnique({
            where: { orderId },
            select: { contractRecordId: true, status: true }
        });
        if (!existingOrder) return res.status(404).json({ error: 'Order not found.' });
        if (existingOrder.status !== 'ready-for-finance') {
            return res.status(409).json({ error: 'Order hii si tayari kwa setup ya malipo.' });
        }

        const order = await prisma.order.update({
            where: { orderId },
            data: {
                paymentType,
                paymentAccountId: paymentAccountId || null,
                paymentInstructions: paymentInstructions || null,
                paymentDeadline: paymentDeadline ? new Date(paymentDeadline) : null,
                status: 'awaiting-payment',
                postpaidApprovedAt: null,
                postpaidApprovedBy: null
            },
            include: { items: true }
        });

        await prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'setup_payment',
                entityType: 'order',
                entityId: orderId,
                details: { paymentType, paymentAccountId },
                ipAddress: req.ip || 'unknown'
            }
        });

        notifyCustomer(orderId, 'payment-setup');

        res.json({
            message: `Payment setup complete (${paymentType})!`,
            order
        });

    } catch (err) {
        console.error('❌ Setup payment error:', err);
        if (err.code === 'P2025') return res.status(404).json({ error: 'Order not found.' });
        res.status(500).json({ error: 'Failed to setup payment.' });
    }
}
async function releasePostpaidOrder(req, res) {
    try {
        const { orderId } = req.params;
        const order = await prisma.order.findUnique({
            where: { orderId },
            include: {
                legalContract: { select: { id: true, status: true, ceoReviewedBy: true } }
            }
        });
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        if (order.status !== 'awaiting-contract-approval' || order.paymentType !== 'postpaid') {
            return res.status(409).json({ error: 'Order hii haijasubiri idhini ya mkataba wa postpaid.' });
        }
        if (!order.legalContract || order.legalContract.status !== 'approved' || !order.legalContract.ceoReviewedBy) {
            return res.status(409).json({ error: 'Mkataba bado haujaidhinishwa na CEO.' });
        }
        const result = await prisma.$transaction(async tx => {
            const changed = await tx.order.updateMany({
                where: {
                    orderId,
                    status: 'awaiting-contract-approval',
                    paymentType: 'postpaid',
                    contractRecordId: order.legalContract.id
                },
                data: {
                    status: 'postpaid-approved',
                    postpaidApprovedAt: new Date(),
                    postpaidApprovedBy: order.legalContract.ceoReviewedBy
                }
            });
            if (changed.count !== 1) return false;
            if (order.reviewedBySales) {
                await tx.notification.create({
                    data: {
                        userId: order.reviewedBySales,
                        type: 'postpaid-order-released',
                        title: `Order ${orderId} imeidhinishwa`,
                        message: `Finance imeachia order ya postpaid baada ya mkataba kuidhinishwa na CEO. Endelea na hatua zinazofuata.`,
                        link: 'sales-dashboard.html'
                    }
                });
            }
            return true;
        });
        if (!result) return res.status(409).json({ error: 'Order imebadilika. Pakia upya dashboard.' });
        const releasedOrder = await prisma.order.findUnique({
            where: { orderId },
            include: { items: true }
        });
        sendPostpaidOrderReleased(releasedOrder)
            .catch(err => console.error('Email Error (Postpaid Released):', err));
        res.json({
            message: `Order ${orderId} imeachiliwa. Sales ametaarifiwa.`,
            order: releasedOrder
        });
    } catch (err) {
        console.error('Release postpaid order error:', err);
        res.status(500).json({ error: 'Failed to release postpaid order.' });
    }
}
async function verifyPayment(req, res) {
    try {
        const { orderId } = req.params;
        const { paymentReference } = req.body;

        const existingOrder = await prisma.order.findUnique({
            where: { orderId }
        });

        if (!existingOrder) {
            return res.status(404).json({ error: 'Order not found.' });
        }

        if (existingOrder.status === 'paid')
            return res.status(400).json({ error: 'Malipo tayari yamethibitishwa.' });
        if (transportBlocksFinance(existingOrder))
            return res.status(400).json({ error: 'Usafiri haujakubaliwa.' });
        const payable = Number(existingOrder.grandTotal || existingOrder.totalAmount || 0);

        if (existingOrder.paymentAccountId) {
            const account = await prisma.companyAccount.findUnique({
                where: { id: existingOrder.paymentAccountId }
            });

            if (!account) {
                return res.status(400).json({ error: 'Payment account not found.' });
            }

            if (account.purpose !== 'collections') {
                return res.status(400).json({ error: 'Payment must be received into a Collections account.' });
            }

            const newBalance = Number(account.balance || 0) + payable;
            
            await prisma.companyAccount.update({
                where: { id: account.id },
                data: { balance: newBalance }
            });

            const resource = await prisma.financialResource.findUnique({
                where: { accountId: account.id }
            });

            if (resource) {
                const newResourceBalance = Number(resource.amount || 0) + payable;
                await prisma.financialResource.update({
                    where: { id: resource.id },
                    data: { amount: newResourceBalance }
                });
            }
            console.log(`💰 Collection account "${account.name}" updated: +${payable}`);
        }

        const receiptNumber = await generateReceiptNumber();

        const order = await prisma.order.update({
            where: { orderId },
            data: {
                status: 'paid',
                paymentVerifiedBy: req.user.userId,
                paymentVerifiedAt: new Date(),
                paymentReference: paymentReference || null,
                receiptNumber,
                receiptIssuedBy: req.user.userId,
                receiptIssuedAt: new Date()
            },
            include: { items: true } 
        });
        sendManagerApproval(order).catch(err => console.error('Email Error (Manager):', err));
        sendOrderPaidAlert(order).catch(err => console.error('Email Error (Order Paid):', err));

        await prisma.payment.create({
            data: {
                orderId,
                amount: payable,
                paymentType: order.paymentType || 'prepaid',
                paymentMethod: order.paymentAccountId ? 'Bank/Mobile' : 'Cash',
                paymentReference: paymentReference || null,
                status: 'paid',
                verifiedBy: req.user.userId,
                verifiedAt: new Date(),
                receiptNumber,
                notes: `Receipt issued automatically`
            }
        });

        await prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'verify_payment',
                entityType: 'order',
                entityId: orderId,
                details: { receiptNumber, paymentReference },
                ipAddress: req.ip || 'unknown'
            }
        });
        // Ledger INFLOW
        try {
            const { recordTransaction } = require('../services/ledger.service');
            const resource = order.paymentAccountId ? await prisma.financialResource.findUnique({
                where: { accountId: order.paymentAccountId }
            }) : null;

            if (resource) {
                await recordTransaction({
                    resourceId: resource.id,
                    type: 'INFLOW',
                    amount: payable,
                    source: 'SALES',
                    sourceId: order.orderId,
                    sourceModel: 'Order',
                    reference: receiptNumber,
                    description: `Payment received from ${order.customerName || 'Customer'} (${order.phone || '—'})`,
                    createdBy: req.user.fullName || 'Finance Officer'
                });
                console.log(`💰 Ledger: Sales INFLOW recorded — TSh ${payable.toLocaleString()}`);
            }
        } catch (ledgerErr) {
            console.error('⚠️ Ledger error (order still verified):', ledgerErr.message);
        }

        notifyCustomer(orderId, 'paid');

        res.json({
            message: 'Payment verified successfully! Sent to Manager for approval.',
            receiptNumber,
            order
        });

    } catch (err) {
        console.error('❌ Verify payment error:', err);
        if (err.code === 'P2025') return res.status(404).json({ error: 'Order not found.' });
        res.status(500).json({ error: 'Failed to verify payment.' });
    }
}
async function managerApprove(req, res) {
    try {
        const { orderId } = req.params;

        const order = await prisma.order.update({
            where: { orderId },
            data: { status: 'manager-approved' },
            include: { items: true }
        });
        sendCEOApproval(order).catch(err => console.error('Email Error (CEO):', err));

        await prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'manager_approve_order',
                entityType: 'order',
                entityId: orderId,
                ipAddress: req.ip || 'unknown'
            }
        });

        res.json({ message: 'Order approved by Manager! Sent to CEO.', order });
    } catch (err) {
        console.error('❌ Manager approval error:', err);
        if (err.code === 'P2025') return res.status(404).json({ error: 'Order not found.' });
        res.status(500).json({ error: 'Failed to approve order.' });
    }
}
async function ceoApprove(req, res) {
    try {
        const { orderId } = req.params;

        const order = await prisma.order.update({
            where: { orderId },
            data: { status: 'ceo-approved' },
            include: { items: true }
        });
        if (!isSelfPickup(order)) notifyCustomer(orderId, 'approved');
        sendOrderApprovedForDelivery(order).catch(err => console.error('Email Error (Delivery):', err));

        await prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'ceo_approve_order',
                entityType: 'order',
                entityId: orderId,
                ipAddress: req.ip || 'unknown'
            }
        });

        res.json({ message: 'Order fully approved by CEO! Ready for delivery.', order });
    } catch (err) {
        console.error('❌ CEO approval error:', err);
        if (err.code === 'P2025') return res.status(404).json({ error: 'Order not found.' });
        res.status(500).json({ error: 'Failed to approve order.' });
    }
}
async function setDelivery(req, res) {
    try {
        const { orderId } = req.params;
        const { deliveryInfo, deliveryDate } = req.body;

        const existing = await prisma.order.findUnique({ where: { orderId } });
        if (!existing) return res.status(404).json({ error: 'Order not found.' });
        if (isSelfPickup(existing))
            return res.status(400).json({ error: 'Order hii ni Self Pickup, haihitaji delivery.' });

        const order = await prisma.order.update({
            where: { orderId },
            data: {
                deliveryInfo: deliveryInfo || null,
                deliveryDate: deliveryDate ? new Date(deliveryDate) : null
            }
        });

        res.json({
            message: 'Delivery info updated!',
            order
        });

    } catch (err) {
        console.error('❌ Set delivery error:', err);
        if (err.code === 'P2025') return res.status(404).json({ error: 'Order not found.' });
        res.status(500).json({ error: 'Failed to update delivery.' });
    }
}

// ================================================================
// SALES MARK DELIVERED
// PUT /api/orders/:orderId/mark-delivered
// ================================================================
async function markDelivered(req, res) {
    try {
        const { orderId } = req.params;

        const existing = await prisma.order.findUnique({ where: { orderId } });
        if (!existing) return res.status(404).json({ error: 'Order not found.' });
        if (isSelfPickup(existing))
            return res.status(400).json({ error: 'Order hii ni Self Pickup, haihitaji delivery.' });

        const order = await prisma.order.update({
            where: { orderId },
            data: {
                status: 'delivered',
                deliveredBy: req.user.userId,
                deliveredAt: new Date()
            }
        });

        inBackground('Audit log', prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'mark_delivered',
                entityType: 'order',
                entityId: orderId,
                ipAddress: req.ip || 'unknown'
            }
        }));

        notifyCustomer(orderId, 'delivered');

        res.json({
            message: 'Order marked as delivered!',
            order
        });

    } catch (err) {
        console.error('❌ Mark delivered error:', err);
        if (err.code === 'P2025') return res.status(404).json({ error: 'Order not found.' });
        res.status(500).json({ error: 'Failed to mark delivered.' });
    }
}

// ================================================================
// MARK ORDER AS COMPLETED (Finance)
// PUT /api/orders/:orderId/complete
// ================================================================
async function completeOrder(req, res) {
    try {
        const { orderId } = req.params;

        const order = await prisma.order.update({
            where: { orderId },
            data: { status: 'completed' }
        });

        res.json({
            message: 'Order completed!',
            order
        });

    } catch (err) {
        console.error('❌ Complete order error:', err);
        if (err.code === 'P2025') return res.status(404).json({ error: 'Order not found.' });
        res.status(500).json({ error: 'Failed to complete order.' });
    }
}

// ================================================================
// REJECT ORDER
// PUT /api/orders/:orderId/reject
// ================================================================
async function rejectOrder(req, res) {
    try {
        const { orderId } = req.params;
        const { reason } = req.body;

        const order = await prisma.order.update({
            where: { orderId },
            data: {
                status: 'rejected',
                notes: reason ? `[REJECTED] ${reason}` : undefined
            }
        });

        inBackground('Audit log', prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'reject_order',
                entityType: 'order',
                entityId: orderId,
                details: { reason },
                ipAddress: req.ip || 'unknown'
            }
        }));

        if (order.marketingPlanId) {
            inBackground('Marketing KPI', marketingController.recalculateKpiFromOrders(order.marketingPlanId));
        }

        notifyCustomer(orderId, 'rejected', { reason });

        res.json({
            message: 'Order rejected.',
            order
        });

    } catch (err) {
        console.error('❌ Reject order error:', err);
        if (err.code === 'P2025') return res.status(404).json({ error: 'Order not found.' });
        res.status(500).json({ error: 'Failed to reject order.' });
    }
}

// ================================================================
// SALES EDIT ORDER
// PUT /api/orders/:orderId/sales-edit
// ================================================================
async function salesEditOrder(req, res) {
    try {
        const { orderId } = req.params;
        const { items, customerName, phone, email, region, district, deliveryAddress, deliveryType, expectedDate, timeSlot, notes, salesReviewNotes } = req.body;

        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'At least one item is required.' });
        }

        const existing = await prisma.order.findUnique({
            where: { orderId },
            include: { items: true }
        });

        if (!existing) {
            return res.status(404).json({ error: 'Order not found.' });
        }

        if (existing.status !== 'pending') {
            return res.status(400).json({
                error: `Cannot edit order with status "${existing.status}". Only pending orders can be edited.`
            });
        }

        const totalItems = items.length;
        const totalQuantity = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
        const totalAmount = items.reduce((sum, item) => sum + ((item.unitPrice || 0) * (item.quantity || 0)), 0);

        const order = await prisma.$transaction(async (prisma) => {
            const updated = await prisma.order.update({
                where: { orderId },
                data: {
                    customerName: customerName !== undefined ? customerName : existing.customerName,
                    phone: phone !== undefined ? phone : existing.phone,
                    email: email !== undefined ? email : existing.email,
                    region: region !== undefined ? region : existing.region,
                    district: district !== undefined ? district : existing.district,
                    grandTotal: totalAmount + Number(existing.transportFee || 0),
                    deliveryAddress: deliveryAddress !== undefined ? deliveryAddress : existing.deliveryAddress,
                    deliveryType: deliveryType !== undefined ? deliveryType : existing.deliveryType,
                    expectedDate: expectedDate !== undefined ? (expectedDate ? new Date(expectedDate) : null) : existing.expectedDate,
                    timeSlot: timeSlot !== undefined ? timeSlot : existing.timeSlot,
                    notes: notes !== undefined ? notes : existing.notes,
                    salesReviewNotes: salesReviewNotes !== undefined ? salesReviewNotes : existing.salesReviewNotes,
                    totalAmount,
                    totalItems,
                    totalQuantity,
                    items: {
                        deleteMany: {},
                        create: items.map(item => ({
                            productName: item.productName,
                            unitPrice: item.unitPrice,
                            quantity: item.quantity,
                            subtotal: item.unitPrice * item.quantity
                        }))
                    }
                },
                include: { items: true }
            });

            return updated;
        });

        inBackground('Audit log', prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'sales_edit_order',
                entityType: 'order',
                entityId: orderId,
                details: { totalAmount, totalItems },
                ipAddress: req.ip || 'unknown'
            }
        }));

        notifyCustomer(orderId, 'updated');

        res.json({
            message: 'Order updated successfully!',
            order
        });

    } catch (err) {
        console.error('❌ Sales edit order error:', err);
        res.status(500).json({ error: 'Failed to update order.' });
    }    
}

// ================================================================
// CONFIRM DELIVERY — Customer anathibitisha amepokea mzigo
// PUBLIC — haihitaji token
// ================================================================
async function confirmDelivery(req, res) {
    try {
        const { orderId } = req.params;
        const { confirmedBy, confirmedAt, phone } = req.body || {};

        console.log(`📦 Confirm delivery request for: ${orderId}`);

        const order = await prisma.order.findUnique({
            where: { orderId: orderId }
        });

        if (!order) {
            return res.status(404).json({ error: 'Order not found', orderId: orderId });
        }

        if (!phone || normPhone(phone) !== normPhone(order.phone)) {
            return res.status(403).json({ error: 'Namba ya simu hailingani.' });
        }

        const allowedStatuses = ['delivered', 'paid', 'completed'];
        if (!allowedStatuses.includes(order.status)) {
            return res.status(400).json({
                error: `Order cannot be confirmed. Current status: ${order.status}. Order must be delivered or paid first.`,
                currentStatus: order.status
            });
        }

        if (order.deliveryConfirmed === true) {
            return res.status(400).json({
                error: 'Delivery already confirmed',
                confirmedAt: order.deliveryConfirmedAt
            });
        }

        const updatedOrder = await prisma.order.update({
            where: { orderId: orderId },
            data: {
                deliveryConfirmed: true,
                deliveryConfirmedAt: confirmedAt ? new Date(confirmedAt) : new Date(),
                deliveryConfirmedBy: confirmedBy || 'Customer',
                status: 'completed',
                completedAt: new Date()
            }
        });

        console.log(`✅ Delivery confirmed for ${orderId}`);

        notifyCustomer(orderId, 'completed');

        return res.json({
            success: true,
            message: 'Delivery confirmed successfully. Order is now completed.',
            order: {
                orderId: updatedOrder.orderId,
                status: updatedOrder.status,
                receiptNumber: updatedOrder.receiptNumber,
                deliveryConfirmed: updatedOrder.deliveryConfirmed,
                deliveryConfirmedAt: updatedOrder.deliveryConfirmedAt,
                deliveryConfirmedBy: updatedOrder.deliveryConfirmedBy,
                completedAt: updatedOrder.completedAt
            }
        });

    } catch (err) {
        console.error('❌ Confirm delivery error:', err);
        return res.status(500).json({ error: err.message || 'Server error while confirming delivery' });
    }
}
// ================================================================
// 🆕 GET TRANSPORT NEGOTIATIONS
// GET /api/orders/:orderId/transport/negotiations
// ================================================================
async function getTransportNegotiations(req, res) {
    try {
        const { orderId } = req.params;

        const order = await prisma.order.findUnique({
            where: { orderId },
            include: {
                transportNegotiations: {
                    orderBy: { createdAt: 'asc' }
                }
            }
        });

        if (!order) return res.status(404).json({ error: 'Order not found.' });

        res.json({
            orderId: order.orderId,
            transportFeeStatus: order.transportFeeStatus,
            transportFeeEstimate: order.transportFeeEstimate,
            transportFee: order.transportFee,
            grandTotal: order.grandTotal,
            negotiations: order.transportNegotiations
        });
    } catch (err) {
        console.error('❌ Get transport negotiations error:', err);
        res.status(500).json({ error: 'Failed to fetch negotiations.' });
    }
}

// MTEJA ANAWEKA OFFER
async function customerNegotiateTransport(req, res) {
    try {
        const { orderId } = req.params;
        const { amount, note, phone } = req.body;
        const amt = Number(amount);
        if (!amt || amt <= 0) return res.status(400).json({ error: 'Weka bei sahihi.' });

        const order = await prisma.order.findUnique({
            where: { orderId },
            include: { transportNegotiations: { orderBy: { createdAt: 'desc' }, take: 1 } }
        });
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        if (normPhone(phone) !== normPhone(order.phone))
            return res.status(403).json({ error: 'Namba ya simu hailingani.' });
        if (!isCompanyDelivery(order))
            return res.status(400).json({ error: 'Order hii haitumii usafiri wa kampuni.' });
        if (order.status !== 'pending')
            return res.status(400).json({ error: 'Order imeshapita hatua ya mapitio ya sales.' });
        if (order.transportFeeStatus === 'agreed')
            return res.status(400).json({ error: 'Usafiri tayari umekubaliwa.' });

        const last = order.transportNegotiations[0];
        if (!last && order.transportFeeStatus === 'company-to-fill')
            return res.status(400).json({ error: 'Subiri kampuni iweke bei ya usafiri.' });
        if (last && last.proposedBy === 'customer' && last.status === 'pending')
            return res.status(400).json({ error: 'Una offer inayosubiri majibu ya sales.' });

        const [, negotiation] = await prisma.$transaction([
            prisma.transportNegotiation.updateMany({
                where: { orderId, status: 'pending' }, data: { status: 'countered' }
            }),
            prisma.transportNegotiation.create({
                data: { orderId, proposedBy: 'customer', amount: amt, note: note || null, status: 'pending' }
            }),
            prisma.order.update({
                where: { orderId }, data: { transportFeeStatus: 'negotiation-requested' }
            })
        ]);
        res.json({ message: 'Offer imewasilishwa. Sales watajibu hivi punde.', negotiation });
    } catch (err) {
        console.error('❌ Customer negotiate transport error:', err);
        res.status(500).json({ error: 'Failed to submit negotiation.' });
    }
}

// MTEJA ANAKUBALI OFFER YA SALES
async function customerAcceptTransport(req, res) {
    try {
        const { orderId } = req.params;
        const { phone } = req.body || {};

        const order = await prisma.order.findUnique({
            where: { orderId },
            include: { transportNegotiations: { orderBy: { createdAt: 'desc' }, take: 1 } }
        });
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        if (normPhone(phone) !== normPhone(order.phone))
            return res.status(403).json({ error: 'Namba ya simu hailingani.' });
        if (order.status !== 'pending' || order.transportFeeStatus === 'agreed')
            return res.status(400).json({ error: 'Hakuna offer ya kukubali.' });

        const last = order.transportNegotiations[0];
        if (!last || last.proposedBy !== 'sales' || last.status !== 'pending')
            return res.status(400).json({ error: 'Hakuna offer ya sales inayosubiri.' });

        const fee = Number(last.amount);
        await prisma.$transaction([
            prisma.transportNegotiation.update({ where: { id: last.id }, data: { status: 'accepted' } }),
            prisma.order.update({
                where: { orderId },
                data: {
                    transportFee: fee,
                    transportFeeStatus: 'agreed',
                    grandTotal: Number(order.totalAmount) + fee
                }
            })
        ]);
        notifyCustomer(orderId, 'transport-agreed');
        res.json({
            message: 'Usafiri umekubaliwa.',
            order: { orderId, transportFee: fee, transportFeeStatus: 'agreed',
                     grandTotal: Number(order.totalAmount) + fee }
        });
    } catch (err) {
        console.error('❌ Customer accept transport error:', err);
        res.status(500).json({ error: 'Failed to accept transport fee.' });
    }
}

// SALES ANAJIBU
async function salesRespondTransport(req, res) {
    try {
        const { orderId } = req.params;
        const { action, amount, note } = req.body;
        if (!['accept_customer', 'counter', 'reject'].includes(action))
            return res.status(400).json({ error: 'Invalid action.' });

        const order = await prisma.order.findUnique({
            where: { orderId },
            include: { transportNegotiations: { orderBy: { createdAt: 'desc' }, take: 1 } }
        });
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        if (!isCompanyDelivery(order))
            return res.status(400).json({ error: 'Order hii haitumii usafiri wa kampuni.' });
        if (order.status !== 'pending')
            return res.status(400).json({ error: 'Order imeshapita hatua ya sales.' });
        if (order.transportFeeStatus === 'agreed')
            return res.status(400).json({ error: 'Usafiri tayari umekubaliwa.' });

        const last = order.transportNegotiations[0];
        const customerPending = last && last.proposedBy === 'customer' && last.status === 'pending';

        if (action === 'accept_customer') {
            if (!customerPending) return res.status(400).json({ error: 'Hakuna offer ya mteja inayosubiri.' });
            const fee = Number(last.amount);
            await prisma.$transaction([
                prisma.transportNegotiation.update({ where: { id: last.id }, data: { status: 'accepted' } }),
                prisma.order.update({
                    where: { orderId },
                    data: { transportFee: fee, transportFeeStatus: 'agreed',
                            grandTotal: Number(order.totalAmount) + fee }
                })
            ]);
            notifyCustomer(orderId, 'transport-agreed');
            return res.json({ message: `Offer ya mteja imekubaliwa — TSh ${fee.toLocaleString()}`,
                order: { orderId, transportFee: fee, transportFeeStatus: 'agreed',
                         grandTotal: Number(order.totalAmount) + fee } });
        }

        if (action === 'counter') {
            const amt = Number(amount);
            if (!amt || amt <= 0) return res.status(400).json({ error: 'Weka bei sahihi.' });
            const [, negotiation] = await prisma.$transaction([
                prisma.transportNegotiation.updateMany({
                    where: { orderId, status: 'pending' }, data: { status: 'countered' }
                }),
                prisma.transportNegotiation.create({
                    data: { orderId, proposedBy: 'sales', proposedById: req.user?.userId || null,
                            amount: amt, note: note || null, status: 'pending' }
                }),
                prisma.order.update({ where: { orderId }, data: { transportFeeStatus: 'counter-offered' } })
            ]);
            notifyCustomer(orderId, 'transport-offer', { amount: amt, note });
            return res.json({ message: `Bei imetumwa — TSh ${amt.toLocaleString()}`, negotiation });
        }

        // reject
        if (!customerPending) return res.status(400).json({ error: 'Hakuna offer ya mteja ya kukataa.' });
        await prisma.$transaction([
            prisma.transportNegotiation.update({ where: { id: last.id }, data: { status: 'rejected' } }),
            prisma.order.update({ where: { orderId }, data: { transportFeeStatus: 'rejected' } })
        ]);
        notifyCustomer(orderId, 'transport-rejected');
        res.json({ message: 'Offer imekataliwa.', order: { orderId, transportFeeStatus: 'rejected' } });
    } catch (err) {
        console.error('❌ Sales respond transport error:', err);
        res.status(500).json({ error: 'Failed to respond to negotiation.' });
    }
}
// ================================================================
// EXPORTS
// ================================================================
module.exports = {
    createOrder,
    listOrders,
    getOrder,
    trackOrder,
    salesEditOrder,
    sendToFinance,
    setupPayment,
    releasePostpaidOrder,
    verifyPayment,
    managerApprove,
    ceoApprove,
    setDelivery,
    markDelivered,
    completeOrder,
    rejectOrder,
    confirmDelivery,
    // 🆕 TRANSPORT
    getTransportNegotiations,
    customerNegotiateTransport,
    customerAcceptTransport,
    salesRespondTransport
};