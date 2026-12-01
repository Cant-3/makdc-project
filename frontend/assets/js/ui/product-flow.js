/* ================================================================
   MAK DC INVESTMENT — PRODUCT FLOW (UI)
   Sales → Procurement (materials) → Production → Procurement (pokea)
        → Sales (kubali) → index.html

   Inajiweka yenyewe kwenye sidebar + tabs za dashboard ya Sales,
   Procurement na Engineer (inatambua ukurasa kwa jina la faili).
   Inahitaji: CONFIG, Auth (zipo tayari), MakUI (mak-ui.js).
   ================================================================ */
(function () {
    'use strict';

    const page = (location.pathname.split('/').pop() || '').toLowerCase();
    const ROLE = page.includes('sales') ? 'sales'
        : page.includes('procurement') ? 'procurement'
        : page.includes('engineer') ? 'engineer' : null;
    if (!ROLE || window.__productFlowLoaded) return;
    window.__productFlowLoaded = true;

    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
    const fdate = (d) => { try { return new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (_) { return ''; } };

    // ------------------------------------------------------------
    // API
    // ------------------------------------------------------------
    async function api(path, opts = {}) {
        const res = await fetch(`${CONFIG.API_URL}/product-flow${path}`, {
            method: opts.method || 'GET',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${Auth.getToken()}` },
            body: opts.body ? JSON.stringify(opts.body) : undefined
        });
        let data = null;
        try { data = await res.json(); } catch (_) { /* si JSON */ }
        if (!res.ok) throw new Error((data && data.error) || `Hitilafu (${res.status})`);
        return data;
    }

    // ------------------------------------------------------------
    // MAELEZO YA STAGES
    // ------------------------------------------------------------
    const S = {
        AWAITING_PROCUREMENT: 'AWAITING_PROCUREMENT', AT_PRODUCTION: 'AT_PRODUCTION', IN_PRODUCTION: 'IN_PRODUCTION',
        READY_FOR_PROCUREMENT: 'READY_FOR_PROCUREMENT', RECEIVED: 'RECEIVED', RELEASED_TO_SALES: 'RELEASED_TO_SALES',
        RETURNED_TO_PROCUREMENT: 'RETURNED_TO_PROCUREMENT', LISTED: 'LISTED', CANCELLED: 'CANCELLED'
    };
    const STAGE_META = {
        AWAITING_PROCUREMENT: { t: 'Inasubiri Procurement', c: 'gold' },
        AT_PRODUCTION: { t: 'Imefika Production', c: 'blue' },
        IN_PRODUCTION: { t: 'Inazalishwa', c: 'blue' },
        READY_FOR_PROCUREMENT: { t: 'Procurement apokee', c: 'gold' },
        RECEIVED: { t: 'Imepokelewa', c: 'blue' },
        RETURNED_TO_PROCUREMENT: { t: 'Imerudishwa na Sales', c: 'red' },
        RELEASED_TO_SALES: { t: 'Inasubiri Sales', c: 'gold' },
        LISTED: { t: 'Iko Sokoni', c: 'green' },
        CANCELLED: { t: 'Imeghairiwa', c: 'gray' }
    };
    const STEP_LABELS = ['Sales', 'Materials', 'Production', 'Pokea', 'Kubali', 'Sokoni'];
    const STEP_INDEX = {
        AWAITING_PROCUREMENT: 1, AT_PRODUCTION: 2, IN_PRODUCTION: 2, READY_FOR_PROCUREMENT: 3,
        RECEIVED: 3, RETURNED_TO_PROCUREMENT: 3, RELEASED_TO_SALES: 4, LISTED: 6, CANCELLED: 0
    };

    const CFG = {
        sales: {
            nav: 'Product Flow', title: 'Product Flow — Sales',
            blurb: 'Anzisha bidhaa mpya, ifuatilie kila hatua, kisha ikubali ikishatolewa na Procurement — ndipo itaonekana kwenye tovuti.',
            hero: { label: '➕ Bidhaa Mpya', act: 'new' },
            badge: [S.RELEASED_TO_SALES],
            tabs: [
                { id: 'inbox', label: '📥 Za Kukubali', stages: [S.RELEASED_TO_SALES], hot: true },
                { id: 'progress', label: '🔄 Zinaendelea', stages: [S.AWAITING_PROCUREMENT, S.AT_PRODUCTION, S.IN_PRODUCTION, S.READY_FOR_PROCUREMENT, S.RECEIVED, S.RETURNED_TO_PROCUREMENT] },
                { id: 'listed', label: '🛒 Ziko Sokoni', stages: [S.LISTED] }
            ]
        },
        procurement: {
            nav: 'Product Flow', title: 'Product Flow — Procurement',
            blurb: 'Weka materials na uzipeleke Production, fuatilia matumizi, pokea bidhaa iliyokamilika, kisha uitoe kwa Sales.',
            badge: [S.AWAITING_PROCUREMENT, S.READY_FOR_PROCUREMENT, S.RECEIVED, S.RETURNED_TO_PROCUREMENT],
            tabs: [
                { id: 'todo', label: '🧱 Za Kuandaa Materials', stages: [S.AWAITING_PROCUREMENT], hot: true },
                { id: 'prod', label: '🏭 Ziko Production', stages: [S.AT_PRODUCTION, S.IN_PRODUCTION] },
                { id: 'receive', label: '📦 Za Kupokea', stages: [S.READY_FOR_PROCUREMENT], hot: true },
                { id: 'release', label: '🚀 Za Ku-release', stages: [S.RECEIVED, S.RETURNED_TO_PROCUREMENT], hot: true },
                { id: 'done', label: '✅ Zilizotolewa', stages: [S.RELEASED_TO_SALES, S.LISTED] }
            ]
        },
        engineer: {
            nav: 'Product Flow', title: 'Product Flow — Production',
            blurb: 'Pokea materials kutoka Procurement, zalisha, kisha ripoti matokeo — Procurement atapokea na kuendelea na mtiririko.',
            badge: [S.AT_PRODUCTION],
            tabs: [
                { id: 'new', label: '📥 Zilizopokelewa', stages: [S.AT_PRODUCTION], hot: true },
                { id: 'running', label: '⚙️ Zinazalishwa', stages: [S.IN_PRODUCTION] },
                { id: 'done', label: '✅ Zilizokamilika', stages: [S.READY_FOR_PROCUREMENT, S.RECEIVED, S.RELEASED_TO_SALES, S.RETURNED_TO_PROCUREMENT, S.LISTED] }
            ]
        }
    }[ROLE];

    // Vitendo vinavyoruhusiwa kwa kila role + stage
    function actionsFor(f) {
        const a = [];
        if (ROLE === 'sales') {
            if (f.stage === S.RELEASED_TO_SALES) { a.push({ act: 'accept', label: '✅ Kubali & Weka Sokoni', cls: 'gold' }); a.push({ act: 'return', label: '↩ Rudisha', cls: 'ghost' }); }
            if (f.stage === S.AWAITING_PROCUREMENT || f.stage === S.RETURNED_TO_PROCUREMENT) a.push({ act: 'cancel', label: '✖ Ghairi', cls: 'ghost' });
        } else if (ROLE === 'procurement') {
            if (f.stage === S.AWAITING_PROCUREMENT) { a.push({ act: 'dispatch', label: '🧱 Weka Materials & Peleka', cls: '' }); a.push({ act: 'cancel', label: '✖ Ghairi', cls: 'ghost' }); }
            if (f.stage === S.READY_FOR_PROCUREMENT) a.push({ act: 'receive', label: '📦 Pokea & Rekodi', cls: 'gold' });
            if (f.stage === S.RECEIVED || f.stage === S.RETURNED_TO_PROCUREMENT) a.push({ act: 'release', label: '🚀 Release kwa Sales', cls: '' });
        } else if (ROLE === 'engineer') {
            if (f.stage === S.AT_PRODUCTION) a.push({ act: 'start', label: '▶ Anza Uzalishaji', cls: '' });
            if (f.stage === S.AT_PRODUCTION || f.stage === S.IN_PRODUCTION) a.push({ act: 'complete', label: '🏁 Kamilisha Uzalishaji', cls: 'gold' });
        }
        a.push({ act: 'view', label: '👁 Maelezo', cls: 'ghost' });
        return a;
    }

    // ------------------------------------------------------------
    // STATE
    // ------------------------------------------------------------
    const state = { tab: CFG.tabs[0].id, flows: new Map(), summary: {}, loading: false, lastAttention: null };
    let panel = null;

    const tabCount = (t) => t.stages.reduce((s, st) => s + (state.summary[st] || 0), 0);
    const attention = () => CFG.badge.reduce((s, st) => s + (state.summary[st] || 0), 0);

    // ------------------------------------------------------------
    // RENDER
    // ------------------------------------------------------------
    function skeleton() { return '<div class="pf-skel"></div>'.repeat(3); }

    function stepsHTML(f) {
        const cur = STEP_INDEX[f.stage] ?? 0;
        const listed = f.stage === S.LISTED;
        return `<div class="pf-steps">${STEP_LABELS.map((l, i) => {
            let cls = '';
            if (listed || i < cur) cls = 'done'; else if (i === cur) cls = 'now';
            return `<div class="pf-step ${cls}"><div class="pf-dot">${cls === 'done' ? '✓' : ''}</div><span>${l}</span></div>`;
        }).join('')}</div>`;
    }

    function materialsHTML(f) {
        if (!f.materials || !f.materials.length) return '';
        return `<div class="pf-mats">${f.materials.map(m => {
            const iss = m.quantityIssued || 0;
            const usedPct = iss ? Math.min(100, (m.quantityUsed / iss) * 100) : 0;
            const retPct = iss ? Math.min(100 - usedPct, (m.quantityReturned / iss) * 100) : 0;
            const left = Math.max(0, iss - m.quantityUsed - m.quantityReturned);
            return `<div class="pf-mat-row">
                <div class="top"><span>${esc(m.material.name)}</span><span>${fmt(m.quantityUsed)} / ${fmt(iss)} ${esc(m.material.unit)}</span></div>
                <div class="pf-bar"><i style="width:${usedPct}%"></i><i class="ret" style="width:${retPct}%"></i></div>
                <small style="color:#64748b">Zimebaki: ${fmt(left)}${m.quantityReturned ? ` · Zilizorudishwa: ${fmt(m.quantityReturned)}` : ''}</small>
            </div>`;
        }).join('')}</div>`;
    }

    function cardHTML(f) {
        const p = f.product || {};
        const meta = STAGE_META[f.stage] || { t: f.stage, c: 'gray' };
        const notes = [
            f.salesNotes && `Sales: ${f.salesNotes}`, f.procurementNotes && `Procurement: ${f.procurementNotes}`, f.productionNotes && `Production: ${f.productionNotes}`
        ].filter(Boolean);
        return `<div class="pf-card" data-flow="${f.id}">
            <div class="pf-card-head">
                <div class="pf-thumb">${p.image ? `<img src="${esc(p.image)}" alt="">` : '📦'}</div>
                <div><div class="pf-title">${esc(p.name)}</div><div class="pf-sub">${esc(f.flowNo)}</div></div>
                <span class="pf-badge ${meta.c}">${esc(meta.t)}</span>
            </div>
            ${stepsHTML(f)}
            <div class="pf-meta">
                <div><small>Lengo</small><b>${fmt(f.targetQty)} ${esc(p.unit || '')}</b></div>
                <div><small>Bei</small><b>TSh ${fmt(p.price)}</b></div>
                ${f.quantityProduced > 0 ? `<div><small>Nzuri</small><b>${fmt(f.quantityGood)}</b></div><div><small>Zilizoharibika</small><b>${fmt(f.quantityDamaged)}</b></div>` : ''}
                ${f.quantityReceived > 0 ? `<div><small>Zilizopokelewa</small><b>${fmt(f.quantityReceived)}</b></div>` : ''}
            </div>
            ${materialsHTML(f)}
            ${f.rejectReason && f.stage === S.RETURNED_TO_PROCUREMENT ? `<div class="pf-note red"><b>Sababu ya kurudishwa:</b> ${esc(f.rejectReason)}</div>` : ''}
            ${notes.length ? `<div class="pf-note">${notes.map(esc).join('<br>')}</div>` : ''}
            <div class="pf-actions">${actionsFor(f).map(x => `<button type="button" class="mk-btn sm ${x.cls}" data-act="${x.act}" data-id="${f.id}">${x.label}</button>`).join('')}</div>
        </div>`;
    }

    function renderTabs() {
        const el = panel.querySelector('[data-tabs]');
        el.innerHTML = CFG.tabs.map(t => {
            const n = tabCount(t);
            return `<button type="button" class="pf-tab ${t.id === state.tab ? 'active' : ''}" data-tab="${t.id}">${t.label}<span class="pf-count ${t.hot && n ? 'hot' : ''}">${n}</span></button>`;
        }).join('');
    }

    function renderBadge() {
        const n = attention();
        document.querySelectorAll('.pf-nav-badge').forEach(b => { b.textContent = n; b.classList.toggle('show', n > 0); });
    }

    function renderList(flows) {
        const list = panel.querySelector('[data-list]');
        if (!flows.length) {
            list.innerHTML = '<div class="pf-empty"><span class="e">📭</span><b>Hakuna kitu hapa kwa sasa</b><div style="margin-top:6px;font-size:13px">Vitu vipya vitaonekana hapa vikifika kwenye hatua yako.</div></div>';
            return;
        }
        list.innerHTML = flows.map(cardHTML).join('');
    }

    // ------------------------------------------------------------
    // KUPAKIA DATA
    // ------------------------------------------------------------
    async function refreshSummary(silent) {
        try {
            state.summary = await api('/summary');
            renderTabs(); renderBadge();
            const a = attention();
            if (silent && state.lastAttention !== null && a > state.lastAttention && typeof window.showToast === 'function') {
                window.showToast('🔔 Una kazi mpya kwenye Product Flow', 'info');
            }
            state.lastAttention = a;
        } catch (_) { /* kimya — polling */ }
    }

    async function loadTab() {
        const tab = CFG.tabs.find(t => t.id === state.tab) || CFG.tabs[0];
        const list = panel.querySelector('[data-list]');
        list.innerHTML = skeleton();
        try {
            const flows = await api('?stage=' + tab.stages.join(','));
            state.flows = new Map(flows.map(f => [f.id, f]));
            renderList(flows);
        } catch (err) {
            list.innerHTML = `<div class="pf-empty"><span class="e">⚠️</span><b>Imeshindwa kupakia</b><div style="margin-top:6px;font-size:13px">${esc(err.message)}</div><button type="button" class="mk-btn sm" style="margin-top:14px" data-act="reload">Jaribu tena</button></div>`;
        }
    }

    async function refresh() { await Promise.all([loadTab(), refreshSummary()]); }

    // ------------------------------------------------------------
    // MODALS
    // ------------------------------------------------------------
    const field = (label, inner) => `<div class="mk-field"><label>${label}</label>${inner}</div>`;
    const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
    const val = (root, sel) => (root.querySelector(sel) || {}).value || '';

    async function afterSuccess(title, message, detail) {
        MakUI.success({ title, message, detail });
        try { await refresh(); } catch (_) { /* ignore */ }
    }

    // ---- SALES: bidhaa mpya ----
    function openNewProduct() {
        let image = '';
        const m = MakUI.modal({
            title: 'Bidhaa Mpya', subtitle: 'Itatumwa kwa Procurement kuandaliwa', wide: true, submitText: '📤 Tuma kwa Procurement',
            html: `
                <div class="mk-grid">
                    ${field('Jina la bidhaa *', '<input data-f="name" placeholder="mf. Matofali ya Kuchoma">')}
                    ${field('Aina (Category)', '<input data-f="category" placeholder="mf. Matofali">')}
                </div>
                <div class="mk-grid three">
                    ${field('Bei (TSh) *', '<input data-f="price" type="number" min="0" step="any">')}
                    ${field('Kipimo (Unit)', '<input data-f="unit" list="pfUnits" value="per piece"><datalist id="pfUnits"><option>per piece</option><option>per kg</option><option>per bag</option><option>per ton</option><option>per m³</option></datalist>')}
                    ${field('Kiasi cha kuzalisha *', '<input data-f="targetQty" type="number" min="0" step="any">')}
                </div>
                ${field('Maelezo', '<textarea data-f="description" placeholder="Maelezo mafupi ya bidhaa"></textarea>')}
                <div class="mk-grid">
                    ${field('Tag (hiari)', '<input data-f="tag" placeholder="mf. Mpya, Bora">')}
                    ${field('Picha (hiari, max 1.5MB)', '<input data-f="image" type="file" accept="image/*">')}
                </div>
                ${field('Maelekezo kwa Procurement', '<textarea data-f="notes" placeholder="mf. Tunahitaji ndani ya wiki 2"></textarea>')}`,
            onSubmit: async (ui) => {
                const r = ui.body;
                const name = val(r, '[data-f=name]').trim();
                const price = num(val(r, '[data-f=price]')), qty = num(val(r, '[data-f=targetQty]'));
                if (!name) throw new Error('Jina la bidhaa ni lazima.');
                if (price <= 0) throw new Error('Weka bei sahihi.');
                if (qty <= 0) throw new Error('Weka kiasi cha kuzalisha.');
                await api('', {
                    method: 'POST', body: {
                        name, price, targetQty: qty, image: image || null,
                        unit: val(r, '[data-f=unit]') || 'per piece', category: val(r, '[data-f=category]').trim(),
                        tag: val(r, '[data-f=tag]').trim(), description: val(r, '[data-f=description]').trim(), notes: val(r, '[data-f=notes]').trim()
                    }
                });
                afterSuccess('Imetumwa kwa Procurement!', `"${name}" sasa iko kwa Procurement kuandaliwa materials.`);
            }
        });
        m.body.querySelector('[data-f=image]').addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) { image = ''; return; }
            if (file.size > 1.5 * 1024 * 1024) { m.error('Picha ni kubwa kupita 1.5MB.'); e.target.value = ''; image = ''; return; }
            m.error('');
            const fr = new FileReader(); fr.onload = (ev) => { image = ev.target.result; }; fr.readAsDataURL(file);
        });
    }

    // ---- PROCUREMENT: materials ----
    function matLine(mats) {
        const opts = mats.map(x => `<option value="${x.id}">${esc(x.name)} — inapatikana ${fmt(x.available)} ${esc(x.unit)}</option>`).join('');
        return `<div class="pf-mat-line">
            <div class="mk-field"><label>Material</label><select data-f="materialId"><option value="">— Chagua —</option>${opts}<option value="__new">➕ Material mpya…</option></select></div>
            <div class="mk-field"><label>Kiasi cha kupeleka</label><input data-f="quantity" type="number" min="0" step="any"></div>
            <button type="button" class="pf-trash" data-rm title="Ondoa">🗑</button>
            <div class="mk-grid" data-newmat style="grid-column:1/-1;display:none">
                ${field('Jina la material mpya', '<input data-f="newName">')}${field('Unit', '<input data-f="unit" placeholder="bags, tons, m³, liters">')}
            </div>
            <div style="grid-column:1/-1"><button type="button" class="pf-link" data-extra>＋ Nimenunua stock mpya ya hii</button></div>
            <div class="extra">
                ${field('Kiasi kilichonunuliwa', '<input data-f="purchasedQty" type="number" min="0" step="any">')}
                ${field('Bei kwa unit (TSh)', '<input data-f="unitCost" type="number" min="0" step="any">')}
                ${field('Supplier', '<input data-f="supplier">')}
            </div>
        </div>`;
    }

    async function openDispatch(f, btn) {
        let mats;
        mats = await api('/materials');   // ikishindwa, handleAct inaonyesha hitilafu
        const m = MakUI.modal({
            title: 'Weka Materials & Peleka Production', subtitle: `${f.product.name} · lengo ${fmt(f.targetQty)} ${f.product.unit || ''}`, wide: true,
            submitText: '🚀 Peleka Production',
            html: `${f.salesNotes ? `<div class="pf-note" style="margin-bottom:14px">Sales: ${esc(f.salesNotes)}</div>` : ''}
                <div data-lines></div>
                <button type="button" class="mk-btn ghost sm" data-add>➕ Ongeza material</button>
                <div style="margin-top:18px">${field('Maelekezo kwa Production (hiari)', '<textarea data-f="notes"></textarea>')}</div>`,
            onSubmit: async (ui) => {
                const rows = [...ui.body.querySelectorAll('.pf-mat-line')];
                const materials = [];
                for (const r of rows) {
                    const id = val(r, '[data-f=materialId]'); const qty = num(val(r, '[data-f=quantity]'));
                    if (!id && !qty) continue;
                    if (!id) throw new Error('Chagua material kwa kila mstari.');
                    if (qty <= 0) throw new Error('Weka kiasi cha kupeleka kwa kila material.');
                    const line = { quantity: qty, purchasedQty: num(val(r, '[data-f=purchasedQty]')), unitCost: val(r, '[data-f=unitCost]'), supplier: val(r, '[data-f=supplier]').trim() };
                    if (id === '__new') {
                        line.newName = val(r, '[data-f=newName]').trim(); line.unit = val(r, '[data-f=unit]').trim();
                        if (!line.newName || !line.unit) throw new Error('Andika jina na unit ya material mpya.');
                    } else line.materialId = parseInt(id);
                    materials.push(line);
                }
                if (!materials.length) throw new Error('Weka angalau material moja.');
                await api(`/${f.id}/dispatch`, { method: 'PUT', body: { materials, notes: val(ui.body, '[data-f=notes]').trim() } });
                afterSuccess('Materials zimepelekwa!', `Production wameletewa materials za "${f.product.name}".`, `${materials.length} material zimewekwa na zinafuatiliwa.`);
            }
        });
        const lines = m.body.querySelector('[data-lines]');
        const addLine = () => lines.insertAdjacentHTML('beforeend', matLine(mats));
        addLine();
        m.body.querySelector('[data-add]').addEventListener('click', addLine);
        m.body.addEventListener('click', (e) => {
            const line = e.target.closest('.pf-mat-line'); if (!line) return;
            if (e.target.closest('[data-rm]')) { if (lines.children.length > 1) line.remove(); }
            if (e.target.closest('[data-extra]')) line.classList.toggle('open');
        });
        m.body.addEventListener('change', (e) => {
            if (e.target.matches('[data-f=materialId]')) {
                e.target.closest('.pf-mat-line').querySelector('[data-newmat]').style.display = e.target.value === '__new' ? 'grid' : 'none';
            }
        });
    }

    // ---- ENGINEER: kamilisha ----
    function openComplete(f) {
        const rows = (f.materials || []).map(mt => {
            const rem = Math.max(0, mt.quantityIssued - mt.quantityUsed);
            return `<tr data-mid="${mt.materialId}" data-rem="${rem}">
                <td><b>${esc(mt.material.name)}</b></td><td>${fmt(mt.quantityIssued)} ${esc(mt.material.unit)}</td><td>${fmt(rem)}</td>
                <td><input type="number" min="0" max="${rem}" step="any" data-used placeholder="0"> <button type="button" class="pf-link" data-all>Zote</button></td></tr>`;
        }).join('');
        MakUI.modal({
            title: 'Kamilisha Uzalishaji', subtitle: `${f.product.name} · lengo ${fmt(f.targetQty)} ${f.product.unit || ''}`, wide: true, submitText: '🏁 Wasilisha kwa Procurement',
            html: `
                <div class="mk-grid">
                    ${field('Zilizozalishwa vizuri *', '<input data-f="good" type="number" min="0" step="any">')}
                    ${field('Zilizoharibika', '<input data-f="damaged" type="number" min="0" step="any" value="0">')}
                </div>
                ${field('Sababu ya zilizoharibika (ni lazima ikiwa kuna zilizoharibika)', '<input data-f="reason">')}
                <div class="mk-grid three">
                    ${field('Shift', '<select data-f="shift"><option value="">—</option><option>Morning</option><option>Afternoon</option><option>Night</option></select>')}
                    ${field('Idadi ya wafanyakazi', '<input data-f="workers" type="number" min="0">')}
                    ${field('Mashine', '<input data-f="machine">')}
                </div>
                <div class="mk-field"><label>Matumizi ya materials</label>
                    ${rows ? `<table class="pf-sum"><thead><tr><th>Material</th><th>Ulipewa</th><th>Imebaki</th><th>Ulitumia</th></tr></thead><tbody data-usage>${rows}</tbody></table>` : '<div class="pf-note">Hakuna materials zilizopelekwa.</div>'}
                </div>
                ${field('Maelezo (hiari)', '<textarea data-f="notes"></textarea>')}`,
            onSubmit: async (ui) => {
                const r = ui.body;
                const good = num(val(r, '[data-f=good]')), damaged = num(val(r, '[data-f=damaged]'));
                if (good + damaged <= 0) throw new Error('Weka kiasi kilichozalishwa.');
                if (damaged > 0 && !val(r, '[data-f=reason]').trim()) throw new Error('Andika sababu ya zilizoharibika.');
                const usages = [];
                for (const tr of r.querySelectorAll('[data-usage] tr')) {
                    const q = num(tr.querySelector('[data-used]').value);
                    if (q > parseFloat(tr.dataset.rem) + 1e-9) throw new Error('Umeweka matumizi makubwa kuliko yaliyobaki.');
                    if (q > 0) usages.push({ materialId: parseInt(tr.dataset.mid), quantityUsed: q });
                }
                await api(`/${f.id}/complete`, {
                    method: 'PUT', body: {
                        quantityGood: good, quantityDamaged: damaged, damagedReason: val(r, '[data-f=reason]').trim(),
                        shift: val(r, '[data-f=shift]'), workersCount: val(r, '[data-f=workers]'), machineUsed: val(r, '[data-f=machine]').trim(),
                        usages, notes: val(r, '[data-f=notes]').trim()
                    }
                });
                afterSuccess('Uzalishaji Umekamilika!', 'Procurement ametaarifiwa kupokea bidhaa.', `${fmt(good)} nzuri · ${fmt(damaged)} zilizoharibika`);
            }
        }).body.addEventListener('click', (e) => {
            const b = e.target.closest('[data-all]'); if (!b) return;
            const tr = b.closest('tr'); tr.querySelector('[data-used]').value = tr.dataset.rem;
        });
    }

    // ---- PROCUREMENT: pokea ----
    function usageSummary(f) {
        if (!f.materials || !f.materials.length) return '';
        return `<table class="pf-sum"><thead><tr><th>Material</th><th>Ulitolewa</th><th>Imetumika</th><th>Imebaki</th></tr></thead><tbody>${f.materials.map(m =>
            `<tr><td>${esc(m.material.name)}</td><td>${fmt(m.quantityIssued)}</td><td>${fmt(m.quantityUsed)}</td><td>${fmt(Math.max(0, m.quantityIssued - m.quantityUsed - m.quantityReturned))}</td></tr>`).join('')}</tbody></table>`;
    }

    function openReceive(f) {
        MakUI.modal({
            title: 'Pokea Bidhaa kutoka Production', subtitle: `${f.product.name} · ${f.flowNo}`, submitText: '📦 Pokea & Rekodi',
            html: `
                <div class="pf-meta" style="margin-bottom:16px">
                    <div><small>Zilizozalishwa vizuri</small><b>${fmt(f.quantityGood)}</b></div>
                    <div><small>Zilizoharibika</small><b>${fmt(f.quantityDamaged)}</b></div>
                </div>
                ${usageSummary(f)}
                <div style="margin-top:16px">${field('Kiasi unachopokea *', `<input data-f="qty" type="number" min="0" max="${f.quantityGood}" step="any" value="${f.quantityGood}">`)}
                ${field('Maelezo (hiari)', '<textarea data-f="notes" placeholder="mf. Nimehesabu, zote ziko sawa"></textarea>')}</div>`,
            onSubmit: async (ui) => {
                const q = num(val(ui.body, '[data-f=qty]'));
                if (q <= 0) throw new Error('Weka kiasi kilichopokelewa.');
                if (q > f.quantityGood + 1e-9) throw new Error(`Huwezi kupokea zaidi ya ${fmt(f.quantityGood)}.`);
                await api(`/${f.id}/receive`, { method: 'PUT', body: { quantityReceived: q, notes: val(ui.body, '[data-f=notes]').trim() } });
                afterSuccess('Bidhaa Imepokelewa!', 'Sasa unaweza kuitoa (release) kwa Sales.', `${fmt(q)} ${f.product.unit || ''} zimerekodiwa.`);
            }
        });
    }

    function openRelease(f) {
        MakUI.modal({
            title: 'Release kwa Sales', subtitle: `${f.product.name} · ${f.flowNo}`, submitText: '🚀 Release kwa Sales',
            html: `<div class="pf-meta" style="margin-bottom:16px"><div><small>Kiasi</small><b>${fmt(f.quantityReceived)} ${esc(f.product.unit || '')}</b></div><div><small>Bei</small><b>TSh ${fmt(f.product.price)}</b></div></div>
                ${f.rejectReason ? `<div class="pf-note red" style="margin-bottom:14px"><b>Sales walirudisha:</b> ${esc(f.rejectReason)}</div>` : ''}
                ${field('Maelezo kwa Sales (hiari)', '<textarea data-f="notes"></textarea>')}`,
            onSubmit: async (ui) => {
                await api(`/${f.id}/release`, { method: 'PUT', body: { notes: val(ui.body, '[data-f=notes]').trim() } });
                afterSuccess('Imetolewa kwa Sales!', `"${f.product.name}" sasa inasubiri Sales ikubali.`);
            }
        });
    }

    // ---- SALES: kubali / rudisha ----
    function openAccept(f) {
        MakUI.modal({
            title: 'Kubali & Weka Sokoni', subtitle: `${f.product.name} · ${f.flowNo}`, submitText: '✅ Kubali — Weka Sokoni',
            html: `<div class="pf-meta" style="margin-bottom:16px">
                    <div><small>Kiasi kinachoingia stock</small><b>${fmt(f.quantityReceived)} ${esc(f.product.unit || '')}</b></div>
                    <div><small>Zilizoharibika</small><b>${fmt(f.quantityDamaged)}</b></div></div>
                ${field('Bei ya mwisho (TSh)', `<input data-f="price" type="number" min="0" step="any" value="${f.product.price}">`)}
                ${field('Maelezo (hiari)', '<textarea data-f="notes"></textarea>')}
                <div class="pf-note">Ukikubali, bidhaa itaonekana mara moja kwenye tovuti kuu (index.html).</div>`,
            onSubmit: async (ui) => {
                const price = num(val(ui.body, '[data-f=price]'));
                if (price <= 0) throw new Error('Weka bei sahihi.');
                await api(`/${f.id}/accept`, { method: 'PUT', body: { price, notes: val(ui.body, '[data-f=notes]').trim() } });
                afterSuccess('Bidhaa Iko Sokoni! 🎉', `"${f.product.name}" sasa inaonekana kwenye tovuti kuu.`, `Bei: TSh ${fmt(price)} · Stock: ${fmt(f.quantityReceived)}`);
            }
        });
    }

    function openReturn(f) {
        MakUI.modal({
            title: 'Rudisha kwa Procurement', subtitle: `${f.product.name} · ${f.flowNo}`, submitText: '↩ Rudisha', danger: true,
            html: field('Sababu *', '<textarea data-f="reason" placeholder="Eleza tatizo ili Procurement alirekebishe"></textarea>'),
            onSubmit: async (ui) => {
                const reason = val(ui.body, '[data-f=reason]').trim();
                if (!reason) throw new Error('Andika sababu ya kurudisha.');
                await api(`/${f.id}/return`, { method: 'PUT', body: { reason } });
                afterSuccess('Imerudishwa', 'Procurement ametaarifiwa kuhusu tatizo.');
            }
        });
    }

    function openView(f) {
        const p = f.product || {};
        MakUI.modal({
            title: p.name || 'Maelezo', subtitle: `${f.flowNo} · ${(STAGE_META[f.stage] || {}).t || f.stage}`, hideSubmit: true, wide: true,
            html: `${stepsHTML(f)}
                <div class="pf-meta" style="margin:16px 0"><div><small>Lengo</small><b>${fmt(f.targetQty)} ${esc(p.unit || '')}</b></div><div><small>Bei</small><b>TSh ${fmt(p.price)}</b></div>
                <div><small>Zilizozalishwa</small><b>${fmt(f.quantityGood)} nzuri / ${fmt(f.quantityDamaged)} mbovu</b></div><div><small>Zilizopokelewa</small><b>${fmt(f.quantityReceived)}</b></div></div>
                ${p.description ? `<p style="font-size:13px;color:#475569">${esc(p.description)}</p>` : ''}
                ${f.materials && f.materials.length ? `<h4 style="margin:14px 0 8px">Materials</h4>${usageSummary(f)}` : ''}
                <h4 style="margin:16px 0 8px">Historia</h4>
                <div class="pf-timeline">${(f.history || []).map(h => `<div><b>${esc((STAGE_META[h.toStage] || {}).t || h.toStage)}</b> — ${esc(h.actorName)} <span style="color:#94a3b8">· ${fdate(h.createdAt)}</span>${h.note ? `<br>${esc(h.note)}` : ''}</div>`).join('') || 'Hakuna historia.'}</div>`
        });
    }

    async function doCancel(f) {
        const ok = await MakUI.confirm({ title: 'Ghairi mchakato huu?', message: `"${f.product.name}" haitaendelea tena kwenye mtiririko.`, confirmText: 'Ndiyo, ghairi', cancelText: 'Hapana', danger: true, icon: '✖' });
        if (!ok) return;
        await api(`/${f.id}/cancel`, { method: 'PUT', body: { reason: 'Imeghairiwa na ' + ROLE } });
        afterSuccess('Imeghairiwa', 'Mchakato umeondolewa kwenye mtiririko.');
    }

    async function doStart(f) {
        const ok = await MakUI.confirm({ title: 'Anza uzalishaji?', message: `Unathibitisha umepokea materials za "${f.product.name}".`, confirmText: '▶ Anza', icon: '🏭' });
        if (!ok) return;
        await api(`/${f.id}/start`, { method: 'PUT', body: {} });
        afterSuccess('Uzalishaji Umeanza', `"${f.product.name}" sasa iko kwenye uzalishaji.`);
    }

    // ------------------------------------------------------------
    // KUSHUGHULIKIA CLICKS (event delegation + guard)
    // ------------------------------------------------------------
    async function handleAct(act, id, btn) {
        if (act === 'new') return openNewProduct();
        if (act === 'reload') return refresh();
        const f = state.flows.get(id);
        if (!f) return;
        await MakUI.run(btn, async () => {
            try {
                switch (act) {
                    case 'view': return openView(f);
                    case 'accept': return openAccept(f);
                    case 'return': return openReturn(f);
                    case 'dispatch': return await openDispatch(f, btn);
                    case 'receive': return openReceive(f);
                    case 'release': return openRelease(f);
                    case 'complete': return openComplete(f);
                    case 'cancel': return await doCancel(f);
                    case 'start': return await doStart(f);
                }
            } catch (err) {
                MakUI.modal({ title: 'Hitilafu', html: `<p style="color:#b91c1c;font-weight:600">${esc(err.message)}</p>`, hideSubmit: true, cancelText: 'Sawa' });
                refresh();
            }
        }, `act:${act}:${id}`);
    }

    // ------------------------------------------------------------
    // KUJIWEKA KWENYE PAGE
    // ------------------------------------------------------------
    function buildPanel() {
        const anyTab = document.querySelector('.tab-content');
        if (!anyTab) return false;
        panel = document.createElement('div');
        panel.className = 'tab-content';
        panel.id = 'tab-product-flow';
        panel.innerHTML = `<div class="pf-wrap">
            <div class="pf-hero"><div><h2>🏭 ${esc(CFG.title)}</h2><p>${esc(CFG.blurb)}</p></div>
                ${CFG.hero ? `<button type="button" class="mk-btn gold" data-act="${CFG.hero.act}" data-allow-multi>${CFG.hero.label}</button>` : ''}
            </div>
            <div class="pf-tabs" data-tabs></div>
            <div class="pf-list" data-list></div>
        </div>`;
        anyTab.parentElement.appendChild(panel);

        panel.addEventListener('click', (e) => {
            const tb = e.target.closest('[data-tab]');
            if (tb) { state.tab = tb.dataset.tab; renderTabs(); loadTab(); return; }
            const b = e.target.closest('[data-act]');
            if (b) handleAct(b.dataset.act, parseInt(b.dataset.id), b);
        });
        return true;
    }

    function buildNav() {
        const nav = document.querySelector('.sidebar-nav');
        if (!nav) return;
        const first = nav.firstElementChild;
        let el;
        if (ROLE === 'sales') {
            el = document.createElement('div'); el.className = 'sidebar-nav-group';
            el.innerHTML = `<a class="sidebar-nav-parent" data-pf-nav data-tooltip="${CFG.nav}"><span>🏭</span><span class="nav-text">${CFG.nav}</span><span class="pf-nav-badge"></span></a>`;
        } else if (ROLE === 'procurement') {
            el = document.createElement('a'); el.href = '#'; el.setAttribute('data-pf-nav', '');
            el.innerHTML = `<span>🏭</span> ${CFG.nav} <span class="pf-nav-badge"></span>`;
            el.style.display = 'flex'; el.style.alignItems = 'center'; el.style.gap = '10px';
        } else {
            el = document.createElement('a'); el.href = '#'; el.setAttribute('data-pf-nav', ''); el.setAttribute('data-tooltip', CFG.nav);
            el.innerHTML = `<span style="font-size:18px;">🏭</span><span class="nav-text">${CFG.nav}</span><span class="pf-nav-badge"></span>`;
        }
        if (first && first.nextSibling) nav.insertBefore(el, first.nextSibling); else nav.appendChild(el);

        el.addEventListener('click', (e) => {
            e.preventDefault();
            document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.sidebar-nav a, .sidebar-submenu a').forEach(a => a.classList.remove('active'));
            panel.classList.add('active');
            (el.tagName === 'A' ? el : el.querySelector('a')).classList.add('active');
            refresh();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            if (window.innerWidth <= 768 && typeof window.closeSidebar === 'function') window.closeSidebar();
        });
    }

    function boot() {
        if (!buildPanel()) return;
        buildNav();
        renderTabs();
        refreshSummary();
        setInterval(() => { if (!document.hidden) refreshSummary(true); }, 45000);
    }

    window.ProductFlow = { openNew: openNewProduct, refresh };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();