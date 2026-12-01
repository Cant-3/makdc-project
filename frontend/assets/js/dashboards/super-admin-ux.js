/* ================================================================
   MAK DC — SUPER ADMIN UX LAYER
   Pakia BAADA ya assets/js/dashboards/super-admin.js
   Inafanya:
   1. Loading indicator (top bar + spinner kwenye button) kwa kila action
   2. Zuio la double-click (kwa action na kwa button zote)
   3. Success dialog nzuri kwenye kila action iliyofanikiwa
   4. Confirm dialog ya kisasa badala ya confirm() ya browser
   5. Cache ya API (kufungua modal/tab kwa kasi) + invalidation baada ya mabadiliko
   6. Marekebisho ya bugs (Mail Center, About Us DOM)
   ================================================================ */
(function () {
    'use strict';

    const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ============================================================
    // 1. PROGRESS BAR
    // ============================================================
    const Prog = {
        n: 0, el: null,
        start() {
            if (!this.el) { this.el = document.createElement('div'); this.el.id = 'uxProgress'; document.body.appendChild(this.el); }
            this.n++; this.el.classList.add('on');
        },
        done() { this.n = Math.max(0, this.n - 1); if (!this.n && this.el) this.el.classList.remove('on'); }
    };

    // ============================================================
    // 2. DIALOGS
    // ============================================================
    const TYPES = {
        success: { cls: 'ux-t-success', title: 'Imefanikiwa!', svg: '<circle class="ux-c" cx="26" cy="26" r="24"/><path class="ux-p" d="M15 27l8 8 15-17"/>' },
        error:   { cls: 'ux-t-error',   title: 'Imeshindikana', svg: '<circle class="ux-c" cx="26" cy="26" r="24"/><path class="ux-p" d="M18 18l16 16M34 18L18 34"/>' },
        warning: { cls: 'ux-t-warning', title: 'Tahadhari', em: '⚠️' },
        info:    { cls: 'ux-t-info',    title: 'Taarifa', em: '💡' },
        danger:  { cls: 'ux-t-danger',  title: 'Una uhakika?', em: '🗑️' },
        logout:  { cls: 'ux-t-logout',  title: 'Toka kwenye mfumo?', em: '🔌' }
    };
    let current = null;
    let lastSuccessAt = 0;

    function burst() {
        const colors = ['#d4af37', '#0288D1', '#22c55e', '#f3d15e', '#4FC3F7'];
        let out = '';
        for (let i = 0; i < 16; i++) {
            out += `<i style="--a:${i * 22.5}deg;--d:${70 + Math.random() * 45}px;--bc:${colors[i % colors.length]}"></i>`;
        }
        return `<div class="ux-burst">${out}</div>`;
    }

    function open(o) {
        const T = TYPES[o.type] || TYPES.info;
        return new Promise(resolve => {
            if (current) current.__close(false, true);
            const el = document.createElement('div');
            el.className = 'ux-ov';
            const icon = T.svg ? `<svg viewBox="0 0 52 52">${T.svg}</svg>` : `<span class="ux-em">${T.em}</span>`;
            el.innerHTML = `
                <div class="ux-dlg ${T.cls}" role="dialog" aria-modal="true">
                    ${o.type === 'success' ? burst() : ''}
                    <div class="ux-ring">${icon}</div>
                    <h3>${h(o.title || T.title)}</h3>
                    <p>${h(o.message || '')}</p>
                    ${o.chip ? `<div class="ux-chip">${h(o.chip)}</div>` : ''}
                    <div class="ux-actions">
                        ${o.cancel ? `<button class="ux-b sec" data-r="0">${h(o.cancel)}</button>` : ''}
                        <button class="ux-b pri" data-r="1">${h(o.ok || 'Sawa')}</button>
                    </div>
                    ${o.auto ? `<div class="ux-bar"><i style="animation-duration:${o.auto}ms"></i></div>` : ''}
                </div>`;
            document.body.appendChild(el);
            void el.offsetWidth;
            el.classList.add('in');

            let timer;
            const key = e => {
                if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); el.__close(false); }
                else if (e.key === 'Enter' && o.cancel) { e.stopPropagation(); e.preventDefault(); el.__close(true); }
            };
            el.__close = (v, fast) => {
                if (el.__done) return;
                el.__done = true;
                clearTimeout(timer);
                document.removeEventListener('keydown', key, true);
                if (current === el) current = null;
                if (fast) el.remove();
                else { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 260); }
                resolve(v);
            };
            el.addEventListener('click', e => {
                const b = e.target.closest('[data-r]');
                if (b) el.__close(b.dataset.r === '1');
                else if (e.target === el) el.__close(false);
            });
            document.addEventListener('keydown', key, true);
            if (o.auto) timer = setTimeout(() => el.__close(true), o.auto);
            current = el;
            setTimeout(() => el.querySelector('.ux-b.pri')?.focus({ preventScroll: true }), 60);
        });
    }

    function successTitle(m) {
        if (/delet|remov|futw/i.test(m)) return 'Imefutwa!';
        if (/sent|reply|imetumwa/i.test(m)) return 'Imetumwa!';
        if (/creat|added|imeongezwa|imported/i.test(m)) return 'Imeundwa!';
        if (/updat|saved|imehifadhiwa|changed/i.test(m)) return 'Imehifadhiwa!';
        return 'Imefanikiwa!';
    }

    const UX = {
        _btn: null,
        open,
        success(message, title) {
            lastSuccessAt = Date.now();
            return open({ type: 'success', title: title || successTitle(message || ''), message, auto: 2600, ok: 'Sawa' });
        },
        error(message, title) { return open({ type: 'error', title, message, ok: 'Funga' }); },
        confirm(o) { return open({ type: 'danger', cancel: 'Ghairi', ok: 'Ndiyo, endelea', ...o }); }
    };
    window.UX = UX;

    // ---- Route every success toast into the success dialog ----
    const cleanMsg = m => String(m || '').replace(/^[\s\p{Extended_Pictographic}\u2713\u2714\uFE0F\u200d]+/u, '').trim() || 'Imekamilika';
    try {
        if (window.Toast && typeof Toast.success === 'function') Toast.success = m => { UX.success(cleanMsg(m)); };
    } catch (_) {}
    if (typeof window.showToast === 'function') {
        const origToast = window.showToast;
        window.showToast = function (m, type, ...r) {
            if (type === 'success') { UX.success(cleanMsg(m)); return; }
            return origToast.call(this, m, type, ...r);
        };
    }

    // ============================================================
    // 3. DOUBLE-CLICK GUARD + LAST CLICKED BUTTON TRACKING
    // ============================================================
    let last = { b: null, t: 0 };
    document.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (b && b.closest('.ux-ov')) return;
        if (b) {
            if (b.classList.contains('ux-busy') || b.disabled) { e.preventDefault(); e.stopImmediatePropagation(); return; }
            const t = Date.now();
            if (b._uxT && t - b._uxT < 450 && !b.matches('.modal-close,.mc-close')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
            b._uxT = t;
        }
        last = { b: b || null, t: Date.now() };
    }, true);
    const lastBtn = () => (last.b && Date.now() - last.t < 1500 && document.contains(last.b)) ? last.b : null;

    // ============================================================
    // 4. ACTION WRAPPERS
    // ============================================================
    const busy = new Set();
    const keyOf = a => a.map(x => (x && typeof x === 'object') ? 'o' : String(x)).join(',');

    function makeGuard(name, orig, cooldown) {
        return function (...a) {
            const key = name + '|' + keyOf(a);
            if (busy.has(key)) return;
            busy.add(key);
            const started = Date.now();
            const btn = UX._btn || lastBtn(); UX._btn = null;
            if (btn) btn.classList.add('ux-busy');
            Prog.start();
            const release = () => {
                // baada ya mafanikio, shikilia lock hadi modal ifungwe (inazuia double-submit)
                const extra = (lastSuccessAt >= started) ? cooldown : 0;
                setTimeout(() => { busy.delete(key); if (btn) btn.classList.remove('ux-busy'); }, extra);
                Prog.done();
            };
            let r;
            try { r = orig.apply(this, a); } catch (e) { release(); throw e; }
            return Promise.resolve(r).then(v => { release(); return v; }, e => { release(); throw e; });
        };
    }

    function guard(name, cooldown = 0) {
        const orig = window[name];
        if (typeof orig !== 'function' || orig.__ux) return;
        const w = makeGuard(name, orig, cooldown);
        w.__ux = true;
        window[name] = w;
    }

    // Functions that call confirm(): intercept the message, show the modern dialog, then run for real
    function confirmable(name, cooldown = 1400) {
        const orig = window[name];
        if (typeof orig !== 'function' || orig.__ux) return;
        const guarded = makeGuard(name, orig, cooldown);
        let asking = false;
        const w = async function (...a) {
            if (asking) return;
            const btn = lastBtn();
            const real = window.confirm;
            let msg = null;
            window.confirm = m => { msg = m; return false; };
            try { await orig.apply(this, a); } finally { window.confirm = real; }
            if (msg === null) return;

            const isDelete = /^delete/i.test(name);
            const chip = (String(msg).match(/"([^"]+)"/) || [])[1];
            asking = true;
            const ok = await UX.confirm({
                type: isDelete ? 'danger' : 'warning',
                title: isDelete ? 'Una uhakika unataka kufuta?' : 'Endelea na kitendo hiki?',
                message: String(msg),
                chip,
                ok: isDelete ? 'Ndiyo, Futa' : 'Ndiyo, Endelea'
            });
            asking = false;
            if (!ok) return;

            UX._btn = btn;
            window.confirm = () => true;
            let p;
            try { p = guarded.apply(this, a); } finally { window.confirm = real; }
            return p;
        };
        w.__ux = true;
        window[name] = w;
    }

    // Save / submit / toggle actions  → loading + lock + success dialog
    ['saveNewUser', 'saveEditUser', 'saveContentChanges', 'saveNewContent', 'saveLeader', 'saveLeadershipSettings',
     'saveProduct', 'saveTestimonial', 'saveNews', 'saveProject', 'saveHeroSlide', 'saveStat', 'saveUserProfile',
     'submitChangePassword', 'saveAboutUsContent', 'sendMail', 'saveMailDraft', 'sendMinute', 'submitAttend',
     'submitCloseWorkflow', 'submitReply', 'toggleLeaderActive', 'moveLeader', 'toggleStarCurrentMail',
     'toggleArchiveCurrentMail', 'exportUsersToCSV'
    ].forEach(n => guard(n, 1500));

    // Delete / import actions → modern confirm + loading + success dialog
    ['deleteUser', 'deleteLeader', 'deleteProduct', 'deleteTestimonial', 'deleteNews', 'deleteProject',
     'deleteHeroSlide', 'deleteStat', 'deleteCurrentMail', 'seedDefaultLeadership'
    ].forEach(n => confirmable(n));

    // Modal openers / viewers → indicator + no double open
    ['openEditUserModal', 'openViewUserModal', 'openEditContent', 'openEditLeaderModal', 'openEditProductModal',
     'openEditTestimonialModal', 'openEditNewsModal', 'openEditProjectModal', 'openEditHeroModal', 'openEditStatModal',
     'openReplyModal', 'openAttendModal', 'closeCurrentMail', 'openComposeMailModal', 'openMinuteComposeModal',
     'viewMailDetail', 'openLeadershipSettings'
    ].forEach(n => guard(n, 0));

    // Logout → modern dialog
    window.handleLogoutClick = async function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if (typeof closeUserDropdown === 'function') closeUserDropdown();
        const ok = await UX.confirm({
            type: 'logout',
            message: 'Utahitaji kuingia tena ili kutumia Super Admin Dashboard.',
            cancel: 'Baki Ndani', ok: 'Ndiyo, Toka'
        });
        if (ok) { Prog.start(); setTimeout(() => Auth.logout(), 350); }
    };

    // ============================================================
    // 5. API CACHE (kasi) + invalidation
    // ============================================================
    (function patchAPI() {
        if (typeof API === 'undefined') return;
        const TTL = 20000, store = {};
        const READ = ['getUsers', 'getOrders', 'getPayments', 'getSiteContent', 'getLeadershipAdmin', 'getProductsAdmin',
                      'getTestimonialsAdmin', 'getNewsAdmin', 'getProjectsAdmin', 'getHeroSlidesAdmin', 'getStatsAdmin'];
        const clear = () => { for (const k in store) delete store[k]; };
        READ.forEach(n => {
            const f = API[n];
            if (typeof f !== 'function') return;
            API[n] = function (...a) {
                const k = n + JSON.stringify(a), hit = store[k];
                if (hit && Date.now() - hit.t < TTL) return hit.p;
                const p = Promise.resolve(f.apply(this, a));
                store[k] = { p, t: Date.now() };
                p.catch(() => { delete store[k]; });
                return p;
            };
        });
        const names = new Set([...Object.getOwnPropertyNames(API)]);
        for (const n in API) names.add(n);
        names.forEach(n => {
            if (!/^(create|update|delete|send|attend|close|reply|save|seed|toggle|upload|change|mark|star|archive)/i.test(n)) return;
            const f = API[n];
            if (typeof f !== 'function') return;
            API[n] = function (...a) {
                clear();
                return Promise.resolve(f.apply(this, a)).then(v => { clear(); return v; }, e => { clear(); throw e; });
            };
        });
    })();

    // ============================================================
    // 6. BUG REPAIRS
    // ============================================================
    // (a) Mail Center: hook ya zamani ilikagua 'tab-mail-center' wakati switchTab inapokea 'mail-center'
    (function fixMailTab() {
        const st = window.switchTab;
        if (typeof st !== 'function') return;
        window.switchTab = function (t, ...r) {
            const res = st.call(this, t, ...r);
            if (t === 'mail-center') {
                document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.remove('active'));
                if (typeof switchMailBox === 'function') switchMailBox(window.currentMailBoxType || 'inbox');
                if (typeof loadMailBadges === 'function') loadMailBadges();
            }
            return res;
        };
    })();

    // (b) About Us DOM: IDs zilizojirudia (activity1* mara 4), Stats ndani ya Activities, na #statsContainer mbili
    (function repairAboutUsDom() {
        const act = document.getElementById('about-subtab-activities');
        const stats = document.getElementById('about-subtab-stats');
        if (act && stats && act.contains(stats)) act.parentNode.insertBefore(stats, act.nextSibling);
        const sc = stats && stats.querySelector('#statsContainer');
        if (sc) sc.id = 'aboutStatsContainer';           // iache loadStats() isifute fomu ya Stats

        const box = document.getElementById('activitiesContainer');
        if (!box) return;
        const card = n => `
            <div style="border:1px solid #e2e8f0;padding:16px;border-radius:12px;background:#fff;">
                <h4 style="margin-bottom:12px;color:#0288D1;">Mradi Unaosimamiwa na Mak Dc Inv Co Ltd ${n}</h4>
                <div class="form-group"><label>Kichwa cha Habari</label><input type="text" id="activity${n}Title" placeholder="Mfano: Ujenzi wa Ofisi Mpya"></div>
                <div class="form-group"><label>Maelezo</label><textarea id="activity${n}Desc" rows="2" placeholder="Maelezo..."></textarea></div>
                <div class="form-group"><label>Picha (Optional)</label>
                    <div style="display:flex;gap:10px;align-items:center;">
                        <button type="button" class="btn-secondary" onclick="document.getElementById('activity${n}ImageInput').click()" style="padding:6px 12px;font-size:12px;">📷 Chagua Picha</button>
                        <input type="file" id="activity${n}ImageInput" accept="image/*" onchange="handleActivityImageUpload(event, ${n})" style="display:none;">
                        <input type="hidden" id="activity${n}Image" value="">
                        <span id="activity${n}ImageName" style="font-size:11px;color:#64748b;">Hakuna picha</span>
                    </div>
                </div>
            </div>`;
        box.innerHTML = card(1) + card(2) + card(3);
    })();

    // ============================================================
    // 7. BOOT: modal kufungwa kwa Esc haifungi dialog ya UX
    // ============================================================
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && document.querySelector('.ux-ov')) e.stopPropagation();
    }, true);

    console.log('✅ Super Admin UX layer imewashwa');
})();