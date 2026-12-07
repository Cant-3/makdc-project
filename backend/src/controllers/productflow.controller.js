// ================================================================
// MAK DC INVESTMENT — PRODUCT FLOW CONTROLLER (FINAL)
// Sales → Procurement (materials) → Production → Procurement (pokea)
//       → Sales (kubali) → index.html
//
// Kila hatua inalindwa na "stage check" ndani ya transaction, kwa hiyo
// double-click au request mbili kwa wakati mmoja haziwezi kurudia hatua.
//
// Marekebisho ya toleo hili:
//  • Product.flowStage sasa inaendana na hatua ya flow kila wakati
//  • Jina la bidhaa iliyoghairiwa linaweza kutumika tena
//  • Production akizalisha 0 nzuri, Procurement anaweza kufunga (cancel)
//  • Kughairi baada ya "return" kunarekodi bidhaa kama hasara (damagedStock)
//  • GET /:id inarudisha historia KAMILI
// ================================================================

const { prisma } = require('../config/database');

const STAGES = {
    AWAITING_PROCUREMENT: 'AWAITING_PROCUREMENT',
    AT_PRODUCTION: 'AT_PRODUCTION',
    IN_PRODUCTION: 'IN_PRODUCTION',
    READY_FOR_PROCUREMENT: 'READY_FOR_PROCUREMENT',
    RECEIVED: 'RECEIVED',
    RELEASED_TO_SALES: 'RELEASED_TO_SALES',
    RETURNED_TO_PROCUREMENT: 'RETURNED_TO_PROCUREMENT',
    LISTED: 'LISTED',
    CANCELLED: 'CANCELLED'
};

// ---------------- helpers ----------------
const num = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
const uidOf = (req) => parseInt(req.user?.userId ?? req.user?.id) || null;
const nameOf = (req) => req.user?.fullName || req.user?.name || 'User';
const roleOf = (req) => req.user?.role || null;

class FlowError extends Error {
    constructor(message, status = 400) { super(message); this.status = status; }
}

function fail(res, err, label) {
    if (err instanceof FlowError) return res.status(err.status).json({ error: err.message });
    console.error(`❌ ProductFlow ${label}:`, err);
    return res.status(500).json({ error: 'Hitilafu ya server. Jaribu tena.' });
}

async function genFlowNo(tx) {
    const d = new Date();
    const prefix = `PF-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    const last = await tx.productFlow.findFirst({
        where: { flowNo: { startsWith: prefix } }, orderBy: { id: 'desc' }
    });
    const n = last ? parseInt(last.flowNo.split('-').pop()) + 1 : 1;
    return `${prefix}-${String(n).padStart(4, '0')}`;
}

async function genBatchNo(tx) {
    const d = new Date();
    const prefix = `BATCH-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const last = await tx.productionBatch.findFirst({
        where: { batchNo: { startsWith: prefix } }, orderBy: { id: 'desc' }
    });
    const n = last ? parseInt(last.batchNo.split('-').pop()) + 1 : 1;
    return `${prefix}-${String(n).padStart(3, '0')}`;
}

/**
 * Hamisha stage kwa usalama: inafanya kazi tu kama stage ya sasa iko kwenye `from`.
 * Ikiwa request ya pili inafika (double click), count = 0 → inakataliwa.
 * Pia inasawazisha Product.flowStage na kuandika history.
 */
async function moveStage(tx, flowId, from, to, data, req, note) {
    const fromList = Array.isArray(from) ? from : [from];
    const current = await tx.productFlow.findUnique({
        where: { id: flowId }, select: { stage: true, productId: true }
    });
    if (!current) throw new FlowError('Mchakato wa bidhaa haujapatikana.', 404);

    const r = await tx.productFlow.updateMany({
        where: { id: flowId, stage: { in: fromList } },
        data: { stage: to, ...data }
    });
    if (r.count === 0) {
        throw new FlowError('Hatua hii tayari imeshafanyika au hairuhusiwi kwa hali ya sasa. Refresh ukurasa.', 409);
    }

    await tx.product.update({ where: { id: current.productId }, data: { flowStage: to } });

    await tx.productFlowHistory.create({
        data: {
            flowId, fromStage: current.stage, toStage: to,
            actorId: uidOf(req) || 0, actorName: nameOf(req), actorRole: roleOf(req),
            note: note || null
        }
    });
}

const FLOW_INCLUDE = {
    product: { select: { id: true, name: true, description: true, price: true, unit: true, category: true, tag: true, image: true, isActive: true, flowStage: true, stock: true } },
    materials: { include: { material: { select: { id: true, name: true, unit: true, currentStock: true } } } },
    history: { orderBy: { createdAt: 'desc' }, take: 12 }
};

async function loadFlow(tx, id) {
    const flow = await tx.productFlow.findUnique({ where: { id: parseInt(id) }, include: FLOW_INCLUDE });
    if (!flow) throw new FlowError('Mchakato wa bidhaa haujapatikana.', 404);
    return flow;
}

// Kiasi cha material kilichopewa production lakini bado hakijatumika
async function allocatedOpen(tx, materialId) {
    const rows = await tx.productFlowMaterial.findMany({
        where: {
            materialId,
            flow: { stage: { in: [STAGES.AT_PRODUCTION, STAGES.IN_PRODUCTION] } }
        }
    });
    return rows.reduce((s, r) => s + Math.max(0, r.quantityIssued - r.quantityUsed - r.quantityReturned), 0);
}

// Funga monitoring ya materials: kilichobaki kinarudishwa kwenye stock inayopatikana
async function closeMaterials(tx, flow) {
    for (const m of flow.materials) {
        const left = Math.max(0, m.quantityIssued - m.quantityUsed - m.quantityReturned);
        if (left > 0) {
            await tx.productFlowMaterial.update({ where: { id: m.id }, data: { quantityReturned: { increment: left } } });
        }
    }
}

// ================================================================
// GET /api/product-flow?stage=A,B
// ================================================================
async function listFlows(req, res) {
    try {
        const { stage } = req.query;
        const where = {};
        if (stage) where.stage = { in: String(stage).split(',').map(s => s.trim()).filter(Boolean) };
        const flows = await prisma.productFlow.findMany({
            where, include: FLOW_INCLUDE, orderBy: { updatedAt: 'desc' }, take: 200
        });
        res.json(flows);
    } catch (err) { fail(res, err, 'list'); }
}

// GET /api/product-flow/summary  → hesabu kwa kila stage (kwa badges)
async function summary(req, res) {
    try {
        const g = await prisma.productFlow.groupBy({ by: ['stage'], _count: { _all: true } });
        const out = {};
        g.forEach(x => { out[x.stage] = x._count._all; });
        res.json(out);
    } catch (err) { fail(res, err, 'summary'); }
}

// GET /api/product-flow/materials → malighafi + stock za Store (zilizopo kwenye addStockItem)
async function listMaterials(req, res) {
    try {
        const mats = await prisma.rawMaterial.findMany({ where: { status: 'active' }, orderBy: { name: 'asc' } });
        const open = await prisma.productFlowMaterial.findMany({
            where: { flow: { stage: { in: [STAGES.AT_PRODUCTION, STAGES.IN_PRODUCTION] } } }
        });
        const alloc = {};
        open.forEach(r => {
            alloc[r.materialId] = (alloc[r.materialId] || 0) + Math.max(0, r.quantityIssued - r.quantityUsed - r.quantityReturned);
        });

        const result = mats.map(m => ({
            id: m.id,
            name: m.name,
            unit: m.unit,
            currentStock: m.currentStock,
            allocated: alloc[m.id] || 0,
            available: Math.max(0, m.currentStock - (alloc[m.id] || 0)),
            unitCost: m.unitCost
        }));

        // Unganisha pia bidhaa zilizopo kwenye Store (stock_items)
        try {
            const storeItems = await prisma.$queryRawUnsafe(
                `SELECT id, item_name, unit, quantity, unit_price FROM stock_items WHERE quantity > 0 ORDER BY item_name ASC`
            );
            const seenNames = new Set(result.map(x => x.name.toLowerCase().trim()));
            for (const s of (storeItems || [])) {
                const nm = String(s.item_name || '').trim();
                if (!nm || seenNames.has(nm.toLowerCase())) continue;
                seenNames.add(nm.toLowerCase());
                result.push({
                    id: `stock_${s.id}`,
                    stockItemId: s.id,
                    name: nm,
                    unit: s.unit || 'pcs',
                    currentStock: Number(s.quantity || 0),
                    allocated: 0,
                    available: Number(s.quantity || 0),
                    unitCost: Number(s.unit_price || 0)
                });
            }
        } catch (_) { /* kama stock_items haipo, endelea na rawMaterial */ }

        res.json(result);
    } catch (err) { fail(res, err, 'materials'); }
}


// GET /api/product-flow/:id → flow moja na historia KAMILI
async function getFlow(req, res) {
    try {
        const flow = await prisma.productFlow.findUnique({
            where: { id: parseInt(req.params.id) },
            include: { ...FLOW_INCLUDE, history: { orderBy: { createdAt: 'desc' } } }
        });
        if (!flow) throw new FlowError('Mchakato wa bidhaa haujapatikana.', 404);
        res.json(flow);
    } catch (err) { fail(res, err, 'get'); }
}

// ================================================================
// 1. SALES: anaanzisha bidhaa → inaenda kwa Procurement
// POST /api/product-flow
// ================================================================
async function createFlow(req, res) {
    try {
        const { name, description, price, unit, category, tag, image, targetQty, notes } = req.body;
        const cleanName = String(name || '').trim();
        if (!cleanName) throw new FlowError('Jina la bidhaa ni lazima.');
        if (!(num(price) > 0)) throw new FlowError('Bei lazima iwe zaidi ya 0.');
        if (!(num(targetQty) > 0)) throw new FlowError('Kiasi kinachotakiwa kuzalishwa ni lazima.');

        const result = await prisma.$transaction(async (tx) => {
            const exists = await tx.product.findUnique({ where: { name: cleanName } });
            let product;
            const productData = {
                description: description || null, price: num(price),
                unit: unit || 'per piece', category: category || null, tag: tag || null, image: image || null,
                stock: 0, isActive: false, availableForSale: false, flowStage: STAGES.AWAITING_PROCUREMENT
            };

            if (exists) {
                // Jina lililoghairiwa (na lisilo na stock) linaweza kutumika tena
                if (exists.flowStage === STAGES.CANCELLED && !exists.isActive && (exists.stock || 0) === 0) {
                    product = await tx.product.update({ where: { id: exists.id }, data: productData });
                } else {
                    throw new FlowError('Jina la bidhaa hili tayari lipo.');
                }
            } else {
                product = await tx.product.create({ data: { name: cleanName, ...productData } });
            }

            const flowNo = await genFlowNo(tx);
            const flow = await tx.productFlow.create({
                data: {
                    flowNo, productId: product.id, targetQty: num(targetQty),
                    stage: STAGES.AWAITING_PROCUREMENT, salesNotes: notes || null,
                    createdById: uidOf(req) || 0, createdByName: nameOf(req)
                }
            });
            await tx.productFlowHistory.create({
                data: {
                    flowId: flow.id, fromStage: null, toStage: STAGES.AWAITING_PROCUREMENT,
                    actorId: uidOf(req) || 0, actorName: nameOf(req), actorRole: roleOf(req),
                    note: notes || 'Bidhaa mpya imetumwa kwa Procurement'
                }
            });
            return flow;
        });

        res.status(201).json({ message: 'Bidhaa imetumwa kwa Procurement.', flow: await loadFlow(prisma, result.id) });
    } catch (err) { fail(res, err, 'create'); }
}

// ================================================================
// 2. PROCUREMENT: anaweka materials na kupeleka Production
// PUT /api/product-flow/:id/dispatch
// body: { materials: [{ materialId | newName+unit, quantity, purchasedQty?, unitCost?, supplier? }], notes }
// ================================================================
async function dispatchToProduction(req, res) {
    try {
        const { materials, notes } = req.body;
        const lines = Array.isArray(materials) ? materials : [];
        if (lines.length === 0) throw new FlowError('Weka angalau material moja.');

        const flowId = parseInt(req.params.id);
        await prisma.$transaction(async (tx) => {
            const flow = await loadFlow(tx, flowId);
            if (flow.stage !== STAGES.AWAITING_PROCUREMENT) {
                throw new FlowError('Mchakato huu hauko kwenye hatua ya Procurement.', 409);
            }
            const merged = new Map();

            for (const line of lines) {
                const qty = num(line.quantity);
                if (!(qty > 0)) throw new FlowError('Kila material lazima iwe na kiasi zaidi ya 0.');

                let material = null;

                // 1. Ikiwa imechaguliwa kutoka kwenye Store (stock_items -> 'stock_12')
                if (line.materialId && String(line.materialId).startsWith('stock_')) {
                    const stId = parseInt(String(line.materialId).replace('stock_', ''), 10);
                    const stRows = await tx.$queryRawUnsafe(`SELECT * FROM stock_items WHERE id = $1`, stId);
                    const st = stRows && stRows[0];
                    if (!st) throw new FlowError('Bidhaa haikupatikana kwenye Store.');

                    const bought = num(line.purchasedQty);
                    if (Number(st.quantity) + bought < qty) {
                        throw new FlowError(`Stock ya ${st.item_name} kwenye Store haitoshi. Iliyopo: ${st.quantity} ${st.unit}.`);
                    }

                    const deductFromStore = Math.min(Number(st.quantity), qty);
                    if (deductFromStore > 0) {
                        await tx.$executeRawUnsafe(
                            `UPDATE stock_items SET quantity = quantity - $1, updated_at = NOW() WHERE id = $2`,
                            deductFromStore, stId
                        );
                    }

                    material = await tx.rawMaterial.findFirst({
                        where: { name: { equals: String(st.item_name).trim(), mode: 'insensitive' } }
                    });
                    if (!material) {
                        material = await tx.rawMaterial.create({
                            data: {
                                name: String(st.item_name).trim(),
                                unit: String(st.unit || 'pcs').trim(),
                                currentStock: deductFromStore,
                                unitCost: Number(st.unit_price || 0),
                                reorderLevel: 0,
                                status: 'active'
                            }
                        });
                    } else if (deductFromStore > 0) {
                        material = await tx.rawMaterial.update({
                            where: { id: material.id },
                            data: { currentStock: { increment: deductFromStore } }
                        });
                    }
                }
                // 2. Ikiwa ipo tayari kwenye RawMaterial
                else if (line.materialId) {
                    material = await tx.rawMaterial.findUnique({ where: { id: parseInt(line.materialId) } });
                }
                // 3. Ikiwa ni Material mpya kabisa
                else if (line.newName && line.unit) {
                    material = await tx.rawMaterial.findFirst({
                        where: { name: { equals: String(line.newName).trim(), mode: 'insensitive' } }
                    });
                    if (!material) {
                        material = await tx.rawMaterial.create({
                            data: { name: String(line.newName).trim(), unit: String(line.unit).trim(), reorderLevel: 0, status: 'active' }
                        });
                    }
                }

                if (!material) throw new FlowError('Material haijapatikana. Chagua au andika jina na unit.');

                // Procurement amenunua stock mpya? Irekodi kama receipt.
                const bought = num(line.purchasedQty);
                if (bought > 0) {
                    const cost = line.unitCost !== undefined && line.unitCost !== '' ? num(line.unitCost) : num(material.unitCost);
                    await tx.rawMaterialReceipt.create({
                        data: {
                            materialId: material.id,
                            quantity: bought,
                            unitCost: cost,
                            totalCost: bought * cost,
                            supplier: line.supplier || null,
                            notes: `Product Flow ${flow.flowNo}`,
                            receivedById: uidOf(req) || 1
                        }
                    });
                    await tx.rawMaterial.update({
                        where: { id: material.id },
                        data: { currentStock: { increment: bought } }
                    });
                }

                merged.set(material.id, (merged.get(material.id) || 0) + qty);
            }

            for (const [materialId, qty] of merged) {
                const mat = await tx.rawMaterial.findUnique({ where: { id: materialId } });
                const alloc = await allocatedOpen(tx, materialId);
                const available = mat.currentStock - alloc;
                if (qty > available + 1e-9) {
                    throw new FlowError(`Stock ya ${mat.name} haitoshi. Inayopatikana: ${available} ${mat.unit}, uliyoomba: ${qty}.`);
                }
                await tx.productFlowMaterial.upsert({
                    where: { flowId_materialId: { flowId, materialId } },
                    create: { flowId, materialId, quantityIssued: qty },
                    update: { quantityIssued: qty }
                });
            }

            await moveStage(
                tx,
                flowId,
                STAGES.AWAITING_PROCUREMENT,
                STAGES.AT_PRODUCTION,
                { procurementNotes: notes || null },
                req,
                notes || 'Materials zimepelekwa Production'
            );
        }, { timeout: 30000, maxWait: 10000 });

        res.json({ message: 'Materials zimepelekwa Production.', flow: await loadFlow(prisma, flowId) });
    } catch (err) { fail(res, err, 'dispatch'); }
}


// ================================================================
// 3a. PRODUCTION: anaanza uzalishaji
// PUT /api/product-flow/:id/start
// ================================================================
async function startProduction(req, res) {
    try {
        const flowId = parseInt(req.params.id);
        await prisma.$transaction(async (tx) => {
            await loadFlow(tx, flowId);
            await moveStage(tx, flowId, STAGES.AT_PRODUCTION, STAGES.IN_PRODUCTION, {}, req, 'Uzalishaji umeanza');
        });
        res.json({ message: 'Uzalishaji umeanza.', flow: await loadFlow(prisma, flowId) });
    } catch (err) { fail(res, err, 'start'); }
}

// ================================================================
// 3b. PRODUCTION: amekamilisha → inashuka kwa Procurement
// PUT /api/product-flow/:id/complete
// body: { quantityGood, quantityDamaged, damagedReason, shift, workersCount, machineUsed, usages:[{materialId, quantityUsed}], notes }
// ================================================================
async function completeProduction(req, res) {
    try {
        const flowId = parseInt(req.params.id);
        const { quantityGood, quantityDamaged, damagedReason, shift, workersCount, machineUsed, usages, notes } = req.body;
        const good = num(quantityGood), damaged = num(quantityDamaged);
        if (good < 0 || damaged < 0 || good + damaged <= 0) throw new FlowError('Weka kiasi kilichozalishwa (nzuri au kilichoharibika).');
        if (damaged > 0 && !String(damagedReason || '').trim()) throw new FlowError('Andika sababu ya bidhaa zilizoharibika.');

        await prisma.$transaction(async (tx) => {
            const flow = await loadFlow(tx, flowId);
            if (flow.stage !== STAGES.IN_PRODUCTION && flow.stage !== STAGES.AT_PRODUCTION) {
                throw new FlowError('Mchakato huu hauko kwenye uzalishaji.', 409);
            }
            const used = Array.isArray(usages) ? usages : [];
            const issuedMap = new Map(flow.materials.map(m => [m.materialId, m]));

            // Jumlisha matumizi ya material moja iliyoandikwa mara mbili
            const usedByMaterial = new Map();
            for (const u of used) {
                const q = num(u.quantityUsed);
                if (q < 0) throw new FlowError('Matumizi hayawezi kuwa hasi.');
                const mid = parseInt(u.materialId);
                const row = issuedMap.get(mid);
                if (!row) throw new FlowError('Material uliyotumia haikupewa mchakato huu.');
                usedByMaterial.set(mid, (usedByMaterial.get(mid) || 0) + q);
            }
            for (const [mid, q] of usedByMaterial) {
                const row = issuedMap.get(mid);
                const remaining = row.quantityIssued - row.quantityUsed;
                if (q > remaining + 1e-9) {
                    throw new FlowError(`${row.material.name}: umetumia ${q} lakini zilizobaki ni ${remaining} ${row.material.unit}.`);
                }
            }

            const batchNo = await genBatchNo(tx);
            const produced = good + damaged;
            const batch = await tx.productionBatch.create({
                data: {
                    batchNo, productId: flow.productId, flowId,
                    quantityProduced: produced, quantityGood: good, quantityDamaged: damaged,
                    wastePercent: produced > 0 ? (damaged / produced) * 100 : 0,
                    damagedReason: damagedReason || null, shift: shift || null,
                    workersCount: parseInt(workersCount) || 0, machineUsed: machineUsed || null,
                    status: 'completed', qcStatus: 'pending', reportedById: uidOf(req) || 1
                }
            });

            for (const [materialId, q] of usedByMaterial) {
                if (q <= 0) continue;
                await tx.productionUsage.create({ data: { batchId: batch.id, materialId, quantityUsed: q } });
                await tx.rawMaterial.update({ where: { id: materialId }, data: { currentStock: { decrement: q } } });
                await tx.productFlowMaterial.update({
                    where: { flowId_materialId: { flowId, materialId } },
                    data: { quantityUsed: { increment: q } }
                });
            }

            if (damaged > 0) {
                await tx.product.update({ where: { id: flow.productId }, data: { damagedStock: { increment: damaged } } });
            }

            await moveStage(tx, flowId, [STAGES.IN_PRODUCTION, STAGES.AT_PRODUCTION], STAGES.READY_FOR_PROCUREMENT, {
                quantityProduced: { increment: produced }, quantityGood: { increment: good },
                quantityDamaged: { increment: damaged }, productionNotes: notes || null
            }, req, `Imezalishwa: ${good} nzuri, ${damaged} zilizoharibika (${batchNo})`);
        }, { timeout: 30000, maxWait: 10000 });

        res.json({ message: 'Uzalishaji umekamilika. Procurement ametaarifiwa.', flow: await loadFlow(prisma, flowId) });
    } catch (err) { fail(res, err, 'complete'); }
}

// ================================================================
// 4a. PROCUREMENT: anapokea bidhaa na kurekodi
// PUT /api/product-flow/:id/receive   body: { quantityReceived, notes }
// ================================================================
async function receiveFromProduction(req, res) {
    try {
        const flowId = parseInt(req.params.id);
        const { quantityReceived, notes } = req.body;
        await prisma.$transaction(async (tx) => {
            const flow = await loadFlow(tx, flowId);
            if (flow.stage !== STAGES.READY_FOR_PROCUREMENT) {
                throw new FlowError('Bidhaa hii haijawa tayari kupokelewa au tayari imepokelewa. Refresh ukurasa.', 409);
            }
            if (!(flow.quantityGood > 0)) {
                throw new FlowError('Production hawakuzalisha bidhaa nzuri hata moja. Ghairi mchakato huu.');
            }
            const qty = quantityReceived === undefined || quantityReceived === '' ? flow.quantityGood : num(quantityReceived);
            if (!(qty > 0)) throw new FlowError('Kiasi kilichopokelewa lazima kiwe zaidi ya 0.');
            if (qty > flow.quantityGood + 1e-9) {
                throw new FlowError(`Huwezi kupokea zaidi ya kilichozalishwa vizuri (${flow.quantityGood}).`);
            }
            await closeMaterials(tx, flow);
            await moveStage(tx, flowId, STAGES.READY_FOR_PROCUREMENT, STAGES.RECEIVED,
                { quantityReceived: qty }, req, notes || `Imepokelewa: ${qty}`);
        }, { timeout: 30000, maxWait: 10000 });
        res.json({ message: 'Bidhaa imepokelewa na kurekodiwa.', flow: await loadFlow(prisma, flowId) });
    } catch (err) { fail(res, err, 'receive'); }
}

// ================================================================
// 4b. PROCUREMENT: ana-release kwa Sales
// PUT /api/product-flow/:id/release   body: { notes }
// ================================================================
async function releaseToSales(req, res) {
    try {
        const flowId = parseInt(req.params.id);
        const { notes } = req.body;
        await prisma.$transaction(async (tx) => {
            await loadFlow(tx, flowId);
            await moveStage(tx, flowId, [STAGES.RECEIVED, STAGES.RETURNED_TO_PROCUREMENT], STAGES.RELEASED_TO_SALES,
                { rejectReason: null }, req, notes || 'Imetolewa kwa Sales');
        });
        res.json({ message: 'Bidhaa imetolewa kwa Sales.', flow: await loadFlow(prisma, flowId) });
    } catch (err) { fail(res, err, 'release'); }
}

// ================================================================
// 5a. SALES: anakubali → bidhaa inaonekana kwenye index.html
// PUT /api/product-flow/:id/accept   body: { price?, notes }
// ================================================================
async function acceptFlow(req, res) {
    try {
        const flowId = parseInt(req.params.id);
        const { price, notes } = req.body;
        await prisma.$transaction(async (tx) => {
            const flow = await loadFlow(tx, flowId);
            if (price !== undefined && price !== '' && price !== null && !(num(price) > 0)) throw new FlowError('Bei si sahihi.');

            await moveStage(tx, flowId, STAGES.RELEASED_TO_SALES, STAGES.LISTED, {}, req, notes || 'Imekubaliwa na Sales — iko sokoni');

            const hasPrice = price !== undefined && price !== '' && price !== null;
            await tx.product.update({
                where: { id: flow.productId },
                data: {
                    isActive: true, availableForSale: true, flowStage: STAGES.LISTED,
                    stock: { increment: Math.floor(flow.quantityReceived) },
                    ...(hasPrice && { price: num(price) })
                }
            });
            await tx.productionBatch.updateMany({
                where: { flowId, releasedToSales: false },
                data: { releasedToSales: true, releasedAt: new Date(), releasedBy: uidOf(req) }
            });
        }, { timeout: 30000, maxWait: 10000 });
        res.json({ message: 'Bidhaa imekubaliwa na sasa inaonekana sokoni.', flow: await loadFlow(prisma, flowId) });
    } catch (err) { fail(res, err, 'accept'); }
}

// 5b. SALES: anarudisha kwa Procurement (kuna tatizo)
// PUT /api/product-flow/:id/return   body: { reason }
async function returnFlow(req, res) {
    try {
        const flowId = parseInt(req.params.id);
        const reason = String(req.body.reason || '').trim();
        if (!reason) throw new FlowError('Andika sababu ya kurudisha.');
        await prisma.$transaction(async (tx) => {
            await loadFlow(tx, flowId);
            await moveStage(tx, flowId, STAGES.RELEASED_TO_SALES, STAGES.RETURNED_TO_PROCUREMENT,
                { rejectReason: reason }, req, `Imerudishwa: ${reason}`);
        });
        res.json({ message: 'Bidhaa imerudishwa kwa Procurement.', flow: await loadFlow(prisma, flowId) });
    } catch (err) { fail(res, err, 'return'); }
}

// ================================================================
// Kughairi (Sales au Procurement)
// PUT /api/product-flow/:id/cancel   body: { reason }
//  • AWAITING_PROCUREMENT        → hakuna kilichotumika, inafungwa tu
//  • RETURNED_TO_PROCUREMENT     → bidhaa zilizopokelewa zinarekodiwa kama hasara
//  • READY_FOR_PROCUREMENT       → ikiwa Production hakuzalisha bidhaa nzuri (good = 0)
// ================================================================
async function cancelFlow(req, res) {
    try {
        const flowId = parseInt(req.params.id);
        const reason = String(req.body.reason || '').trim() || 'Imeghairiwa';
        await prisma.$transaction(async (tx) => {
            const flow = await loadFlow(tx, flowId);

            if (flow.stage === STAGES.READY_FOR_PROCUREMENT && flow.quantityGood > 0) {
                throw new FlowError('Bidhaa nzuri zipo. Zipokee badala ya kughairi.');
            }
            if (![STAGES.AWAITING_PROCUREMENT, STAGES.RETURNED_TO_PROCUREMENT, STAGES.READY_FOR_PROCUREMENT].includes(flow.stage)) {
                throw new FlowError('Mchakato huu hauwezi kughairiwa kwa hatua iliyopo.', 409);
            }

            if (flow.stage === STAGES.RETURNED_TO_PROCUREMENT && flow.quantityReceived > 0) {
                await tx.product.update({
                    where: { id: flow.productId },
                    data: { damagedStock: { increment: Math.floor(flow.quantityReceived) } }
                });
            }
            if (flow.stage === STAGES.READY_FOR_PROCUREMENT) {
                await closeMaterials(tx, flow);
            }

            await moveStage(tx, flowId, [STAGES.AWAITING_PROCUREMENT, STAGES.RETURNED_TO_PROCUREMENT, STAGES.READY_FOR_PROCUREMENT],
                STAGES.CANCELLED, { rejectReason: reason }, req, reason);
        }, { timeout: 30000, maxWait: 10000 });
        res.json({ message: 'Mchakato umeghairiwa.', flow: await loadFlow(prisma, flowId) });
    } catch (err) { fail(res, err, 'cancel'); }
}

module.exports = {
    STAGES, listFlows, summary, listMaterials, getFlow, createFlow, dispatchToProduction,
    startProduction, completeProduction, receiveFromProduction, releaseToSales,
    acceptFlow, returnFlow, cancelFlow
};