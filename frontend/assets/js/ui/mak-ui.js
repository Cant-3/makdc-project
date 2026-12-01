/* ================================================================
   MAK DC INVESTMENT — MakUI
   1. Dialogs za kisasa: MakUI.success / MakUI.confirm / MakUI.modal
   2. Action guard: inazuia double-click kwenye kila action (async + sync)
   3. Success dialog ya moja kwa moja baada ya action iliyofanikiwa
   Pakia FAINI kabisa kwenye <body>, baada ya scripts zote za dashboard.
   ================================================================ */
(function () {
    'use strict';
    if (window.MakUI) return;

    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ============================================================
    // 1. DIALOGS
    // ============================================================
    function mount(inner, opts = {}) {
        const overlay = document.createElement('div');
        overlay.className = 'mk-overlay';
        overlay.innerHTML = inner;
        document.body.appendChild(overlay);
        requestAnimationFrame(() => overlay.classList.add('show'));

        let closed = false;
        const close = () => {
            if (closed) return;
            closed = true;
            document.removeEventListener('keydown', onKey, true);
            overlay.classList.remove('show');
            setTimeout(() => overlay.remove(), 260);
            if (opts.onClose) opts.onClose();
        };
        const onKey = (e) => { if (e.key === 'Escape' && opts.escClose !== false) { e.stopPropagation(); close(); } };
        document.addEventListener('keydown', onKey, true);
        if (opts.backdropClose !== false) {
            overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
        }
        return { overlay, close };
    }

    /** Success dialog yenye ✓ inayochorwa. */
    function success(opts = {}) {
        if (typeof opts === 'string') opts = { message: opts };
        const o = Object.assign({ title: 'Imefanikiwa!', message: '', detail: '', button: 'Sawa', autoClose: 0 }, opts);
        const d = mount(`
            <div class="mk-dialog" role="alertdialog" aria-live="polite">
                <svg class="mk-check" viewBox="0 0 70 70"><circle cx="35" cy="35" r="30"/><path d="M22 36 l9 9 l17 -19"/></svg>
                <h3>${esc(o.title)}</h3>
                ${o.message ? `<p>${esc(o.message)}</p>` : ''}
                ${o.detail ? `<div class="mk-detail">${o.detailHtml ? o.detail : esc(o.detail)}</div>` : ''}
                <div class="mk-actions"><button type="button" class="mk-btn" data-ok>${esc(o.button)}</button></div>
            </div>`, { onClose: o.onClose });
        const ok = d.overlay.querySelector('[data-ok]');
        ok.addEventListener('click', d.close);
        setTimeout(() => ok.focus(), 50);
        if (o.autoClose) setTimeout(d.close, o.autoClose);
        return d;
    }

    /** Confirm dialog → Promise<boolean>. */
    function confirmDialog(opts = {}) {
        if (typeof opts === 'string') opts = { message: opts };
        const o = Object.assign({ title: 'Una uhakika?', message: '', confirmText: 'Ndiyo, endelea', cancelText: 'Hapana', danger: false, icon: '' }, opts);
        return new Promise((resolve) => {
            let settled = false;
            const done = (v) => { if (!settled) { settled = true; resolve(v); } };
            const d = mount(`
                <div class="mk-dialog" role="alertdialog">
                    <div class="mk-icon-round ${o.danger ? 'danger' : 'warn'}">${o.icon || (o.danger ? '🗑️' : '❓')}</div>
                    <h3>${esc(o.title)}</h3>
                    ${o.message ? `<p>${esc(o.message)}</p>` : ''}
                    <div class="mk-actions">
                        <button type="button" class="mk-btn ghost" data-no>${esc(o.cancelText)}</button>
                        <button type="button" class="mk-btn ${o.danger ? 'danger' : ''}" data-yes>${esc(o.confirmText)}</button>
                    </div>
                </div>`, { onClose: () => done(false) });
            let busy = false;
            d.overlay.querySelector('[data-no]').addEventListener('click', d.close);
            d.overlay.querySelector('[data-yes]').addEventListener('click', () => {
                if (busy) return; busy = true;      // zuia double-click
                done(true); d.close();
            });
        });
    }

    /**
     * Modal ya fomu.
     * opts: { title, subtitle, html, wide, submitText, cancelText, onSubmit: async (api) => void }
     * api: { el (root), body, close, error(msg), busy(bool) }
     * onSubmit ikitupa error → inaonyeshwa ndani ya modal; ikifanikiwa → modal inafungwa.
     * Kitufe cha submit kinazimwa wakati wa kusubiri (hakuna double-submit).
     */
    function modal(opts = {}) {
        const o = Object.assign({ title: '', subtitle: '', html: '', wide: false, submitText: 'Hifadhi', cancelText: 'Funga', hideSubmit: false, danger: false }, opts);
        const d = mount(`
            <div class="mk-modal ${o.wide ? 'wide' : ''}" role="dialog" aria-modal="true">
                <div class="mk-modal-head">
                    <div><h3>${esc(o.title)}</h3>${o.subtitle ? `<small>${esc(o.subtitle)}</small>` : ''}</div>
                    <button type="button" class="mk-x" data-x aria-label="Funga">✕</button>
                </div>
                <div class="mk-modal-body">
                    <div class="mk-err" data-err></div>
                    <div data-body>${o.html}</div>
                </div>
                <div class="mk-modal-foot">
                    <button type="button" class="mk-btn ghost" data-cancel>${esc(o.cancelText)}</button>
                    ${o.hideSubmit ? '' : `<button type="button" class="mk-btn ${o.danger ? 'danger' : ''}" data-submit>${esc(o.submitText)}</button>`}
                </div>
            </div>`, { backdropClose: false, onClose: o.onClose });

        const root = d.overlay;
        const errEl = root.querySelector('[data-err]');
        const submitBtn = root.querySelector('[data-submit]');
        let working = false;

        const api = {
            el: root, body: root.querySelector('[data-body]'), close: d.close,
            error(msg) { errEl.textContent = msg ? '⚠ ' + msg : ''; errEl.classList.toggle('show', !!msg); if (msg) root.querySelector('.mk-modal-body').scrollTo({ top: 0, behavior: 'smooth' }); },
            busy(b) {
                if (!submitBtn) return;
                submitBtn.disabled = b; submitBtn.classList.toggle('mk-busy', b);
                root.querySelector('[data-cancel]').disabled = b;
            }
        };
        root.querySelector('[data-x]').addEventListener('click', () => { if (!working) d.close(); });
        root.querySelector('[data-cancel]').addEventListener('click', () => { if (!working) d.close(); });

        if (submitBtn && o.onSubmit) {
            submitBtn.addEventListener('click', async () => {
                if (working) return;               // guard dhidi ya double-click
                working = true; api.error(''); api.busy(true);
                try {
                    await o.onSubmit(api);
                    working = false; d.close();
                } catch (e) {
                    working = false; api.busy(false);
                    api.error(e && e.message ? e.message : 'Imeshindwa. Jaribu tena.');
                }
            });
        }
        const first = root.querySelector('input:not([type=hidden]), select, textarea');
        if (first) setTimeout(() => first.focus(), 120);
        return api;
    }

    // ============================================================
    // 2. ACTION GUARD (double-click)
    // ============================================================
    // Majina ya functions zinazofanya action (save*, delete*, approve*, ...)
    const ACTION_RE = /^(save|submit|create|delete|remove|approve|reject|decline|send|confirm|release|receive|issue|accept|mark|pay|process|change|upload|complete|start|cancel|disburse|post|publish|assign|finalize|dispatch|return|update|reopen|reset|activate|deactivate|toggle(Status|Active)|record|register|verify|sign|renew|terminate|transfer|allocate|adjust|dispose|generate|import|export)(?![a-z])/;
    const SKIP = new Set(['switchTab', 'switchSidebarTab', 'toggleSidebar', 'toggleUserDropdown', 'confirmLogout']);

    let lastBtn = null, lastBtnAt = 0;
    document.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('button, .btn, a.btn');
        if (b) { lastBtn = b; lastBtnAt = Date.now(); }
    }, true);

    function triggerButton() {
        if (lastBtn && Date.now() - lastBtnAt < 1500 && document.contains(lastBtn)) return lastBtn;
        const a = document.activeElement;
        return a && a.tagName === 'BUTTON' ? a : null;
    }
    function setBusy(btn, on) {
        if (!btn) return;
        if (on) {
            btn.dataset.mkWasDisabled = btn.disabled ? '1' : '';
            btn.disabled = true; btn.classList.add('mk-busy');
        } else {
            btn.classList.remove('mk-busy');
            if (btn.dataset.mkWasDisabled !== '1') btn.disabled = false;
            delete btn.dataset.mkWasDisabled;
        }
    }

    // --- Success dialog ya moja kwa moja: inakamata toast ya "success" ndani ya action ---
    const cfg = { autoSuccessDialog: true };
    let capturing = 0, captured = [];
    const cleanMsg = (m) => String(m || '').replace(/^[\s✅✓✔️🎉👍]+/u, '').trim();

    function hookToasts() {
        if (typeof window.showToast === 'function' && !window.showToast.__mk) {
            const orig = window.showToast;
            const w = function (message, type) {
                if (capturing > 0 && (type === 'success' || type === undefined) && cfg.autoSuccessDialog) { captured.push(message); return; }
                return orig.apply(this, arguments);
            };
            w.__mk = true; window.showToast = w;
        }
        if (window.Toast && typeof window.Toast.success === 'function' && !window.Toast.success.__mk) {
            const orig = window.Toast.success;
            const w = function (message) {
                if (capturing > 0 && cfg.autoSuccessDialog) { captured.push(message); return; }
                return orig.apply(this, arguments);
            };
            w.__mk = true; window.Toast.success = w;
        }
    }

    const running = new Set();
    function keyOf(name, args) {
        return name + '|' + args.map(a => (a && typeof a === 'object') ? '' : String(a)).join(',');
    }

    function wrapAsync(name) {
        const orig = window[name];
        if (typeof orig !== 'function' || orig.__mkGuard) return;
        const w = function () {
            const args = Array.prototype.slice.call(arguments);
            const key = keyOf(name, args);
            if (running.has(key)) return Promise.resolve();      // ⛔ double-click imezuiwa
            running.add(key);
            const btn = triggerButton();
            setBusy(btn, true);
            capturing++;
            let p;
            try { p = orig.apply(this, args); }
            catch (err) { running.delete(key); setBusy(btn, false); capturing--; throw err; }
            return Promise.resolve(p).finally(() => {
                running.delete(key);
                setBusy(btn, false);
                capturing--;
                if (capturing === 0 && captured.length) {
                    const msg = cleanMsg(captured[captured.length - 1]);
                    captured = [];
                    success({ title: 'Imefanikiwa!', message: msg || 'Kitendo kimekamilika.', autoClose: 2600 });
                }
            });
        };
        w.__mkGuard = true; w.__orig = orig;
        try { window[name] = w; } catch (_) { /* ignore */ }
    }

    function guardAll() {
        hookToasts();
        Object.getOwnPropertyNames(window).forEach((name) => {
            if (SKIP.has(name) || !ACTION_RE.test(name)) return;
            let fn; try { fn = window[name]; } catch (_) { return; }
            if (typeof fn === 'function' && fn.constructor && fn.constructor.name === 'AsyncFunction') wrapAsync(name);
        });
    }

    // Vitufe vya sync (onclick="deleteX()") — zuia click ya pili ndani ya 700ms
    const lastClick = new WeakMap();
    document.addEventListener('click', (e) => {
        const el = e.target.closest && e.target.closest('[onclick]');
        if (!el || el.hasAttribute('data-allow-multi')) return;
        const m = /^\s*(?:return\s+)?([A-Za-z_$][\w$]*)\s*\(/.exec(el.getAttribute('onclick') || '');
        if (!m || !ACTION_RE.test(m[1]) || SKIP.has(m[1])) return;
        const now = Date.now();
        if (now - (lastClick.get(el) || 0) < 700) { e.stopImmediatePropagation(); e.preventDefault(); return; }
        lastClick.set(el, now);
    }, true);

    // Vitufe vya type=submit
    document.addEventListener('submit', (e) => {
        const f = e.target;
        if (f.__mkSubmitting) { e.preventDefault(); return; }
        f.__mkSubmitting = true; setTimeout(() => { f.__mkSubmitting = false; }, 1500);
    }, true);

    /** Tumia kwa code mpya: MakUI.run(button, async () => {...}) */
    async function run(btn, fn, key) {
        const k = 'run|' + (key || (btn && (btn.id || btn.textContent)) || Math.random());
        if (running.has(k)) return;
        running.add(k); setBusy(btn, true);
        try { return await fn(); }
        finally { running.delete(k); setBusy(btn, false); }
    }

    window.MakUI = { success, confirm: confirmDialog, modal, run, esc, config: cfg, guardAll };

    // Wrap sasa, kisha tena baada ya page kupakia kikamilifu
    guardAll();
    window.addEventListener('load', () => { guardAll(); setTimeout(guardAll, 1500); });
})();