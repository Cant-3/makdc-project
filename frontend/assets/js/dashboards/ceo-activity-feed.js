// ================================================================
// MAK DC INVESTMENT — CEO LIVE ACTIVITY FEED (v2)
// ================================================================
// Pakia faili hili BAADA ya ceo.js kwenye ceo-dashboard.html.
// Inabadilisha loadCompanyPulse() ya zamani na feed inayochukua
// shughuli za KILA mtumiaji wa kila idara kutoka /api/activity-feed.
// CEO anaweza ku-customize: kipindi, idara, mtumiaji, aina ya kitendo,
// kutafuta, auto-refresh, na kuexport CSV. Mipangilio inakumbukwa.
// ================================================================
(function () {
    'use strict';

    const PREF_KEY = 'ceoActivityFeedPrefs_v1';

    const ROLE_META = {
        Finance:     { color: '#10b981', icon: '💰' },
        Procurement: { color: '#f59e0b', icon: '🛒' },
        Engineer:    { color: '#3b82f6', icon: '🏭' },
        Sales:       { color: '#ec4899', icon: '🧾' },
        Manager:     { color: '#8b5cf6', icon: '📊' },
        CEO:         { color: '#0288D1', icon: '👔' },
        SuperAdmin:  { color: '#64748b', icon: '🛡️' },
        Guest:       { color: '#0ea5e9', icon: '🌐' },
        Unknown:     { color: '#94a3b8', icon: '👤' }
    };
    const ROLES = ['Finance', 'Procurement', 'Engineer', 'Sales', 'Manager', 'CEO', 'SuperAdmin', 'Guest'];
    const VERBS = [
        ['', 'All actions'], ['create', 'Created'], ['update', 'Updated'], ['delete', 'Deleted'],
        ['approve', 'Approved'], ['reject', 'Rejected'], ['login', 'Sign-ins'], ['other', 'Other']
    ];

    const DEFAULTS = {
        range: 'today', from: '', to: '', role: '', userId: '', verb: '',
        q: '', live: true, interval: 15, limit: 200
    };

    const state = {
        prefs: loadPrefs(), items: [], summary: null, users: [],
        seen: new Set(), timer: null, busy: false, mounted: false, lastLoaded: null
    };

    // ---------- helpers ----------
    function loadPrefs() {
        try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(PREF_KEY)) || {}) }; }
        catch (_) { return { ...DEFAULTS }; }
    }
    function savePrefs() {
        try { localStorage.setItem(PREF_KEY, JSON.stringify(state.prefs)); } catch (_) {}
    }
    function h(str) {
        return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function meta(role) { return ROLE_META[role] || ROLE_META.Unknown; }
    function ago(date) {
        const s = Math.max(0, Math.floor((Date.now() - new Date(date)) / 1000));
        if (s < 60) return s + 's ago';
        if (s < 3600) return Math.floor(s / 60) + 'm ago';
        if (s < 86400) return Math.floor(s / 3600) + 'h ago';
        return Math.floor(s / 86400) + 'd ago';
    }
    function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

    function rangeDates(p) {
        const now = new Date(), today = startOfDay(now), day = 86400000;
        switch (p.range) {
            case 'today':     return { from: today, to: null };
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

    // ---------- UI ----------
    function mount() {
        if (state.mounted) return;
        const list = document.getElementById('companyPulseFeed');
        const box = list && list.closest('.activity-feed-container');
        if (!box) return;
        const p = state.prefs;
        const sel = (id, opts, val) =>
            `<select id="${id}" style="padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;font-weight:600;background:#fff;">` +
            opts.map(([v, l]) => `<option value="${h(v)}" ${String(val) === String(v) ? 'selected' : ''}>${h(l)}</option>`).join('') +
            `</select>`;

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
                    <button id="apfRefresh" style="padding:6px 14px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">🔄 Refresh</button>
                    <button id="apfCsv" style="padding:6px 14px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">⬇ CSV</button>
                    <button id="apfReset" style="padding:6px 14px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">↺ Reset</button>
                </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                ${sel('apfRange', [['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['custom', 'Custom…']], p.range)}
                <span id="apfCustom" style="display:${p.range === 'custom' ? 'inline-flex' : 'none'};gap:6px;align-items:center;">
                    <input type="date" id="apfFrom" value="${h(p.from)}" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">
                    <span style="font-size:12px;color:#64748b;">to</span>
                    <input type="date" id="apfTo" value="${h(p.to)}" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">
                </span>
                ${sel('apfRole', [['', 'All departments'], ...ROLES.map(r => [r, r])], p.role)}
                <select id="apfUser" style="padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;font-weight:600;background:#fff;max-width:190px;"><option value="">All users</option></select>
                ${sel('apfVerb', VERBS, p.verb)}
                <input id="apfQ" type="search" placeholder="Search activity…" value="${h(p.q)}" style="flex:1;min-width:150px;padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">
            </div>
            <div id="apfSummary" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;"></div>`;

        const on = (id, ev, fn) => document.getElementById(id).addEventListener(ev, fn);
        const change = (key, id, after) => on(id, 'change', e => {
            state.prefs[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
            savePrefs(); if (after) after(); load(true);
        });
        change('range', 'apfRange', () => {
            document.getElementById('apfCustom').style.display = state.prefs.range === 'custom' ? 'inline-flex' : 'none';
        });
        change('from', 'apfFrom'); change('to', 'apfTo');
        change('role', 'apfRole', () => { state.prefs.userId = ''; fillUsers(); });
        change('userId', 'apfUser'); change('verb', 'apfVerb');
        on('apfLive', 'change', e => { state.prefs.live = e.target.checked; savePrefs(); schedule(); });
        on('apfInterval', 'change', e => { state.prefs.interval = +e.target.value; savePrefs(); schedule(); });
        let qTimer;
        on('apfQ', 'input', e => {
            state.prefs.q = e.target.value; savePrefs();
            clearTimeout(qTimer); qTimer = setTimeout(() => load(true), 350);
        });
        on('apfRefresh', 'click', () => load(true));
        on('apfCsv', 'click', exportCsv);
        on('apfReset', 'click', () => {
            state.prefs = { ...DEFAULTS }; savePrefs(); state.mounted = false; mount(); fillUsers(); load(true); schedule();
        });

        state.mounted = true;
        list.style.maxHeight = '620px';
        loadUsers();
    }

    async function loadUsers() {
        try {
            const users = await API.getUsers();
            state.users = Array.isArray(users) ? users : [];
        } catch (_) { state.users = []; }
        fillUsers();
    }

    function fillUsers() {
        const el = document.getElementById('apfUser');
        if (!el) return;
        const role = state.prefs.role;
        const list = state.users.filter(u => !role || u.role === role);
        el.innerHTML = '<option value="">All users</option>' + list.map(u =>
            `<option value="${u.id}" ${String(state.prefs.userId) === String(u.id) ? 'selected' : ''}>${h(u.fullName)} (${h(u.role)})</option>`
        ).join('');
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
        if (showSpinner && !state.items.length) {
            list.innerHTML = '<div style="text-align:center;padding:30px;color:#94a3b8;">⏳ Loading activity…</div>';
        }
        try {
            const data = await API.getActivityFeed(buildParams());
            if (!data) return;
            const firstLoad = state.seen.size === 0;
            state.items = data.items || [];
            state.summary = data.summary || null;
            state.truncated = !!data.truncated;
            state.lastLoaded = new Date();
            render(firstLoad);
            state.items.forEach(i => state.seen.add(i.id));
        } catch (err) {
            console.error('Activity feed error:', err);
            list.innerHTML = `<div style="color:#dc2626;text-align:center;padding:20px;">❌ ${h(err.message)}</div>`;
        } finally {
            state.busy = false;
        }
    }

    // ---------- render ----------
    function render(firstLoad) {
        const list = document.getElementById('companyPulseFeed');
        if (!list) return;

        // Muhtasari / chips
        const s = state.summary || { total: 0, activeUsers: 0, byRole: {} };
        const chip = (label, count, role, color) => {
            const active = state.prefs.role === role;
            return `<button data-role="${h(role)}" style="border:1.5px solid ${color};background:${active ? color : '#fff'};color:${active ? '#fff' : color};padding:4px 11px;border-radius:20px;font-size:11px;font-weight:800;cursor:pointer;">${label} · ${count}</button>`;
        };
        const sum = document.getElementById('apfSummary');
        if (sum) {
            sum.innerHTML =
                chip('All', s.total, '', '#0f1f3d') +
                ROLES.filter(r => s.byRole[r]).map(r => chip(meta(r).icon + ' ' + r, s.byRole[r], r, meta(r).color)).join('') +
                `<span style="font-size:11px;color:#64748b;font-weight:600;align-self:center;margin-left:auto;">${s.activeUsers} active user(s)${state.truncated ? ' · showing latest only' : ''}</span>`;
            sum.querySelectorAll('button[data-role]').forEach(b => b.addEventListener('click', () => {
                state.prefs.role = b.dataset.role; state.prefs.userId = ''; savePrefs();
                const rs = document.getElementById('apfRole'); if (rs) rs.value = state.prefs.role;
                fillUsers(); load(true);
            }));
        }

        if (!state.items.length) {
            list.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">📭 No activity found for these filters.</div>';
            return;
        }

        list.innerHTML = state.items.map(i => {
            const m = meta(i.role);
            const isNew = !firstLoad && !state.seen.has(i.id);
            const t = new Date(i.time);
            const detail = i.meta ? h(JSON.stringify(i.meta, null, 2)) : '';
            return `
            <div class="activity-item" data-id="${i.id}" style="cursor:pointer;${isNew ? 'background:#fffbeb;' : ''}${i.success ? '' : 'border-left:3px solid #dc2626;'}">
                <div class="activity-icon" style="background:${m.color}20;color:${m.color};">${m.icon}</div>
                <div class="activity-content">
                    <div class="activity-text">
                        <strong>${h(i.userName)}</strong>
                        <span style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:10px;background:${m.color}20;color:${m.color};margin:0 4px;">${h(i.role)}</span>
                        ${h(i.text)}
                    </div>
                    <div class="activity-time">${t.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} ${t.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · ${ago(t)} · ${h(i.department)}</div>
                    <pre class="apf-detail" style="display:none;margin:8px 0 0;padding:8px;background:#f1f5f9;border-radius:6px;font-size:11px;white-space:pre-wrap;">IP: ${h(i.ip || '—')}\n${detail}</pre>
                </div>
            </div>`;
        }).join('');

        list.querySelectorAll('.activity-item').forEach(row => row.addEventListener('click', () => {
            const d = row.querySelector('.apf-detail');
            d.style.display = d.style.display === 'none' ? 'block' : 'none';
        }));
    }

    function exportCsv() {
        if (!state.items.length) return;
        const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const rows = [['Time', 'User', 'Role', 'Department', 'Activity', 'Module', 'Record', 'IP']]
            .concat(state.items.map(i => [new Date(i.time).toLocaleString('en-GB'), i.userName, i.role, i.department, i.text, i.module, i.entityId, i.ip]));
        const blob = new Blob(['\ufeff' + rows.map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `activity-feed-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }

    // ---------- live polling ----------
    function tabActive() {
        const t = document.getElementById('tab-company-pulse');
        return !!t && t.classList.contains('active');
    }
    function schedule() {
        clearInterval(state.timer);
        const dot = document.getElementById('apfLiveDot');
        if (!state.prefs.live) {
            if (dot) { dot.textContent = '● paused'; dot.style.color = '#94a3b8'; }
            return;
        }
        if (dot) { dot.textContent = '● live'; dot.style.color = '#16a34a'; }
        state.timer = setInterval(() => {
            if (!document.hidden && tabActive()) load(false);
        }, Math.max(5, state.prefs.interval) * 1000);
    }

    // ---------- kadi za juu (Production / Finance / Procurement / Staff) ----------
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
            set('pulseFinStatus', (payments || []).filter(p => p.status === 'pending-ceo').length);
            set('pulseProcStatus', (requests || []).filter(r => r.status === 'pending-ceo').length);
            set('pulseProdStatus', (batches || []).filter(b => new Date(b.productionDate) >= today).length + ' batch(es)');
            set('pulseHRStatus', (employees || []).filter(e => e.status === 'Active').length);
        } catch (e) { console.error('Pulse cards error:', e); }
    }

    // ---------- BADILISHA function ya zamani ----------
    window.loadCompanyPulse = async function () {
        mount();
        schedule();
        loadCards();
        await load(true);
    };
})();