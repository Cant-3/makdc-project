// ================================================================
// MAK DC INVESTMENT — CEO LIVE ACTIVITY FEED (v2)
// ================================================================
// Pakia BAADA ya ceo.js. Inabadilisha loadCompanyPulse().
// Mitazamo mitatu:
//   📋 Timeline      — kila kitendo kwa mfuatano wa muda
//   🏢 By department — kila idara: nani amefanya nini (au hajafanya kitu)
//   👤 By person     — kila mfanyakazi na vitendo vyake
// Kila kitendo kinaonyesha: nani, nini, kipi hasa (mf. order ya mteja gani),
// kiasi, hali, sababu iliyoandikwa, na fields zilizobadilishwa.
// ================================================================
(function () {
    'use strict';

    const PREF_KEY = 'ceoActivityFeedPrefs_v2';

    const ROLE_META = {
        Sales:       { color: '#ec4899', icon: '🧾' },
        Procurement: { color: '#f59e0b', icon: '🛒' },
        Finance:     { color: '#10b981', icon: '💰' },
        Engineer:    { color: '#3b82f6', icon: '🏭' },
        Manager:     { color: '#8b5cf6', icon: '📊' },
        CEO:         { color: '#0288D1', icon: '👔' },
        SuperAdmin:  { color: '#64748b', icon: '🛡️' },
        Guest:       { color: '#0ea5e9', icon: '🌐' },
        Unknown:     { color: '#94a3b8', icon: '👤' }
    };
    const ROLES = ['Sales', 'Procurement', 'Finance', 'Engineer', 'Manager', 'CEO', 'SuperAdmin', 'Guest'];
    const CORE_DEPTS = ['Sales', 'Procurement', 'Finance', 'Engineer', 'Manager']; // zinaonyeshwa hata zikiwa tupu
    const DEPT_NAME = {
        Sales: 'Sales', Procurement: 'Procurement', Finance: 'Finance', Engineer: 'Engineering / Production',
        Manager: 'Management', CEO: 'Executive', SuperAdmin: 'Administration', Guest: 'Customers / Public'
    };
    const MODULE_ICON = {
        orders: '🧾', payments: '💳', accounts: '🏦', 'company-payments': '💰', procurement: '🛒',
        production: '🏭', 'product-flow': '🔄', products: '📦', payrolls: '👥', 'fund-transfers': '🔁',
        transactions: '💱', budgets: '📒', tenders: '📑', assets: '🏗️', 'manager-reports': '📝',
        reports: '📝', kpis: '🎯', 'strategic-plans': '🧭', 'business-plans': '📈',
        'marketing-plans': '📣', 'market-research': '🔎', employees: '🧑‍💼', users: '🔐',
        messages: '✉️', content: '🌐', leadership: '🌐', hero: '🌐', news: '🌐', projects: '🌐',
        testimonials: '🌐', stats: '🌐', auth: '🔑'
    };
    const VERBS = [
        ['', 'All actions'], ['create', 'Created'], ['update', 'Updated'], ['delete', 'Deleted'],
        ['approve', 'Approved'], ['reject', 'Rejected'], ['other', 'Other'], ['login', 'Sign-ins only']
    ];
    const DEFAULTS = {
        view: 'timeline', range: 'today', from: '', to: '', role: '', userId: '', verb: '',
        q: '', live: true, interval: 15, limit: 300
    };

    const state = {
        prefs: loadPrefs(), items: [], summary: null, users: [], seen: new Set(),
        timer: null, busy: false, mounted: false, truncated: false
    };

    // ---------- helpers ----------
    function loadPrefs() {
        try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(PREF_KEY)) || {}) }; }
        catch (_) { return { ...DEFAULTS }; }
    }
    function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(state.prefs)); } catch (_) {} }
    function h(v) {
        return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    const meta = r => ROLE_META[r] || ROLE_META.Unknown;
    function ago(date) {
        const s = Math.max(0, Math.floor((Date.now() - new Date(date)) / 1000));
        if (s < 60) return s + 's ago';
        if (s < 3600) return Math.floor(s / 60) + 'm ago';
        if (s < 86400) return Math.floor(s / 3600) + 'h ago';
        return Math.floor(s / 86400) + 'd ago';
    }
    function when(date) {
        const t = new Date(date);
        return t.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ' ' +
            t.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    }
    const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

    function rangeDates(p) {
        const today = startOfDay(new Date()), day = 86400000;
        switch (p.range) {
            case 'yesterday': return { from: new Date(today - day), to: new Date(today - 1) };
            case '7d':        return { from: new Date(today - 6 * day), to: null };
            case '30d':       return { from: new Date(today - 29 * day), to: null };
            case 'custom': {
                const f = p.from ? new Date(p.from + 'T00:00:00') : new Date(today - day);
                const t = p.to ? new Date(p.to + 'T23:59:59.999') : null;
                return { from: f, to: t };
            }
            default:          return { from: today, to: null };
        }
    }

    // ---------- UI shell ----------
    function mount() {
        if (state.mounted) return;
        const list = document.getElementById('companyPulseFeed');
        const box = list && list.closest('.activity-feed-container');
        if (!box) return;
        const p = state.prefs;
        const sel = (id, opts, val) =>
            `<select id="${id}" style="padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;font-weight:600;background:#fff;">` +
            opts.map(([v, l]) => `<option value="${h(v)}" ${String(val) === String(v) ? 'selected' : ''}>${h(l)}</option>`).join('') + `</select>`;
        const btn = 'padding:6px 14px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;';

        const header = box.querySelector('.activity-feed-header');
        header.style.cssText = 'display:block;padding:14px 20px;';
        header.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
                <h3 style="margin:0;">🔔 Live Activity Feed <span id="apfLiveDot" style="font-size:11px;font-weight:800;color:#94a3b8;margin-left:8px;">● paused</span></h3>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                    <label style="font-size:12px;font-weight:700;color:#475569;display:flex;align-items:center;gap:5px;cursor:pointer;">
                        <input type="checkbox" id="apfLive" ${p.live ? 'checked' : ''}> Auto-refresh
                    </label>
                    ${sel('apfInterval', [[10, '10s'], [15, '15s'], [30, '30s'], [60, '60s']], p.interval)}
                    <button id="apfRefresh" style="${btn}">🔄 Refresh</button>
                    <button id="apfCsv" style="${btn}">⬇ CSV</button>
                    <button id="apfReset" style="${btn}">↺ Reset</button>
                </div>
            </div>
            <div id="apfViews" style="display:flex;gap:6px;margin-bottom:12px;"></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                ${sel('apfRange', [['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['custom', 'Custom…']], p.range)}
                <span id="apfCustom" style="display:${p.range === 'custom' ? 'inline-flex' : 'none'};gap:6px;align-items:center;">
                    <input type="date" id="apfFrom" value="${h(p.from)}" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">
                    <span style="font-size:12px;color:#64748b;">to</span>
                    <input type="date" id="apfTo" value="${h(p.to)}" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">
                </span>
                ${sel('apfRole', [['', 'All departments'], ...ROLES.map(r => [r, DEPT_NAME[r]])], p.role)}
                <select id="apfUser" style="padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;font-weight:600;background:#fff;max-width:190px;"><option value="">All users</option></select>
                ${sel('apfVerb', VERBS, p.verb)}
                <input id="apfQ" type="search" placeholder="Search name, order no., customer, vendor…" value="${h(p.q)}" style="flex:1;min-width:170px;padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">
            </div>
            <div id="apfSummary" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;"></div>`;

        const on = (id, ev, fn) => document.getElementById(id).addEventListener(ev, fn);
        const change = (key, id, after) => on(id, 'change', e => {
            state.prefs[key] = e.target.value; savePrefs(); if (after) after(); load(true);
        });
        change('range', 'apfRange', () => { document.getElementById('apfCustom').style.display = state.prefs.range === 'custom' ? 'inline-flex' : 'none'; });
        change('from', 'apfFrom'); change('to', 'apfTo');
        change('role', 'apfRole', () => { state.prefs.userId = ''; fillUsers(); });
        change('userId', 'apfUser'); change('verb', 'apfVerb');
        on('apfLive', 'change', e => { state.prefs.live = e.target.checked; savePrefs(); schedule(); });
        on('apfInterval', 'change', e => { state.prefs.interval = +e.target.value; savePrefs(); schedule(); });
        let qTimer;
        on('apfQ', 'input', e => { state.prefs.q = e.target.value; savePrefs(); clearTimeout(qTimer); qTimer = setTimeout(() => load(true), 350); });
        on('apfRefresh', 'click', () => load(true));
        on('apfCsv', 'click', exportCsv);
        on('apfReset', 'click', () => { state.prefs = { ...DEFAULTS }; savePrefs(); state.mounted = false; mount(); fillUsers(); load(true); schedule(); });

        state.mounted = true;
        list.style.maxHeight = '680px';
        renderViewButtons();
        loadUsers();
    }

    function renderViewButtons() {
        const el = document.getElementById('apfViews');
        if (!el) return;
        const views = [['timeline', '📋 Timeline'], ['departments', '🏢 By department'], ['people', '👤 By person']];
        el.innerHTML = views.map(([v, l]) => {
            const a = state.prefs.view === v;
            return `<button data-view="${v}" style="padding:7px 16px;border-radius:8px;font-size:12px;font-weight:800;cursor:pointer;border:1.5px solid #0f1f3d;background:${a ? '#0f1f3d' : '#fff'};color:${a ? '#fff' : '#0f1f3d'};">${l}</button>`;
        }).join('');
        el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
            state.prefs.view = b.dataset.view; savePrefs(); renderViewButtons(); render(false);
        }));
    }

    async function loadUsers() {
        try { const u = await API.getUsers(); state.users = Array.isArray(u) ? u : []; } catch (_) { state.users = []; }
        fillUsers();
        if (state.items.length) render(false);
    }
    function fillUsers() {
        const el = document.getElementById('apfUser');
        if (!el) return;
        const role = state.prefs.role;
        el.innerHTML = '<option value="">All users</option>' + state.users.filter(u => !role || u.role === role).map(u =>
            `<option value="${u.id}" ${String(state.prefs.userId) === String(u.id) ? 'selected' : ''}>${h(u.fullName)} (${h(u.role)})</option>`).join('');
    }

    // ---------- data ----------
    function buildParams() {
        const p = state.prefs, r = rangeDates(p), q = {};
        q.from = r.from.toISOString();
        if (r.to) q.to = r.to.toISOString();
        if (p.role) q.role = p.role;
        if (p.userId) q.userId = p.userId;
        if (p.verb) q.verb = p.verb;
        if (p.q && p.q.trim()) q.q = p.q.trim();
        q.limit = p.limit;
        return q;
    }
    async function load(showSpinner) {
        const list = document.getElementById('companyPulseFeed');
        if (!list || state.busy) return;
        state.busy = true;
        if (showSpinner && !state.items.length) list.innerHTML = '<div style="text-align:center;padding:30px;color:#94a3b8;">⏳ Loading activity…</div>';
        try {
            const data = await API.getActivityFeed(buildParams());
            if (!data) return;
            const firstLoad = state.seen.size === 0;
            state.items = data.items || [];
            state.summary = data.summary || null;
            state.truncated = !!data.truncated;
            render(firstLoad);
            state.items.forEach(i => state.seen.add(i.id));
        } catch (err) {
            console.error('Activity feed error:', err);
            list.innerHTML = `<div style="color:#dc2626;text-align:center;padding:20px;">❌ ${h(err.message)}</div>`;
        } finally { state.busy = false; }
    }

    // ---------- rendering ----------
    function itemHtml(i, isNew, showWho = true) {
        const m = meta(i.role);
        const icon = MODULE_ICON[i.module] || m.icon;
        const facts = (i.facts || []).map(f =>
            `<span style="display:inline-block;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:6px;padding:2px 8px;font-size:11px;margin:4px 6px 0 0;"><span style="color:#64748b;">${h(f.label)}:</span> <strong style="color:#0f1f3d;">${h(f.value)}</strong></span>`).join('');
        const note = i.note
            ? `<div style="margin-top:6px;padding:6px 10px;border-left:3px solid #f59e0b;background:#fffbeb;border-radius:4px;font-size:12px;color:#78350f;">💬 ${h(i.note)}</div>` : '';
        const changed = i.changed && i.changed.length
            ? `<div style="margin-top:5px;font-size:11px;color:#64748b;">✏️ Changed: ${h(i.changed.join(', '))}</div>` : '';
        const countBadge = i.count > 1
            ? `<span style="font-size:10px;font-weight:800;background:#0f1f3d;color:#fff;border-radius:10px;padding:1px 7px;margin-left:6px;">×${i.count}</span>` : '';
        const who = showWho
            ? `<strong>${h(i.userName)}</strong> <span style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:10px;background:${m.color}20;color:${m.color};margin:0 5px;">${h(i.role)}</span>` : '';
        return `
        <div class="activity-item" data-id="${i.id}" style="cursor:pointer;${isNew ? 'background:#fffbeb;' : ''}${i.success ? '' : 'border-left:3px solid #dc2626;'}">
            <div class="activity-icon" style="background:${m.color}20;color:${m.color};">${icon}</div>
            <div class="activity-content">
                <div class="activity-text">${who}${h(i.action)}${countBadge}</div>
                ${i.subject ? `<div style="font-size:13px;font-weight:800;color:#0f1f3d;margin-top:3px;">${h(i.subject)}</div>` : ''}
                ${facts ? `<div>${facts}</div>` : ''}
                ${note}${changed}
                <div class="activity-time">${when(i.time)} · ${ago(i.time)}</div>
                <pre class="apf-detail" style="display:none;margin:8px 0 0;padding:8px;background:#f1f5f9;border-radius:6px;font-size:11px;white-space:pre-wrap;">IP: ${h(i.ip || '—')}\n${h(JSON.stringify(i.meta || {}, null, 2))}</pre>
            </div>
        </div>`;
    }

    function groupBy(arr, keyFn) {
        const map = new Map();
        arr.forEach(x => { const k = keyFn(x); (map.get(k) || map.set(k, []).get(k)).push(x); });
        return map;
    }
    const sumCount = arr => arr.reduce((n, i) => n + (i.count || 1), 0);

    function userBlock(name, role, items, open, isNewFn) {
        const m = meta(role);
        const visible = items.slice(0, 8), rest = items.slice(8);
        return `
        <details ${open ? 'open' : ''} style="border-bottom:1px solid #f1f5f9;">
            <summary style="cursor:pointer;padding:10px 20px;display:flex;align-items:center;gap:10px;list-style:none;">
                <span style="width:30px;height:30px;border-radius:50%;background:${m.color}20;color:${m.color};display:inline-flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;">${h((name || '?').charAt(0).toUpperCase())}</span>
                <span style="font-weight:800;font-size:13px;color:#0f1f3d;">${h(name)}</span>
                <span style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:10px;background:${m.color}20;color:${m.color};">${h(role)}</span>
                <span style="margin-left:auto;font-size:12px;font-weight:700;color:${items.length ? '#16a34a' : '#94a3b8'};">${items.length ? sumCount(items) + ' action(s)' : 'No activity'}</span>
            </summary>
            ${items.length ? `<div>${visible.map(i => itemHtml(i, isNewFn(i), false)).join('')}${rest.length ? `<details><summary style="cursor:pointer;padding:8px 20px 12px 60px;font-size:12px;font-weight:700;color:#0288D1;">Show ${rest.length} more…</summary>${rest.map(i => itemHtml(i, false, false)).join('')}</details>` : ''}</div>` : ''}
        </details>`;
    }

    function render(firstLoad) {
        const list = document.getElementById('companyPulseFeed');
        if (!list) return;
        const isNewFn = i => !firstLoad && !state.seen.has(i.id);

        // ---- chips ----
        const s = state.summary || { total: 0, activeUsers: 0, byRole: {} };
        const chip = (label, count, role, color) => {
            const active = state.prefs.role === role;
            return `<button data-role="${h(role)}" style="border:1.5px solid ${color};background:${active ? color : '#fff'};color:${active ? '#fff' : color};padding:4px 11px;border-radius:20px;font-size:11px;font-weight:800;cursor:pointer;">${label} · ${count}</button>`;
        };
        const sum = document.getElementById('apfSummary');
        if (sum) {
            sum.innerHTML = chip('All', s.total, '', '#0f1f3d') +
                ROLES.filter(r => s.byRole[r]).map(r => chip(meta(r).icon + ' ' + DEPT_NAME[r], s.byRole[r], r, meta(r).color)).join('') +
                `<span style="font-size:11px;color:#64748b;font-weight:600;align-self:center;margin-left:auto;">${s.activeUsers} active staff${state.truncated ? ' · latest only' : ''}</span>`;
            sum.querySelectorAll('button[data-role]').forEach(b => b.addEventListener('click', () => {
                state.prefs.role = b.dataset.role; state.prefs.userId = ''; savePrefs();
                const rs = document.getElementById('apfRole'); if (rs) rs.value = state.prefs.role;
                fillUsers(); load(true);
            }));
        }

        const view = state.prefs.view;
        const items = state.items;
        let html = '';

        if (view === 'timeline') {
            html = items.length ? items.map(i => itemHtml(i, isNewFn(i))).join('')
                : '<div style="text-align:center;padding:40px;color:#94a3b8;">📭 No activity found for these filters.</div>';

        } else if (view === 'departments') {
            const byRole = groupBy(items, i => i.role);
            const order = ROLES.filter(r => CORE_DEPTS.includes(r) || byRole.has(r));
            html = order.map(role => {
                const its = byRole.get(role) || [];
                const m = meta(role);
                const byUser = groupBy(its, i => i.userId ?? 'guest');
                const people = [...byUser.values()].sort((a, b) => sumCount(b) - sumCount(a));
                return `
                <details open style="border-bottom:2px solid #e2e8f0;">
                    <summary style="cursor:pointer;padding:14px 20px;background:${m.color}10;display:flex;align-items:center;gap:10px;list-style:none;">
                        <span style="font-size:20px;">${m.icon}</span>
                        <span style="font-size:14px;font-weight:900;color:#0f1f3d;">${h(DEPT_NAME[role])}</span>
                        <span style="margin-left:auto;font-size:12px;font-weight:800;color:${its.length ? m.color : '#94a3b8'};">${its.length ? `${sumCount(its)} action(s) · ${people.length} person(s)` : '— No activity in this period'}</span>
                    </summary>
                    ${people.map(g => userBlock(g[0].userName, role, g, true, isNewFn)).join('')}
                </details>`;
            }).join('') || '<div style="text-align:center;padding:40px;color:#94a3b8;">📭 No activity found.</div>';

        } else { // people
            const byUser = groupBy(items, i => i.userId ?? 'guest');
            const staff = state.users
                .filter(u => (!state.prefs.role || u.role === state.prefs.role) && (!state.prefs.userId || String(u.id) === String(state.prefs.userId)))
                .filter(u => u.status ? u.status === 'Active' : true)
                .map(u => ({ name: u.fullName, role: u.role, items: byUser.get(u.id) || [] }));
            const knownIds = new Set(state.users.map(u => u.id));
            [...byUser.entries()].forEach(([k, arr]) => {
                if (k === 'guest' || !knownIds.has(k)) staff.push({ name: arr[0].userName, role: arr[0].role, items: arr });
            });
            staff.sort((a, b) => sumCount(b.items) - sumCount(a.items) || a.name.localeCompare(b.name));
            html = staff.map(p => userBlock(p.name, p.role, p.items, p.items.length > 0 && staff.length <= 6, isNewFn)).join('')
                || '<div style="text-align:center;padding:40px;color:#94a3b8;">📭 No staff found.</div>';
        }

        list.innerHTML = html;
        list.querySelectorAll('.activity-item').forEach(row => row.addEventListener('click', e => {
            e.stopPropagation();
            const d = row.querySelector('.apf-detail');
            d.style.display = d.style.display === 'none' ? 'block' : 'none';
        }));
    }

    function exportCsv() {
        if (!state.items.length) return;
        const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const rows = [['Time', 'User', 'Role', 'Department', 'Action', 'Record', 'Details', 'Note', 'Times', 'IP']]
            .concat(state.items.map(i => [new Date(i.time).toLocaleString('en-GB'), i.userName, i.role, i.department, i.action, i.subject,
                (i.facts || []).map(f => `${f.label}: ${f.value}`).join(' | '), i.note, i.count, i.ip]));
        const blob = new Blob(['\ufeff' + rows.map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `activity-feed-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }

    // ---------- live ----------
    const tabActive = () => { const t = document.getElementById('tab-company-pulse'); return !!t && t.classList.contains('active'); };
    function schedule() {
        clearInterval(state.timer);
        const dot = document.getElementById('apfLiveDot');
        if (!state.prefs.live) { if (dot) { dot.textContent = '● paused'; dot.style.color = '#94a3b8'; } return; }
        if (dot) { dot.textContent = '● live'; dot.style.color = '#16a34a'; }
        state.timer = setInterval(() => { if (!document.hidden && tabActive()) load(false); }, Math.max(5, state.prefs.interval) * 1000);
    }

    // ---------- kadi za juu ----------
    async function loadCards() {
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        try {
            const [payments, requests, batches, employees] = await Promise.all([
                API.getCompanyPayments().catch(() => []),
                API.getProcurementRequests('/all').catch(() => []),
                API.getProductionBatches({ limit: 100 }).catch(() => []),
                API.getEmployees().catch(() => [])
            ]);
            const today = startOfDay(new Date());
            const ok = a => (Array.isArray(a) ? a : []);
            set('pulseFinStatus', ok(payments).filter(p => p.status === 'pending-ceo').length);
            set('pulseProcStatus', ok(requests).filter(r => r.status === 'pending-ceo').length);
            set('pulseProdStatus', ok(batches).filter(b => new Date(b.productionDate) >= today).length + ' batch(es)');
            set('pulseHRStatus', ok(employees).filter(e => String(e.status || '').toLowerCase() === 'active').length);
        } catch (e) { console.error('Pulse cards error:', e); }
    }

    window.loadCompanyPulse = async function () {
        mount(); schedule(); loadCards(); await load(true);
    };
})();