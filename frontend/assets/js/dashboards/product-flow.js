// ================================================================
// MAK DC INVESTMENT — PRODUCT FLOW (FRONTEND)
// Faili hili linatumika na dashboards TATU: Sales, Procurement, Engineer.
// Weka kwenye:  assets/js/dashboards/product-flow.js
//
// Mtiririko:
//  Sales (bidhaa mpya) → Procurement (materials) → Engineer (uzalishaji)
//  → Procurement (pokea) → Sales (kubali / rudisha) → Sokoni (index.html)
//
// Kinahitaji: API (api.js), Auth (auth.js). Haihitaji mabadiliko ya api.js.
// UI yote (CSS + modals) inajitengeneza yenyewe.
// ================================================================
(function () {
    'use strict';

    // ------------------------------------------------------------
    // CONFIG
    // ------------------------------------------------------------
    const S = {
        AWAITING: 'AWAITING_PROCUREMENT',
        AT_PROD: 'AT_PRODUCTION',
        IN_PROD: 'IN_PRODUCTION',
        READY: 'READY_FOR_PROCUREMENT',
        RECEIVED: 'RECEIVED',
        RELEASED: 'RELEASED_TO_SALES',
        RETURNED: 'RETURNED_TO_PROCUREMENT',
        LISTED: 'LISTED',
        CANCELLED: 'CANCELLED'
    };

    const META = {
        [S.AWAITING]: { label: 'Inasubiri Procurement', icon: '🛒', color: '#b45309', bg: '#fef3c7', owner: 'Procurement' },
        [S.AT_PROD]:  { label: 'Iko Production (haijaanza)', icon: '🏭', color: '#1d4ed8', bg: '#dbeafe', owner: 'Engineer' },
        [S.IN_PROD]:  { label: 'Inazalishwa', icon: '⚙️', color: '#6d28d9', bg: '#ede9fe', owner: 'Engineer' },
        [S.READY]:    { label: 'Tayari — Procurement apokee', icon: '📥', color: '#0f766e', bg: '#ccfbf1', owner: 'Procurement' },
        [S.RECEIVED]: { label: 'Imepokelewa — itolewe kwa Sales', icon: '📦', color: '#0369a1', bg: '#e0f2fe', owner: 'Procurement' },
        [S.RELEASED]: { label: 'Sales akague na akubali', icon: '🧾', color: '#c2410c', bg: '#ffedd5', owner: 'Sales' },
        [S.RETURNED]: { label: 'Imerudishwa na Sales', icon: '↩️', color: '#b91c1c', bg: '#fee2e2', owner: 'Procurement' },
        [S.LISTED]:   { label: 'Iko sokoni', icon: '✅', color: '#15803d', bg: '#dcfce7', owner: null },
        [S.CANCELLED]:{ label: 'Imeghairiwa', icon: '🚫', color: '#475569', bg: '#e2e8f0', owner: null }
    };

    const STEPS = [
        { stage: S.AWAITING, label: 'Procurement' },
        { stage: S.AT_PROD, label: 'Production' },
        { stage: S.IN_PROD, label: 'Inazalishwa' },
        { stage: S.READY, label: 'Imekamilika' },
        { stage: S.RECEIVED, label: 'Imepokelewa' },
        { stage: S.RELEASED, label: 'Kwa Sales' },
        { stage: S.LISTED, label: 'Sokoni' }
    ];

    const CATEGORIES = ['Blocks', 'Paving', 'Cement', 'Aggregates', 'Roofing', 'Paint', 'Steel', 'Hardware', 'Timber', 'Agricultural Implements', 'Other'];
    const UNITS = ['per block', 'per piece', 'per bag', 'per ton', 'per kg', 'per sheet', 'per 5L', 'per 10L', 'per metre', 'per trip', 'per cubic meter', 'per roll', 'per box', 'Other'];

    const state = {
        flows: [],
        filter: 'mine',
        search: '',
        loading: false,
        summary: {},
        materials: [],
        busy: false,
        timer: null,
        mounted: false
    };

    // ------------------------------------------------------------
    // MODE (dashboard gani tuko)
    // ------------------------------------------------------------
    function getMode() {
        const b = document.body;
        const raw = (b && (b.dataset.roles || b.dataset.role)) || '';
        let m = raw.split(',')[0].trim();
        if (!m) { try { m = (Auth.getUser() || {}).role || ''; } catch (e) { m = ''; } }
        return m; // 'Sales' | 'Procurement' | 'Engineer'
    }
    const MODE = () => getMode();

    // ------------------------------------------------------------
    // HELPERS
    // ------------------------------------------------------------
    const $ = (sel, root) => (root || document).querySelector(sel);
    const esc = (v) => String(v == null ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const nf = (v) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
    const unitLabel = (u) => String(u || '').replace(/^per\s+/i, '') || 'pcs';
    const dt = (v) => {
        if (!v) return '—';
        const d = new Date(v);
        return isNaN(d) ? '—' : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    };

    function toast(msg, type) {
        type = type || 'success';
        if (typeof window.showToast === 'function') { try { window.showToast(msg, type); return; } catch (e) { /* fallthrough */ } }
        const el = document.createElement('div');
        el.className = 'pf-toast pf-toast-' + type;
        el.textContent = msg;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 4200);
    }

    async function call(method, path, body) {
        const url = '/product-flow' + path;
        let res;
        if (method === 'GET') res = await API.get(url);
        else if (method === 'POST') res = await API.post(url, body || {});
        else res = await API.put(url, body || {});
        return res;
    }

    function findFlow(id) { return state.flows.find(f => f.id === Number(id)); }

    // ------------------------------------------------------------
    // CSS (inajidunga mara moja)
    // ------------------------------------------------------------
    function injectCss() {
        if ($('#pfStyles')) return;
        const css = `
        .pf-wrap{font-family:inherit}
        .pf-head{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:14px}
        .pf-title{margin:0;font-size:20px;font-weight:800;color:var(--primary-dark,#0b2a4a)}
        .pf-sub{font-size:12px;color:var(--gray-500,#64748b);margin-top:2px}
        .pf-btn{border:none;border-radius:8px;padding:9px 16px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit;transition:.15s;display:inline-flex;align-items:center;gap:6px}
        .pf-btn:disabled{opacity:.6;cursor:not-allowed}
        .pf-btn-primary{background:linear-gradient(135deg,#0288D1,#01579B);color:#fff}
        .pf-btn-gold{background:var(--gold,#d4af37);color:var(--primary-dark,#0b2a4a)}
        .pf-btn-ok{background:linear-gradient(135deg,#16a34a,#15803d);color:#fff}
        .pf-btn-danger{background:linear-gradient(135deg,#ef4444,#dc2626);color:#fff}
        .pf-btn-warn{background:linear-gradient(135deg,#f59e0b,#d97706);color:#fff}
        .pf-btn-ghost{background:#f1f5f9;color:#334155;border:1px solid #e2e8f0}
        .pf-btn:hover:not(:disabled){transform:translateY(-1px);filter:brightness(1.05)}
        .pf-chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}
        .pf-chip{padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;border:1px solid transparent}
        .pf-toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px}
        .pf-tabs{display:flex;flex-wrap:wrap;gap:6px}
        .pf-tab{padding:7px 14px;border-radius:8px;background:#f1f5f9;border:1px solid #e2e8f0;font-size:12.5px;font-weight:700;cursor:pointer;color:#334155}
        .pf-tab.on{background:var(--primary,#0288D1);color:#fff;border-color:transparent}
        .pf-tab .pf-n{margin-left:6px;background:rgba(0,0,0,.12);padding:1px 7px;border-radius:10px;font-size:11px}
        .pf-search{flex:1;min-width:180px;padding:8px 12px;border:1.5px solid #e2e8f0;border-radius:8px;font-size:13px;font-family:inherit}
        .pf-list{display:grid;gap:14px}
        .pf-card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px;box-shadow:0 2px 8px rgba(15,23,42,.05)}
        .pf-card.mine{border-left:5px solid var(--gold,#d4af37)}
        .pf-card-head{display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap}
        .pf-img{width:54px;height:54px;border-radius:10px;object-fit:cover;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:24px;flex-shrink:0}
        .pf-card-main{flex:1;min-width:180px}
        .pf-pname{font-weight:800;font-size:16px;color:#0f172a}
        .pf-meta{font-size:11.5px;color:#64748b;margin-top:2px}
        .pf-pill{padding:5px 11px;border-radius:999px;font-size:11px;font-weight:800;white-space:nowrap}
        .pf-steps{display:flex;margin:14px 0 6px;gap:2px}
        .pf-step{flex:1;text-align:center;font-size:10px;font-weight:700;color:#94a3b8;position:relative}
        .pf-step::before{content:'';display:block;height:5px;border-radius:3px;background:#e2e8f0;margin-bottom:5px}
        .pf-step.done{color:#15803d}.pf-step.done::before{background:#22c55e}
        .pf-step.cur{color:#0369a1}.pf-step.cur::before{background:#0288D1}
        .pf-step.bad{color:#b91c1c}.pf-step.bad::before{background:#ef4444}
        .pf-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin:12px 0}
        .pf-metric{background:#f8fafc;border-radius:10px;padding:8px 10px}
        .pf-metric b{display:block;font-size:15px;color:#0f172a}
        .pf-metric span{font-size:10.5px;color:#64748b;text-transform:uppercase;letter-spacing:.3px}
        .pf-mats{width:100%;border-collapse:collapse;font-size:12px;margin:6px 0 10px}
        .pf-mats th{background:#f1f5f9;text-align:left;padding:6px 8px;font-size:10.5px;text-transform:uppercase;color:#64748b}
        .pf-mats td{padding:6px 8px;border-bottom:1px solid #f1f5f9}
        .pf-note{font-size:12px;background:#f8fafc;border-left:3px solid #cbd5e1;padding:6px 10px;border-radius:0 8px 8px 0;margin:6px 0;color:#334155}
        .pf-note.bad{background:#fef2f2;border-color:#ef4444;color:#991b1b}
        .pf-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;align-items:center}
        .pf-wait{font-size:12px;color:#64748b;font-style:italic}
        .pf-empty{text-align:center;padding:40px 16px;color:#64748b}
        .pf-empty .ic{font-size:40px;display:block;margin-bottom:8px}
        .pf-overlay{position:fixed;inset:0;background:rgba(2,6,23,.6);display:none;align-items:flex-start;justify-content:center;z-index:99999;padding:30px 12px;overflow:auto}
        .pf-overlay.show{display:flex}
        .pf-modal{background:#fff;border-radius:16px;width:100%;max-width:560px;box-shadow:0 25px 80px rgba(0,0,0,.4);overflow:hidden}
        .pf-modal.wide{max-width:820px}
        .pf-mh{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;background:linear-gradient(135deg,#0b2a4a,#0288D1);color:#fff}
        .pf-mh h3{margin:0;font-size:16px}
        .pf-x{background:rgba(255,255,255,.18);border:none;color:#fff;width:30px;height:30px;border-radius:8px;cursor:pointer;font-size:15px}
        .pf-mb{padding:18px;max-height:68vh;overflow:auto}
        .pf-mf{display:flex;gap:10px;justify-content:flex-end;padding:12px 18px;background:#f8fafc;border-top:1px solid #e2e8f0}
        .pf-err{display:none;background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;padding:8px 12px;border-radius:8px;font-size:12.5px;margin-top:10px}
        .pf-err.show{display:block}
        .pf-fg{display:flex;flex-direction:column;gap:4px;margin-bottom:12px}
        .pf-fg label{font-size:12px;font-weight:700;color:#334155}
        .pf-fg input,.pf-fg select,.pf-fg textarea{padding:9px 11px;border:1.5px solid #e2e8f0;border-radius:8px;font-size:13.5px;font-family:inherit;width:100%;box-sizing:border-box}
        .pf-fg input:focus,.pf-fg select:focus,.pf-fg textarea:focus{outline:none;border-color:#0288D1}
        .pf-row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
        .pf-row3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
        .pf-help{font-size:11.5px;color:#64748b}
        .pf-mrow{border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-bottom:10px;background:#fafcff}
        .pf-mrow-top{display:grid;grid-template-columns:1fr 120px 34px;gap:8px;align-items:end}
        .pf-mrow details{margin-top:8px;font-size:12px}
        .pf-mrow summary{cursor:pointer;color:#0369a1;font-weight:700}
        .pf-tl{list-style:none;margin:0;padding:0}
        .pf-tl li{position:relative;padding:0 0 14px 20px;border-left:2px solid #e2e8f0;margin-left:6px;font-size:12.5px}
        .pf-tl li::before{content:'';position:absolute;left:-6px;top:3px;width:10px;height:10px;border-radius:50%;background:#0288D1}
        .pf-tl b{color:#0f172a}.pf-tl small{display:block;color:#94a3b8}
        .pf-badge-nav{display:none;background:#ef4444;color:#fff;border-radius:10px;padding:0 7px;font-size:10.5px;font-weight:800;min-width:18px;text-align:center;line-height:18px;margin-left:auto}
        .pf-toast{position:fixed;bottom:24px;right:24px;z-index:100000;padding:12px 18px;border-radius:10px;color:#fff;font-weight:700;font-size:13px;box-shadow:0 8px 30px rgba(0,0,0,.25)}
        .pf-toast-success{background:#16a34a}.pf-toast-error{background:#dc2626}.pf-toast-info{background:#0288D1}.pf-toast-warning{background:#d97706}
        .pf-photo{display:flex;align-items:center;gap:12px}
        .pf-photo-prev{width:64px;height:64px;border-radius:10px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:26px;flex-shrink:0}
        @media(max-width:600px){.pf-row2,.pf-row3{grid-template-columns:1fr}.pf-mrow-top{grid-template-columns:1fr 100px 34px}}
        `;
        const st = document.createElement('style');
        st.id = 'pfStyles';
        st.textContent = css;
        document.head.appendChild(st);
    }

    // ------------------------------------------------------------
    // MOUNT (tab + modal root)
    // ------------------------------------------------------------
    function mount() {
        injectCss();
        let tab = $('#tab-product-flow');
        if (!tab) {
            tab = document.createElement('div');
            tab.className = 'tab-content';
            tab.id = 'tab-product-flow';
            const host = $('.dashboard-content') || $('.page-content') || document.body;
            host.appendChild(tab);
        }
        let root = $('#pfRoot', tab);
        if (!root) { root = document.createElement('div'); root.id = 'pfRoot'; tab.appendChild(root); }
        if (!$('#pfOverlay')) {
            const ov = document.createElement('div');
            ov.className = 'pf-overlay';
            ov.id = 'pfOverlay';
            ov.innerHTML = '<div class="pf-modal" id="pfModal"></div>';
            ov.addEventListener('mousedown', (e) => { if (e.target === ov && !state.busy) closeModal(); });
            document.body.appendChild(ov);
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !state.busy) closeModal(); });
        }
        state.mounted = true;
        return root;
    }

    // ------------------------------------------------------------
    // MODAL ENGINE
    // ------------------------------------------------------------
    let modalCfg = null;

    function openModal(cfg) {
        mount();
        modalCfg = cfg;
        const m = $('#pfModal');
        m.className = 'pf-modal' + (cfg.wide ? ' wide' : '');
        const footer = cfg.noFooter ? '' : `
            <div class="pf-mf">
                <button class="pf-btn pf-btn-ghost" id="pfCancelBtn" type="button">${esc(cfg.cancelLabel || 'Funga')}</button>
                ${cfg.onConfirm ? `<button class="pf-btn ${cfg.confirmClass || 'pf-btn-primary'}" id="pfConfirmBtn" type="button">${cfg.confirmLabel || 'Thibitisha'}</button>` : ''}
            </div>`;
        m.innerHTML = `
            <div class="pf-mh"><h3>${cfg.title}</h3><button class="pf-x" type="button" id="pfXBtn">✕</button></div>
            <div class="pf-mb">${cfg.body}<div class="pf-err" id="pfErr"></div></div>
            ${footer}`;
        $('#pfXBtn').onclick = () => { if (!state.busy) closeModal(); };
        const cb = $('#pfCancelBtn'); if (cb) cb.onclick = () => { if (!state.busy) closeModal(); };
        const ok = $('#pfConfirmBtn');
        if (ok) ok.onclick = async () => {
            if (state.busy) return;
            showErr('');
            let payload;
            try { payload = cfg.collect ? cfg.collect() : undefined; }
            catch (e) { showErr(e.message); return; }
            state.busy = true;
            const original = ok.innerHTML;
            ok.disabled = true; ok.innerHTML = '⏳ Subiri...';
            try {
                await cfg.onConfirm(payload);
                state.busy = false;
                closeModal();
            } catch (e) {
                state.busy = false;
                ok.disabled = false; ok.innerHTML = original;
                showErr(e && e.message ? e.message : 'Imeshindikana. Jaribu tena.');
            }
        };
        $('#pfOverlay').classList.add('show');
        if (cfg.onOpen) cfg.onOpen();
    }

    function closeModal() {
        const ov = $('#pfOverlay');
        if (ov) ov.classList.remove('show');
        modalCfg = null;
    }

    function showErr(msg) {
        const e = $('#pfErr');
        if (!e) return;
        e.textContent = msg || '';
        e.classList.toggle('show', !!msg);
    }

    const val = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
    const numVal = (id) => { const n = parseFloat(val(id)); return Number.isFinite(n) ? n : 0; };

    // ------------------------------------------------------------
    // DATA LOADING
    // ------------------------------------------------------------
    async function load(silent) {
        const root = mount();
        if (!silent) {
            state.loading = true;
            render();
        }
        try {
            const [flows, summary] = await Promise.all([call('GET', ''), call('GET', '/summary')]);
            state.flows = Array.isArray(flows) ? flows : [];
            state.summary = summary || {};
        } catch (err) {
            state.loading = false;
            root.innerHTML = `<div class="pf-empty"><span class="ic">❌</span><b>Imeshindwa kupakia Product Flow</b><div>${esc(err.message)}</div>
                <button class="pf-btn pf-btn-primary" style="margin-top:12px" onclick="ProductFlow.reload()">🔄 Jaribu tena</button></div>`;
            return;
        }
        state.loading = false;
        render();
        updateBadges();
    }

    // ------------------------------------------------------------
    // BADGES (sidebar)
    // ------------------------------------------------------------
    function pendingFor(mode, sum) {
        const g = (k) => Number(sum[k] || 0);
        if (mode === 'Procurement') return g(S.AWAITING) + g(S.READY) + g(S.RECEIVED) + g(S.RETURNED);
        if (mode === 'Engineer') return g(S.AT_PROD) + g(S.IN_PROD);
        if (mode === 'Sales') return g(S.RELEASED);
        return 0;
    }

    function setBadges(n) {
        document.querySelectorAll('#pfNavBadge, [data-pf-badge]').forEach(el => {
            el.textContent = n;
            el.style.display = n > 0 ? 'inline-block' : 'none';
        });
    }

    async function updateBadges() {
        try {
            const sum = state.summary && Object.keys(state.summary).length ? state.summary : await call('GET', '/summary');
            state.summary = sum || {};
            setBadges(pendingFor(MODE(), state.summary));
        } catch (e) { /* kimya */ }
    }

    async function refreshBadges() {
        try {
            state.summary = (await call('GET', '/summary')) || {};
            setBadges(pendingFor(MODE(), state.summary));
        } catch (e) { /* kimya */ }
    }

    // ------------------------------------------------------------
    // RENDER
    // ------------------------------------------------------------
    function isMine(f) { const m = META[f.stage]; return !!(m && m.owner && m.owner === MODE()); }
    const isDone = (f) => f.stage === S.LISTED || f.stage === S.CANCELLED;

    function filtered() {
        const q = state.search.trim().toLowerCase();
        return state.flows.filter(f => {
            if (state.filter === 'mine' && !isMine(f)) return false;
            if (state.filter === 'active' && isDone(f)) return false;
            if (state.filter === 'done' && !isDone(f)) return false;
            if (q) {
                const hay = `${f.flowNo} ${f.product && f.product.name} ${f.createdByName || ''}`.toLowerCase();
                if (hay.indexOf(q) === -1) return false;
            }
            return true;
        });
    }

    function render() {
        const root = mount();
        if (state.loading) {
            root.innerHTML = '<div class="pf-empty"><span class="ic">⏳</span>Inapakia Product Flow...</div>';
            return;
        }
        const mode = MODE();
        const mineCount = state.flows.filter(isMine).length;
        const activeCount = state.flows.filter(f => !isDone(f)).length;
        const doneCount = state.flows.filter(isDone).length;

        const chips = Object.keys(META).map(k => {
            const c = state.flows.filter(f => f.stage === k).length;
            if (!c) return '';
            const m = META[k];
            return `<span class="pf-chip" style="background:${m.bg};color:${m.color}">${m.icon} ${esc(m.label)}: ${c}</span>`;
        }).join('');

        const list = filtered();

        root.innerHTML = `
        <div class="pf-wrap">
            <div class="pf-head">
                <div>
                    <h2 class="pf-title">🔄 Product Flow</h2>
                    <div class="pf-sub">Sales → Procurement → Production → Procurement → Sales → Sokoni</div>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                    ${mode === 'Sales' || mode === 'SuperAdmin' ? '<button class="pf-btn pf-btn-gold" onclick="ProductFlow.openNew()">➕ Bidhaa Mpya</button>' : ''}
                    <button class="pf-btn pf-btn-ghost" onclick="ProductFlow.reload()">🔄 Refresh</button>
                </div>
            </div>
            <div class="pf-chips">${chips || '<span class="pf-sub">Hakuna michakato bado.</span>'}</div>
            <div class="pf-toolbar">
                <div class="pf-tabs">
                    <button class="pf-tab ${state.filter === 'mine' ? 'on' : ''}" onclick="ProductFlow.setFilter('mine')">⚡ Zinazonisubiri <span class="pf-n">${mineCount}</span></button>
                    <button class="pf-tab ${state.filter === 'active' ? 'on' : ''}" onclick="ProductFlow.setFilter('active')">🔄 Zinazoendelea <span class="pf-n">${activeCount}</span></button>
                    <button class="pf-tab ${state.filter === 'done' ? 'on' : ''}" onclick="ProductFlow.setFilter('done')">📁 Historia <span class="pf-n">${doneCount}</span></button>
                    <button class="pf-tab ${state.filter === 'all' ? 'on' : ''}" onclick="ProductFlow.setFilter('all')">Zote <span class="pf-n">${state.flows.length}</span></button>
                </div>
                <input class="pf-search" id="pfSearch" placeholder="🔍 Tafuta jina la bidhaa au namba (PF-...)" value="${esc(state.search)}" oninput="ProductFlow.setSearch(this.value)">
            </div>
            <div class="pf-list">
                ${list.length ? list.map(cardHtml).join('') : emptyHtml()}
            </div>
        </div>`;
    }

    function emptyHtml() {
        const msg = {
            mine: 'Hakuna kazi inayokusubiri kwa sasa. 🎉',
            active: 'Hakuna mchakato unaoendelea.',
            done: 'Bado hakuna historia.',
            all: 'Hakuna michakato bado.'
        }[state.filter];
        return `<div class="pf-empty"><span class="ic">📭</span>${msg}</div>`;
    }

    function stepperHtml(f) {
        if (f.stage === S.CANCELLED) return '';
        let idx = STEPS.findIndex(s => s.stage === f.stage);
        let bad = false;
        if (f.stage === S.RETURNED) { idx = 4; bad = true; }
        return `<div class="pf-steps">${STEPS.map((s, i) => {
            let cls = '';
            if (f.stage === S.LISTED) cls = 'done';
            else if (i < idx) cls = 'done';
            else if (i === idx) cls = bad ? 'bad' : 'cur';
            return `<div class="pf-step ${cls}">${esc(s.label)}</div>`;
        }).join('')}</div>`;
    }

    function cardHtml(f) {
        const m = META[f.stage] || { label: f.stage, icon: '•', color: '#334155', bg: '#e2e8f0' };
        const p = f.product || {};
        const u = unitLabel(p.unit);
        const mats = (f.materials || []);
        const matsHtml = mats.length ? `
            <table class="pf-mats"><thead><tr><th>Material</th><th>Imetolewa</th><th>Imetumika</th><th>Imerudi</th></tr></thead><tbody>
            ${mats.map(x => `<tr><td>${esc(x.material && x.material.name)}</td><td>${nf(x.quantityIssued)} ${esc(x.material && x.material.unit)}</td><td>${nf(x.quantityUsed)}</td><td>${nf(x.quantityReturned)}</td></tr>`).join('')}
            </tbody></table>` : '';
        const notes = [
            f.salesNotes ? `<div class="pf-note">🧾 <b>Sales:</b> ${esc(f.salesNotes)}</div>` : '',
            f.procurementNotes ? `<div class="pf-note">🛒 <b>Procurement:</b> ${esc(f.procurementNotes)}</div>` : '',
            f.productionNotes ? `<div class="pf-note">🏭 <b>Production:</b> ${esc(f.productionNotes)}</div>` : '',
            f.rejectReason ? `<div class="pf-note bad">⚠️ <b>${f.stage === S.CANCELLED ? 'Sababu ya kughairi' : 'Sababu ya kurudishwa'}:</b> ${esc(f.rejectReason)}</div>` : ''
        ].join('');

        return `
        <div class="pf-card ${isMine(f) ? 'mine' : ''}" id="pf-card-${f.id}">
            <div class="pf-card-head">
                ${p.image ? `<img class="pf-img" src="${esc(p.image)}" alt="">` : '<div class="pf-img">📦</div>'}
                <div class="pf-card-main">
                    <div class="pf-pname">${esc(p.name || '—')}</div>
                    <div class="pf-meta"><b>${esc(f.flowNo)}</b> • ${esc(p.category || 'Bila category')} • Bei: TSh ${nf(p.price)} / ${esc(u)}</div>
                    <div class="pf-meta">Imeombwa na ${esc(f.createdByName || '—')} • ${dt(f.createdAt)}</div>
                </div>
                <span class="pf-pill" style="background:${m.bg};color:${m.color}">${m.icon} ${esc(m.label)}</span>
            </div>
            ${stepperHtml(f)}
            <div class="pf-metrics">
                <div class="pf-metric"><b>${nf(f.targetQty)} ${esc(u)}</b><span>Lengo</span></div>
                <div class="pf-metric"><b>${nf(f.quantityGood)}</b><span>Nzuri</span></div>
                <div class="pf-metric"><b>${nf(f.quantityDamaged)}</b><span>Zilizoharibika</span></div>
                <div class="pf-metric"><b>${nf(f.quantityReceived)}</b><span>Zilizopokelewa</span></div>
            </div>
            ${matsHtml}${notes}
            <div class="pf-actions">${actionsHtml(f)}
                <button class="pf-btn pf-btn-ghost" onclick="ProductFlow.detail(${f.id})">📜 Maelezo</button>
            </div>
        </div>`;
    }

    function btn(cls, label, act, id) {
        return `<button class="pf-btn ${cls}" onclick="ProductFlow.act('${act}',${id})">${label}</button>`;
    }

    function actionsHtml(f) {
        const mode = MODE(), id = f.id, out = [];
        const isSA = mode === 'SuperAdmin';
        const can = (r) => mode === r || isSA;

        switch (f.stage) {
            case S.AWAITING:
                if (can('Procurement')) out.push(btn('pf-btn-primary', '📦 Weka Materials & Peleka Production', 'dispatch', id));
                if (can('Procurement') || can('Sales')) out.push(btn('pf-btn-danger', '🗑️ Ghairi', 'cancel', id));
                break;
            case S.AT_PROD:
                if (can('Engineer')) {
                    out.push(btn('pf-btn-primary', '▶️ Anza Uzalishaji', 'start', id));
                    out.push(btn('pf-btn-ghost', '✅ Kamilisha Moja kwa Moja', 'complete', id));
                }
                break;
            case S.IN_PROD:
                if (can('Engineer')) out.push(btn('pf-btn-ok', '✅ Kamilisha Uzalishaji', 'complete', id));
                break;
            case S.READY:
                if (can('Procurement')) {
                    if (f.quantityGood > 0) out.push(btn('pf-btn-ok', '📥 Pokea Bidhaa', 'receive', id));
                    else out.push(btn('pf-btn-danger', '🗑️ Hakuna bidhaa nzuri — Ghairi', 'cancel', id));
                }
                break;
            case S.RECEIVED:
                if (can('Procurement')) out.push(btn('pf-btn-primary', '📤 Peleka kwa Sales', 'release', id));
                break;
            case S.RELEASED:
                if (can('Sales')) {
                    out.push(btn('pf-btn-ok', '✅ Kubali & Weka Sokoni', 'accept', id));
                    out.push(btn('pf-btn-warn', '↩️ Rudisha', 'return', id));
                }
                break;
            case S.RETURNED:
                if (can('Procurement')) {
                    out.push(btn('pf-btn-primary', '📤 Peleka tena kwa Sales', 'release', id));
                    out.push(btn('pf-btn-danger', '🗑️ Ghairi', 'cancel', id));
                }
                break;
        }
        if (!out.length) {
            const m = META[f.stage];
            if (m && m.owner) out.push(`<span class="pf-wait">⏳ Inasubiri: ${esc(m.owner)}</span>`);
            else if (f.stage === S.LISTED) out.push('<span class="pf-wait">✅ Iko sokoni (index.html)</span>');
        }
        return out.join('');
    }

    // ------------------------------------------------------------
    // ACTIONS ROUTER
    // ------------------------------------------------------------
    async function done(msg) {
        toast(msg, 'success');
        await load(true);
        // Sales: orodha ya bidhaa ya dashboard
        if (typeof window.loadSalesProducts === 'function' && document.getElementById('salesProductListContainer')) {
            try { window.loadSalesProducts(); } catch (e) { /* kimya */ }
        }
    }

    function act(name, id) {
        const f = findFlow(id);
        if (!f) { toast('Mchakato haupatikani. Refresh.', 'error'); return; }
        ({
            dispatch: openDispatch, start: openStart, complete: openComplete,
            receive: openReceive, release: openRelease, accept: openAccept,
            return: openReturn, cancel: openCancel
        }[name] || function () { })(f);
    }

    // ---------------- SALES: bidhaa mpya ----------------
    let newPhoto = '';
    function openNew() {
        mount();
        newPhoto = '';
        openModal({
            title: '➕ Bidhaa Mpya — Itumwe kwa Procurement',
            confirmLabel: '📤 Tuma kwa Procurement',
            body: `
            <div class="pf-help" style="margin-bottom:12px">Bidhaa hii haitaonekana sokoni mpaka ipitie Procurement → Production → irudi kwako ukubali.</div>
            <div class="pf-row2">
                <div class="pf-fg"><label>Jina la Bidhaa *</label><input id="pfnName" maxlength="120" placeholder="mf. Matofali ya Kuchoma 6 inch"></div>
                <div class="pf-fg"><label>Category</label><select id="pfnCat"><option value="">-- Chagua --</option>${CATEGORIES.map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
            </div>
            <div class="pf-row3">
                <div class="pf-fg"><label>Bei (TSh) *</label><input id="pfnPrice" type="number" min="0" step="any" placeholder="0"></div>
                <div class="pf-fg"><label>Unit</label><select id="pfnUnit">${UNITS.map(u => `<option ${u === 'per piece' ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></div>
                <div class="pf-fg"><label>Kiasi cha kuzalisha *</label><input id="pfnQty" type="number" min="0" step="any" placeholder="0"></div>
            </div>
            <div class="pf-fg"><label>Tag (si lazima)</label><input id="pfnTag" maxlength="40" placeholder="mf. Bestseller, Mpya"></div>
            <div class="pf-fg"><label>Maelezo ya bidhaa</label><textarea id="pfnDesc" rows="2" placeholder="Maelezo mafupi yatakayoonekana sokoni"></textarea></div>
            <div class="pf-fg"><label>Picha (max 2MB)</label>
                <div class="pf-photo"><div class="pf-photo-prev" id="pfnPrev">📦</div>
                <input type="file" id="pfnFile" accept="image/*"></div></div>
            <div class="pf-fg"><label>Maelezo kwa Procurement/Production</label><textarea id="pfnNotes" rows="2" placeholder="mf. Tunahitaji kabla ya mwisho wa mwezi"></textarea></div>`,
            onOpen() {
                $('#pfnFile').addEventListener('change', (e) => {
                    const file = e.target.files[0];
                    if (!file) return;
                    if (!file.type.startsWith('image/')) { showErr('Chagua picha tu.'); e.target.value = ''; return; }
                    if (file.size > 2 * 1024 * 1024) { showErr('Picha ni kubwa (max 2MB).'); e.target.value = ''; return; }
                    const r = new FileReader();
                    r.onload = (ev) => { newPhoto = ev.target.result; $('#pfnPrev').innerHTML = `<img src="${newPhoto}" style="width:100%;height:100%;object-fit:cover">`; showErr(''); };
                    r.readAsDataURL(file);
                });
            },
            collect() {
                const name = val('pfnName').trim();
                if (!name) throw new Error('Jina la bidhaa ni lazima.');
                if (!(numVal('pfnPrice') > 0)) throw new Error('Weka bei sahihi (zaidi ya 0).');
                if (!(numVal('pfnQty') > 0)) throw new Error('Weka kiasi cha kuzalisha.');
                return {
                    name, category: val('pfnCat') || null, price: numVal('pfnPrice'), unit: val('pfnUnit'),
                    targetQty: numVal('pfnQty'), tag: val('pfnTag').trim() || null,
                    description: val('pfnDesc').trim() || null, image: newPhoto || null,
                    notes: val('pfnNotes').trim() || null
                };
            },
            async onConfirm(body) {
                await call('POST', '', body);
                state.filter = 'active';
                await done('✅ Bidhaa imetumwa kwa Procurement.');
            }
        });
        // hakikisha tab ya flow inaonekana (kama tulitoka sehemu nyingine)
        if (!$('#tab-product-flow').classList.contains('active')) open();
    }

    // ---------------- PROCUREMENT: dispatch ----------------
    let rowSeq = 0;
    async function openDispatch(f) {
        let mats = [];
        try { mats = (await call('GET', '/materials')) || []; }
        catch (e) { toast('Imeshindwa kupakia materials: ' + e.message, 'error'); return; }
        state.materials = mats;
        rowSeq = 0;

        openModal({
            wide: true,
            title: `📦 Materials za ${esc(f.product && f.product.name)} (${esc(f.flowNo)})`,
            confirmLabel: '🚚 Peleka Production',
            body: `
            <div class="pf-note">Lengo: <b>${nf(f.targetQty)} ${esc(unitLabel(f.product && f.product.unit))}</b>${f.salesNotes ? ' • ' + esc(f.salesNotes) : ''}</div>
            <div class="pf-help" style="margin:8px 0 12px">Chagua materials zilizopo stock, au "Material mpya". Kama umenunua stock mpya, fungua "Nimenunua stock mpya" ili ipokelewe kwanza kisha ipelekwe.</div>
            <div id="pfMatRows"></div>
            <button type="button" class="pf-btn pf-btn-ghost" onclick="ProductFlow._addRow()">➕ Ongeza Material</button>
            <div class="pf-fg" style="margin-top:14px"><label>Maelezo kwa Production</label><textarea id="pfdNotes" rows="2" placeholder="Maelekezo / tahadhari"></textarea></div>`,
            onOpen() { addMatRow(); },
            collect() {
                const rows = document.querySelectorAll('#pfMatRows .pf-mrow');
                const lines = [], need = {}, buy = {};
                rows.forEach((r) => {
                    const sel = r.querySelector('.pf-msel').value;
                    const qty = parseFloat(r.querySelector('.pf-mqty').value);
                    const bought = parseFloat(r.querySelector('.pf-mbuy').value) || 0;
                    const cost = r.querySelector('.pf-mcost').value;
                    const sup = r.querySelector('.pf-msup').value.trim();
                    if (!sel) throw new Error('Chagua material kwa kila mstari.');
                    if (!(qty > 0)) throw new Error('Kila material lazima iwe na kiasi zaidi ya 0.');
                    const line = { quantity: qty };
                    if (sel === '__new') {
                        const nm = r.querySelector('.pf-mnew').value.trim();
                        const un = r.querySelector('.pf-munit').value.trim();
                        if (!nm || !un) throw new Error('Material mpya: andika jina na unit.');
                        line.newName = nm; line.unit = un;
                    } else {
                        line.materialId = String(sel).startsWith('stock_') ? sel : parseInt(sel);
                        need[sel] = (need[sel] || 0) + qty;
                        buy[sel] = (buy[sel] || 0) + bought;
                    }

                    if (bought > 0) { line.purchasedQty = bought; if (cost !== '') line.unitCost = parseFloat(cost); if (sup) line.supplier = sup; }
                    lines.push(line);
                });
                if (!lines.length) throw new Error('Weka angalau material moja.');
                Object.keys(need).forEach(id => {
                    const m = state.materials.find(x => String(x.id) === String(id));
                    if (m && need[id] > m.available + (buy[id] || 0) + 1e-9) {
                        throw new Error(`Stock ya ${m.name} haitoshi. Inayopatikana: ${nf(m.available)} ${m.unit}, unahitaji: ${nf(need[id])}. Weka "Nimenunua stock mpya" au punguza kiasi.`);
                    }
                });
                return { materials: lines, notes: val('pfdNotes').trim() || null };
            },
            async onConfirm(body) {
                await call('PUT', `/${f.id}/dispatch`, body);
                await done('✅ Materials zimepelekwa Production.');
            }
        });
    }

    function addMatRow() {
        const host = $('#pfMatRows');
        if (!host) return;
        const id = ++rowSeq;
        const div = document.createElement('div');
        div.className = 'pf-mrow';
        div.innerHTML = `
            <div class="pf-mrow-top">
                <div class="pf-fg" style="margin:0"><label>Material</label>
                    <select class="pf-msel">
                        <option value="">-- Chagua --</option>
                        ${state.materials.map(m => `<option value="${m.id}">${esc(m.name)} — inapatikana ${nf(m.available)} ${esc(m.unit)}</option>`).join('')}
                        <option value="__new">➕ Material mpya...</option>
                    </select></div>
                <div class="pf-fg" style="margin:0"><label>Kiasi</label><input class="pf-mqty" type="number" min="0" step="any" placeholder="0"></div>
                <button type="button" class="pf-btn pf-btn-danger" style="padding:8px" title="Ondoa" data-rm="${id}">✕</button>
            </div>
            <div class="pf-newbox" style="display:none;margin-top:8px">
                <div class="pf-row2">
                    <div class="pf-fg" style="margin:0"><label>Jina la material mpya</label><input class="pf-mnew" placeholder="mf. Mchanga"></div>
                    <div class="pf-fg" style="margin:0"><label>Unit</label><input class="pf-munit" placeholder="mf. kg, bags, tons"></div>
                </div>
            </div>
            <details><summary>🛍️ Nimenunua stock mpya (si lazima)</summary>
                <div class="pf-row3" style="margin-top:8px">
                    <div class="pf-fg" style="margin:0"><label>Kiasi kilichonunuliwa</label><input class="pf-mbuy" type="number" min="0" step="any" placeholder="0"></div>
                    <div class="pf-fg" style="margin:0"><label>Bei kwa unit</label><input class="pf-mcost" type="number" min="0" step="any" placeholder="0"></div>
                    <div class="pf-fg" style="margin:0"><label>Supplier</label><input class="pf-msup" placeholder="Jina"></div>
                </div>
            </details>`;
        host.appendChild(div);
        div.querySelector('.pf-msel').addEventListener('change', (e) => {
            div.querySelector('.pf-newbox').style.display = e.target.value === '__new' ? 'block' : 'none';
        });
        div.querySelector('[data-rm]').addEventListener('click', () => {
            if (document.querySelectorAll('#pfMatRows .pf-mrow').length > 1) div.remove();
        });
    }

    // ---------------- ENGINEER: start ----------------
    function openStart(f) {
        const mats = (f.materials || []).map(m => `<li>${esc(m.material && m.material.name)}: <b>${nf(m.quantityIssued)} ${esc(m.material && m.material.unit)}</b></li>`).join('');
        openModal({
            title: `▶️ Anza Uzalishaji — ${esc(f.product && f.product.name)}`,
            confirmLabel: '▶️ Anza Sasa',
            confirmClass: 'pf-btn-primary',
            body: `<p style="margin-top:0">Thibitisha umepokea materials zifuatazo kutoka Procurement:</p>
                   <ul style="margin:0 0 10px 18px">${mats || '<li>—</li>'}</ul>
                   <div class="pf-note">Lengo: <b>${nf(f.targetQty)} ${esc(unitLabel(f.product && f.product.unit))}</b>${f.procurementNotes ? '<br>Maelezo ya Procurement: ' + esc(f.procurementNotes) : ''}</div>`,
            async onConfirm() {
                await call('PUT', `/${f.id}/start`, {});
                await done('✅ Uzalishaji umeanza.');
            }
        });
    }

    // ---------------- ENGINEER: complete ----------------
    function openComplete(f) {
        const mats = f.materials || [];
        openModal({
            wide: true,
            title: `✅ Kamilisha Uzalishaji — ${esc(f.product && f.product.name)}`,
            confirmLabel: '✅ Wasilisha kwa Procurement',
            confirmClass: 'pf-btn-ok',
            body: `
            <div class="pf-note">Lengo: <b>${nf(f.targetQty)} ${esc(unitLabel(f.product && f.product.unit))}</b></div>
            <div class="pf-row2" style="margin-top:12px">
                <div class="pf-fg"><label>Bidhaa NZURI *</label><input id="pfcGood" type="number" min="0" step="any" value="0"></div>
                <div class="pf-fg"><label>Zilizoharibika</label><input id="pfcBad" type="number" min="0" step="any" value="0"></div>
            </div>
            <div class="pf-fg" id="pfcReasonBox" style="display:none"><label>Sababu ya kuharibika *</label><input id="pfcReason" placeholder="mf. Zimevunjika wakati wa kukausha"></div>
            <div class="pf-row3">
                <div class="pf-fg"><label>Shift</label><select id="pfcShift"><option value="">—</option><option>Morning</option><option>Afternoon</option><option>Night</option></select></div>
                <div class="pf-fg"><label>Wafanyakazi</label><input id="pfcWorkers" type="number" min="0" placeholder="0"></div>
                <div class="pf-fg"><label>Mashine</label><input id="pfcMachine" placeholder="mf. Block Machine 1"></div>
            </div>
            <label style="font-size:12px;font-weight:700;color:#334155">Matumizi ya Materials</label>
            <table class="pf-mats"><thead><tr><th>Material</th><th>Ilitolewa</th><th>Iliyobaki</th><th style="width:140px">Umetumia</th></tr></thead><tbody>
            ${mats.map(m => {
                const rem = Math.max(0, m.quantityIssued - m.quantityUsed);
                return `<tr><td>${esc(m.material && m.material.name)}</td><td>${nf(m.quantityIssued)} ${esc(m.material && m.material.unit)}</td><td>${nf(rem)}</td>
                <td><input class="pfc-use" data-mid="${m.materialId}" data-rem="${rem}" data-name="${esc(m.material && m.material.name)}" type="number" min="0" step="any" value="${rem}" style="width:100%;padding:6px;border:1.5px solid #e2e8f0;border-radius:6px"></td></tr>`;
            }).join('') || '<tr><td colspan="4">Hakuna materials.</td></tr>'}
            </tbody></table>
            <div class="pf-help">Materials ambazo hazikutumika zitabaki stock kiotomatiki.</div>
            <div class="pf-fg" style="margin-top:10px"><label>Maelezo ya Production</label><textarea id="pfcNotes" rows="2"></textarea></div>`,
            onOpen() {
                const bad = $('#pfcBad');
                bad.addEventListener('input', () => { $('#pfcReasonBox').style.display = parseFloat(bad.value) > 0 ? 'flex' : 'none'; });
            },
            collect() {
                const good = numVal('pfcGood'), bad = numVal('pfcBad');
                if (good < 0 || bad < 0) throw new Error('Kiasi hakiwezi kuwa hasi.');
                if (good + bad <= 0) throw new Error('Weka kiasi kilichozalishwa (nzuri au kilichoharibika).');
                if (bad > 0 && !val('pfcReason').trim()) throw new Error('Andika sababu ya bidhaa zilizoharibika.');
                const usages = [];
                document.querySelectorAll('.pfc-use').forEach(inp => {
                    const q = parseFloat(inp.value) || 0;
                    const rem = parseFloat(inp.dataset.rem) || 0;
                    if (q < 0) throw new Error('Matumizi hayawezi kuwa hasi.');
                    if (q > rem + 1e-9) throw new Error(`${inp.dataset.name}: umetumia ${q} lakini zilizobaki ni ${rem}.`);
                    if (q > 0) usages.push({ materialId: parseInt(inp.dataset.mid), quantityUsed: q });
                });
                return {
                    quantityGood: good, quantityDamaged: bad, damagedReason: val('pfcReason').trim() || null,
                    shift: val('pfcShift') || null, workersCount: parseInt(val('pfcWorkers')) || 0,
                    machineUsed: val('pfcMachine').trim() || null, usages, notes: val('pfcNotes').trim() || null
                };
            },
            async onConfirm(body) {
                await call('PUT', `/${f.id}/complete`, body);
                await done('✅ Uzalishaji umekamilika. Procurement ametaarifiwa.');
            }
        });
    }

    // ---------------- PROCUREMENT: receive ----------------
    function openReceive(f) {
        openModal({
            title: `📥 Pokea Bidhaa — ${esc(f.product && f.product.name)}`,
            confirmLabel: '📥 Pokea',
            confirmClass: 'pf-btn-ok',
            body: `
            <div class="pf-metrics">
                <div class="pf-metric"><b>${nf(f.quantityProduced)}</b><span>Zilizozalishwa</span></div>
                <div class="pf-metric"><b>${nf(f.quantityGood)}</b><span>Nzuri</span></div>
                <div class="pf-metric"><b>${nf(f.quantityDamaged)}</b><span>Zilizoharibika</span></div>
            </div>
            ${f.productionNotes ? `<div class="pf-note">🏭 ${esc(f.productionNotes)}</div>` : ''}
            <div class="pf-fg"><label>Kiasi unachopokea (max ${nf(f.quantityGood)})</label>
                <input id="pfrQty" type="number" min="0" step="any" max="${f.quantityGood}" value="${f.quantityGood}"></div>
            <div class="pf-fg"><label>Maelezo</label><textarea id="pfrNotes" rows="2" placeholder="Hali ya bidhaa, hesabu, nk."></textarea></div>
            <label style="display:flex;gap:8px;align-items:center;font-size:13px;cursor:pointer"><input type="checkbox" id="pfrRelease" checked> Peleka kwa Sales mara moja baada ya kupokea</label>`,
            collect() {
                const q = numVal('pfrQty');
                if (!(q > 0)) throw new Error('Kiasi kilichopokelewa lazima kiwe zaidi ya 0.');
                if (q > f.quantityGood + 1e-9) throw new Error(`Huwezi kupokea zaidi ya ${nf(f.quantityGood)}.`);
                return { quantityReceived: q, notes: val('pfrNotes').trim() || null, release: $('#pfrRelease').checked };
            },
            async onConfirm(b) {
                await call('PUT', `/${f.id}/receive`, { quantityReceived: b.quantityReceived, notes: b.notes });
                if (b.release) {
                    try {
                        await call('PUT', `/${f.id}/release`, { notes: b.notes });
                        await done('✅ Imepokelewa na kupelekwa kwa Sales.');
                        return;
                    } catch (e) {
                        await done('✅ Imepokelewa.');
                        toast('Kupeleka kwa Sales kumeshindwa: ' + e.message + ' — tumia kitufe cha "Peleka kwa Sales".', 'warning');
                        return;
                    }
                }
                await done('✅ Bidhaa imepokelewa.');
            }
        });
    }

    // ---------------- PROCUREMENT: release ----------------
    function openRelease(f) {
        openModal({
            title: `📤 Peleka kwa Sales — ${esc(f.product && f.product.name)}`,
            confirmLabel: '📤 Peleka',
            body: `
            <div class="pf-metrics">
                <div class="pf-metric"><b>${nf(f.quantityReceived)} ${esc(unitLabel(f.product && f.product.unit))}</b><span>Zinazopelekwa</span></div>
            </div>
            ${f.rejectReason ? `<div class="pf-note bad">⚠️ Sales alirudisha: ${esc(f.rejectReason)}<br><small>Hakikisha tatizo limeshughulikiwa kabla ya kupeleka tena.</small></div>` : ''}
            <div class="pf-fg"><label>Maelezo kwa Sales</label><textarea id="pfeNotes" rows="2"></textarea></div>`,
            collect() { return { notes: val('pfeNotes').trim() || null }; },
            async onConfirm(b) {
                await call('PUT', `/${f.id}/release`, b);
                await done('✅ Bidhaa imepelekwa kwa Sales.');
            }
        });
    }

    // ---------------- SALES: accept ----------------
    function openAccept(f) {
        const p = f.product || {};
        openModal({
            title: `✅ Kubali Bidhaa — ${esc(p.name)}`,
            confirmLabel: '✅ Kubali & Weka Sokoni',
            confirmClass: 'pf-btn-ok',
            body: `
            <div class="pf-metrics">
                <div class="pf-metric"><b>${nf(f.quantityReceived)} ${esc(unitLabel(p.unit))}</b><span>Zitaongezwa stock</span></div>
                <div class="pf-metric"><b>${nf(p.stock)}</b><span>Stock ya sasa</span></div>
            </div>
            <div class="pf-fg"><label>Bei ya mwisho (TSh ${esc(p.unit || '')})</label><input id="pfaPrice" type="number" min="0" step="any" value="${p.price || ''}"></div>
            <div class="pf-fg"><label>Maelezo</label><textarea id="pfaNotes" rows="2"></textarea></div>
            <div class="pf-help">Baada ya kukubali, bidhaa itaonekana kwenye website (index.html) na itapatikana kwa oda.</div>`,
            collect() {
                const price = numVal('pfaPrice');
                if (!(price > 0)) throw new Error('Weka bei sahihi.');
                return { price, notes: val('pfaNotes').trim() || null };
            },
            async onConfirm(b) {
                await call('PUT', `/${f.id}/accept`, b);
                await done('✅ Bidhaa imekubaliwa na sasa iko sokoni.');
                if (typeof window.loadProductsForSales === 'function') { try { window.loadProductsForSales(); } catch (e) { /* kimya */ } }
            }
        });
    }

    // ---------------- SALES: return ----------------
    function openReturn(f) {
        openModal({
            title: `↩️ Rudisha kwa Procurement — ${esc(f.product && f.product.name)}`,
            confirmLabel: '↩️ Rudisha',
            confirmClass: 'pf-btn-warn',
            body: `<div class="pf-fg"><label>Sababu ya kurudisha *</label>
                   <textarea id="pfbReason" rows="3" placeholder="mf. Idadi haikulingana / ubora hafifu"></textarea></div>`,
            collect() {
                const r = val('pfbReason').trim();
                if (!r) throw new Error('Andika sababu ya kurudisha.');
                return { reason: r };
            },
            async onConfirm(b) {
                await call('PUT', `/${f.id}/return`, b);
                await done('↩️ Bidhaa imerudishwa kwa Procurement.');
            }
        });
    }

    // ---------------- cancel ----------------
    function openCancel(f) {
        const warn = f.stage === S.RETURNED
            ? '<div class="pf-note bad">⚠️ Bidhaa zilizopokelewa (' + nf(f.quantityReceived) + ') zitarekodiwa kama hasara (damaged stock).</div>' : '';
        openModal({
            title: `🗑️ Ghairi Mchakato — ${esc(f.product && f.product.name)}`,
            confirmLabel: '🗑️ Ghairi Mchakato',
            confirmClass: 'pf-btn-danger',
            body: `${warn}<div class="pf-fg"><label>Sababu *</label><textarea id="pfxReason" rows="3"></textarea></div>
                   <div class="pf-help">Kitendo hiki hakibadiliki.</div>`,
            collect() {
                const r = val('pfxReason').trim();
                if (!r) throw new Error('Andika sababu ya kughairi.');
                return { reason: r };
            },
            async onConfirm(b) {
                await call('PUT', `/${f.id}/cancel`, b);
                await done('🗑️ Mchakato umeghairiwa.');
            }
        });
    }

    // ---------------- detail + timeline ----------------
    async function detail(id) {
        let f;
        try { f = await call('GET', '/' + id); }
        catch (e) { toast(e.message, 'error'); return; }
        if (!f) return;
        const m = META[f.stage] || { label: f.stage };
        const p = f.product || {};
        openModal({
            wide: true, noFooter: false,
            title: `📜 ${esc(f.flowNo)} — ${esc(p.name)}`,
            body: `
            <div style="margin-bottom:10px"><span class="pf-pill" style="background:${m.bg};color:${m.color}">${m.icon || ''} ${esc(m.label)}</span></div>
            <div class="pf-metrics">
                <div class="pf-metric"><b>${nf(f.targetQty)}</b><span>Lengo</span></div>
                <div class="pf-metric"><b>${nf(f.quantityProduced)}</b><span>Zilizozalishwa</span></div>
                <div class="pf-metric"><b>${nf(f.quantityGood)}</b><span>Nzuri</span></div>
                <div class="pf-metric"><b>${nf(f.quantityDamaged)}</b><span>Zilizoharibika</span></div>
                <div class="pf-metric"><b>${nf(f.quantityReceived)}</b><span>Zilizopokelewa</span></div>
            </div>
            ${p.description ? `<div class="pf-note">${esc(p.description)}</div>` : ''}
            <h4 style="margin:14px 0 8px">Historia ya Mchakato</h4>
            <ul class="pf-tl">
            ${(f.history || []).map(h => `<li><b>${esc((META[h.toStage] || {}).label || h.toStage)}</b>
                <small>${esc(h.actorName || '')} (${esc(h.actorRole || '')}) • ${dt(h.createdAt)}</small>
                ${h.note ? `<div>${esc(h.note)}</div>` : ''}</li>`).join('') || '<li>Hakuna historia.</li>'}
            </ul>`
        });
    }

    // ------------------------------------------------------------
    // NAVIGATION
    // ------------------------------------------------------------
    function open(e, opts) {
        if (e && e.preventDefault) e.preventDefault();
        mount();
        document.querySelectorAll('.tab-content, .sub-tab-content').forEach(t => t.classList.remove('active'));
        $('#tab-product-flow').classList.add('active');
        document.querySelectorAll('.sidebar-nav a, .sidebar-submenu a').forEach(a => a.classList.remove('active'));
        if (e && e.target && e.target.closest) {
            const link = e.target.closest('a');
            if (link) link.classList.add('active');
        }
        if (opts && opts.search !== undefined) { state.search = opts.search; state.filter = 'all'; }
        else if (state.filter === 'mine' && !state.flows.length) state.filter = 'mine';
        load(false).then(() => {
            // kama hakuna kazi zangu, onyesha zinazoendelea
            if (state.filter === 'mine' && !state.flows.some(isMine) && state.flows.length) { state.filter = 'active'; render(); }
        });
        if (window.innerWidth <= 768 && typeof window.closeSidebar === 'function') { try { window.closeSidebar(); } catch (x) { /* kimya */ } }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        startPolling();
    }

    function focusProduct(name) { open(null, { search: name || '' }); }

    function startPolling() {
        if (state.timer) return;
        state.timer = setInterval(() => {
            if (document.hidden || state.busy) return;
            const tab = $('#tab-product-flow');
            if (tab && tab.classList.contains('active') && !$('#pfOverlay').classList.contains('show')) load(true);
            else refreshBadges();
        }, 60000);
    }

    function setFilter(f) { state.filter = f; render(); }
    function setSearch(v) {
        state.search = v;
        render();
        const el = $('#pfSearch');
        if (el) { el.focus(); el.setSelectionRange(v.length, v.length); }
    }

    // ------------------------------------------------------------
    // INIT
    // ------------------------------------------------------------
    function init() {
        mount();
        // Badge ya mwanzo (inasubiri Auth iwe tayari)
        setTimeout(refreshBadges, 1500);
        startPolling();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();

    // ------------------------------------------------------------
    // PUBLIC API
    // ------------------------------------------------------------
    window.ProductFlow = {
        open, openNew, reload: () => load(false), setFilter, setSearch, act, detail,
        focusProduct, refreshBadges, _addRow: addMatRow
    };
})();