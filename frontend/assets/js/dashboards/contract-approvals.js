// ================================================================
// MAK DC INVESTMENT — LEGAL MATTERS (Contract Approvals + Legal Alerts)
// Moduli MOJA kwa Manager + CEO dashboards.
// ================================================================
(function () {
    'use strict';

    const MODE = /ceo/i.test(location.pathname) ? 'ceo' : 'manager';
    const ME = MODE === 'ceo' ? 'pending-ceo' : 'pending-manager';
    const OTHERS = MODE === 'ceo' ? ['pending-review', 'in-review', 'pending-manager'] : ['pending-review', 'in-review', 'pending-ceo'];
    const TAB_LIST = 'tab-contract-approvals';
    const TAB_REVIEW = 'tab-contract-review';
    const TAB_ALERTS = 'tab-legal-alerts';

    const CA = { all: [], alerts: [], filter: 'mine', current: null, canDecide: false, blobs: [] };

    const STATUS = {
        'pending-review': ['With Legal (new)', 'blue'], 'in-review': ['Legal review', 'purple'],
        'pending-manager': ['Awaiting Manager', 'teal'], 'pending-ceo': ['Awaiting CEO', 'indigo'],
        'changes-requested': ['Changes requested', 'orange'], 'rejected': ['Rejected', 'red'],
        'approved': ['Approved', 'green'], 'cancelled': ['Cancelled', 'gray']
    };
    const REC = { 'approve': ['Approve', 'green'], 'approve-with-conditions': ['Approve with conditions', 'orange'], 'not-recommended': ['Not recommended', 'red'] };
    const RISK = { low: ['Low risk', 'green'], medium: ['Medium risk', 'orange'], high: ['High risk', 'red'] };
    const CHECKLIST = {
        parties: 'Parties and signatories identified', scope: 'Goods/services and delivery terms clear',
        payment: 'Payment terms explicit', late: 'Late-payment penalty clause', credit: 'Credit limit and security defined',
        liability: 'Liability / warranty balanced', dispute: 'Dispute resolution and governing law',
        termination: 'Termination / renewal / force majeure'
    };
    const ACTION = {
        'requested': 'Submitted by Finance', 'edited': 'Edited by Finance', 'review-started': 'Legal started review',
        'sent-to-manager': 'Legal opinion sent to Manager', 'changes-requested': 'Changes requested — back to Finance',
        'rejected': 'Rejected', 'resubmitted': 'Resubmitted by Finance', 'cancelled': 'Cancelled by Finance',
        'manager-verified': 'Verified by Manager → CEO', 'manager-returned': 'Returned to Legal by Manager',
        'ceo-approved': 'Approved by CEO → back to Finance', 'ceo-returned': 'Returned to Legal by CEO',
        'linked-to-order': 'Attached to an order', 'order-released': 'Order released by Finance — Sales notified'
    };

    const $ = (id) => document.getElementById(id);
    const E = (v) => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const money = (v) => (v === null || v === undefined || v === '') ? '—' : 'TSh ' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
    const dt = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const days = (d) => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86400000));
    const daysDiff = (d) => d ? Math.ceil((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000) : null;
    const pill = (map, k, fb) => { const m = map[k] || [fb || k || '—', 'gray']; return `<span class="ca-pill ${m[1]}">${E(m[0])}</span>`; };
    const row = (l, v) => `<div class="cap-row"><span>${l}</span><span>${v}</span></div>`;

    // ================================================================
    // CSS
    // ================================================================
    const CSS = `
    .ca-card{background:#fff;border-radius:16px;padding:20px 22px;box-shadow:0 4px 18px rgba(0,0,0,.06)}
    .ca-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:14px}
    .ca-head h2{font-size:20px;margin:0 0 2px;color:var(--primary,#0f172a)} .ca-head p{margin:0;color:#64748b;font-size:13px}
    .ca-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px}
    .ca-kpi{border-radius:14px;padding:14px 16px;background:#f8fafc;border-left:5px solid #cbd5e1}
    .ca-kpi.me{border-color:#2563eb;background:#eff6ff}.ca-kpi.warn{border-color:#dc2626;background:#fef2f2}.ca-kpi.ok{border-color:#16a34a;background:#f0fdf4}
    .ca-kpi b{display:block;font-size:26px;line-height:1.1;color:#0f172a}.ca-kpi span{font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;letter-spacing:.4px}
    .ca-toolbar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
    .ca-chip{border:1px solid #e2e8f0;background:#fff;border-radius:99px;padding:7px 15px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;color:#475569}
    .ca-chip.active{background:var(--primary,#0f172a);color:#fff;border-color:var(--primary,#0f172a)} .ca-chip i{font-style:normal;background:#ef4444;color:#fff;border-radius:99px;padding:0 6px;margin-left:5px;font-size:10px}
    .ca-wrap{overflow-x:auto}.ca-table{width:100%;border-collapse:collapse;font-size:13px}
    .ca-table th{text-align:left;font-size:11px;text-transform:uppercase;color:#64748b;padding:10px;border-bottom:2px solid #f1f5f9}
    .ca-table td{padding:11px 10px;border-bottom:1px solid #f1f5f9;vertical-align:top}.ca-table tr.mine td{background:rgba(37,99,235,.04)}
    .ca-muted{color:#64748b;font-size:11px}.ca-empty{text-align:center;color:#64748b;padding:34px 10px}.ca-late{color:#dc2626;font-weight:700}
    .ca-pill{display:inline-block;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:800;background:#e5e7eb;color:#4b5563;white-space:nowrap}
    .ca-pill.blue{background:#dbeafe;color:#1d4ed8}.ca-pill.purple{background:#ede9fe;color:#6d28d9}.ca-pill.teal{background:#ccfbf1;color:#0f766e}.ca-pill.indigo{background:#e0e7ff;color:#4338ca}
    .ca-pill.orange{background:#ffedd5;color:#c2410c}.ca-pill.red{background:#fee2e2;color:#b91c1c}.ca-pill.green{background:#dcfce7;color:#15803d}
    .ca-btn{border:none;border-radius:10px;padding:10px 16px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit;margin:2px;transition:transform .12s,box-shadow .12s;user-select:none}
    .ca-btn:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 6px 14px rgba(0,0,0,.14)}
    .ca-btn.go{background:linear-gradient(135deg,#22c55e,#16a34a);color:#fff}.ca-btn.pri{background:var(--primary,#0f172a);color:#fff}.ca-btn.warn{background:#f59e0b;color:#fff}
    .ca-btn.info{background:#2563eb;color:#fff}.ca-btn.red{background:#ef4444;color:#fff}.ca-btn.orange{background:#f97316;color:#fff}.ca-btn.line{background:#fff;border:1px solid #cbd5e1;color:#334155}
    .ca-btn:disabled{opacity:.65;cursor:wait}
    /* ---- Sidebar Dropdown Fallback ---- */
    .ca-sub{display:none;flex-direction:column;padding-left:14px;background:rgba(0,0,0,.14);border-radius:8px;margin:2px 8px 6px}
    .ca-sub.open{display:flex}
    .ca-sub a{display:flex;align-items:center;gap:9px;padding:9px 12px;font-size:12.5px;border-radius:6px;text-decoration:none;color:inherit;opacity:.88}
    .ca-sub a:hover,.ca-sub a.active{opacity:1;background:rgba(255,255,255,.12);font-weight:700}
    .ca-caret{margin-left:auto;font-size:10px;transition:transform .2s}.ca-parent.open .ca-caret{transform:rotate(180deg)}
    /* ---- Alerts Page ---- */
    .la-item{border-radius:12px;padding:14px 18px;display:flex;gap:14px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;border:1px solid #e2e8f0;margin-bottom:10px}
    .la-item.red{background:#fef2f2;border-color:#fca5a5;border-left:5px solid #dc2626}
    .la-item.orange{background:#fffbeb;border-color:#fcd34d;border-left:5px solid #d97706}
    .la-item.blue{background:#eff6ff;border-color:#93c5fd;border-left:5px solid #2563eb}
    /* ---- dialogs / toasts ---- */
    .cad-overlay{position:fixed;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:100000;padding:20px;opacity:0;transition:opacity .18s}
    .cad-overlay.in{opacity:1}.cad-overlay.out{opacity:0}
    .cad-box{background:#fff;border-radius:20px;max-width:460px;width:100%;padding:30px 28px 24px;text-align:center;box-shadow:0 30px 70px rgba(0,0,0,.35);transform:translateY(14px) scale(.96);transition:transform .22s cubic-bezier(.2,.9,.3,1.2);user-select:none}
    .cad-overlay.in .cad-box{transform:none}
    .cad-icon{width:72px;height:72px;border-radius:50%;margin:0 auto 14px;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:800;color:#fff;background:#6366f1}
    .cad-icon.success{background:#16a34a}.cad-icon.warn{background:#f59e0b}.cad-icon.danger{background:#dc2626}.cad-icon.info{background:#2563eb}.cad-icon.question{background:#0288d1}
    .cad-check{width:44px;height:44px}.cad-check path{stroke:#fff;stroke-width:5;stroke-linecap:round;stroke-linejoin:round;fill:none;stroke-dasharray:50;stroke-dashoffset:50;animation:cadraw .5s .15s ease forwards}
    @keyframes cadraw{to{stroke-dashoffset:0}}
    .cad-box h3{margin:0 0 6px;font-size:19px;color:#0f172a}.cad-box p{margin:0 0 12px;color:#475569;font-size:13.5px;line-height:1.55}
    .cad-details{background:#f8fafc;border-radius:12px;padding:10px 14px;margin:0 0 12px;text-align:left}
    .cad-details div{display:flex;justify-content:space-between;gap:12px;font-size:12.5px;padding:4px 0;color:#64748b}.cad-details b{color:#0f172a;text-align:right}
    .cad-label{display:block;text-align:left;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:#475569;margin:6px 0 4px}
    .cad-input{width:100%;min-height:96px;padding:11px 13px;border:1.5px solid #cbd5e1;border-radius:12px;font-family:inherit;font-size:13px;box-sizing:border-box;resize:vertical;user-select:text}
    .cad-input:focus{outline:none;border-color:#0288d1;box-shadow:0 0 0 3px rgba(2,136,209,.15)}.cad-input.bad{border-color:#dc2626}
    .cad-err{color:#dc2626;font-size:12px;margin-top:4px;text-align:left}
    .cad-actions{display:flex;gap:10px;justify-content:center;margin-top:16px}
    .cad-btn{border:none;border-radius:12px;padding:12px 22px;font-weight:700;font-size:13.5px;cursor:pointer;font-family:inherit;color:#fff;background:#0288d1;min-width:120px;transition:transform .12s,box-shadow .12s}
    .cad-btn:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 8px 18px rgba(0,0,0,.18)}.cad-btn:disabled{opacity:.6}
    .cad-btn.success{background:#16a34a}.cad-btn.warn{background:#f59e0b}.cad-btn.danger{background:#dc2626}.cad-btn.info{background:#2563eb}.cad-btn.ghost{background:#f1f5f9;color:#334155}
    #caToasts{position:fixed;top:84px;right:20px;z-index:100001;display:flex;flex-direction:column;gap:10px;pointer-events:none}
    .cat{background:#0f172a;color:#fff;padding:12px 18px;border-radius:12px;font-size:13px;font-weight:600;box-shadow:0 10px 30px rgba(0,0,0,.25);border-left:5px solid #16a34a;opacity:0;transform:translateX(30px);transition:all .25s;max-width:360px}
    .cat.in{opacity:1;transform:none}.cat.error{border-color:#dc2626}.cat.info{border-color:#2563eb}.cat.warning{border-color:#f59e0b}
    .ca-spin{display:inline-block;width:12px;height:12px;border:2px solid rgba(255,255,255,.4);border-top-color:#fff;border-radius:50%;animation:caspin .7s linear infinite;vertical-align:-2px}
    .ca-btn.line .ca-spin{border-color:rgba(0,0,0,.2);border-top-color:#334155}
    @keyframes caspin{to{transform:rotate(360deg)}}
    body.ca-working [data-caact]{pointer-events:none}
    /* ---- review page ---- */
    .cap-top{display:flex;gap:18px;align-items:flex-start;margin-bottom:18px}
    .cap-back{border:1px solid #cbd5e1;background:#fff;border-radius:12px;padding:10px 16px;font-weight:700;cursor:pointer;font-family:inherit;color:#334155;white-space:nowrap}.cap-back:hover{background:#f1f5f9}
    .cap-eyebrow{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:var(--primary,#2563eb)}
    .cap-headtxt h2{margin:2px 0 6px;font-size:26px;color:#0f172a}.cap-pills{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .cap-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:18px}
    .cap-stats div{background:#fff;border-radius:14px;padding:13px 16px;box-shadow:0 4px 16px rgba(0,0,0,.06);border-top:4px solid var(--primary,#2563eb)}
    .cap-stats span{display:block;font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;letter-spacing:.4px}.cap-stats b{display:block;font-size:16px;color:#0f172a;margin-top:3px}.cap-stats small{color:#64748b;font-size:11px}
    .cap-alert{border-radius:12px;padding:12px 15px;font-size:13px;margin-bottom:16px}.cap-alert.bad{background:#fef2f2;border:1px solid #fca5a5;color:#991b1b}
    .cap-grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:20px;align-items:start}@media(max-width:1050px){.cap-grid{grid-template-columns:1fr}}
    .cap-left,.cap-card{background:#fff;border-radius:16px;box-shadow:0 4px 18px rgba(0,0,0,.06)}.cap-left{padding:14px 16px 16px}.cap-card{padding:16px 18px;margin-bottom:14px}
    .cap-card-title{font-weight:800;font-size:12.5px;text-transform:uppercase;letter-spacing:.4px;color:var(--primary,#0f172a);margin-bottom:10px}
    .cap-tabs{display:flex;gap:6px;border-bottom:1px solid #e5e7eb;margin-bottom:12px}
    .cap-tab{border:none;background:none;padding:10px 14px;font-weight:700;font-size:13px;color:#64748b;cursor:pointer;font-family:inherit;border-bottom:3px solid transparent;margin-bottom:-1px}
    .cap-tab.active{color:var(--primary,#0f172a);border-color:var(--primary,#2563eb)}.cap-pane{display:none}.cap-pane.active{display:block}
    .cap-files{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}
    .cap-file{border:1px solid #cbd5e1;background:#fff;border-radius:10px;padding:7px 13px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;color:#334155}.cap-file.active{background:rgba(37,99,235,.1);border-color:#2563eb;color:#1d4ed8}
    .cap-viewer{border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;background:#f8fafc}.cap-viewer iframe{width:100%;height:72vh;min-height:480px;border:0;display:block}
    .cap-viewer-tools{display:flex;gap:14px;align-items:center;padding:8px 12px;background:#fff;border-bottom:1px solid #e5e7eb;font-size:12px}
    .cap-viewer-tools span{flex:1;font-weight:700;color:#334155;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cap-viewer-tools a{color:#2563eb;font-weight:700;text-decoration:none}
    .cap-imgwrap{padding:10px;text-align:center;max-height:72vh;overflow:auto}.cap-imgwrap img{max-width:100%}
    .cap-nopreview{text-align:center;padding:50px 20px;color:#64748b;font-size:40px}.cap-nopreview p{font-size:13px;margin:8px 0 14px}
    .cap-row{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid #f1f5f9;font-size:13px}.cap-row span:first-child{color:#64748b}.cap-row span:last-child{font-weight:700;text-align:right}
    .cap-note{white-space:pre-wrap;background:#f1f5f9;border-radius:10px;padding:10px 12px;font-size:13px;color:#334155;margin-top:6px}
    .cap-ck{font-size:12.5px;padding:2px 0}.cap-ck.y{color:#15803d}.cap-ck.n{color:#b91c1c}
    .cap-tl{border-left:2px solid #e2e8f0;margin-left:5px;padding-left:14px}.cap-tl div{margin-bottom:11px;font-size:12.5px}.cap-tl small{color:#64748b;display:block}
    .cap-notes{width:100%;min-height:90px;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-family:inherit;font-size:13px;box-sizing:border-box;resize:vertical}
    .cap-notes:focus{outline:none;border-color:#2563eb;box-shadow:0 0 0 3px rgba(37,99,235,.12)}
    .cap-bar{position:sticky;bottom:0;z-index:20;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;background:#fff;border-top:1px solid #e5e7eb;box-shadow:0 -8px 24px rgba(0,0,0,.08);padding:12px 18px;margin:22px -4px -4px;border-radius:16px 16px 0 0}
    .cap-bar-btns{display:flex;gap:8px;flex-wrap:wrap}.cap-hint{font-size:12.5px;color:#64748b;font-weight:600}`;

    // ================================================================
    // DIALOGS, TOASTS, DOUBLE-CLICK GUARD
    // ================================================================
    const ICON = { success: '✔', info: 'ℹ', warn: '!', danger: '✕', question: '?' };

    function dialog(cfg) {
        return new Promise((resolve) => {
            const tone = cfg.tone || 'question';
            const ov = document.createElement('div');
            ov.className = 'cad-overlay';
            ov.innerHTML = `
                <div class="cad-box" role="dialog" aria-modal="true">
                    <div class="cad-icon ${tone}">${ICON[cfg.icon || tone] || '?'}</div>
                    <h3>${E(cfg.title || '')}</h3>
                    ${cfg.message ? `<p>${E(cfg.message)}</p>` : ''}
                    ${(cfg.details || []).length ? `<div class="cad-details">${cfg.details.map(d => `<div><span>${E(d[0])}</span><b>${E(d[1])}</b></div>`).join('')}</div>` : ''}
                    ${cfg.input ? `<label class="cad-label">${E(cfg.input.label || 'Notes')}</label><textarea class="cad-input" placeholder="${E(cfg.input.placeholder || '')}"></textarea>` : ''}
                    <div class="cad-err"></div>
                    <div class="cad-actions">
                        ${cfg.cancel ? `<button type="button" class="cad-btn ghost" data-cancel>${E(cfg.cancelText || 'Cancel')}</button>` : ''}
                        <button type="button" class="cad-btn ${tone}" data-ok>${E(cfg.confirmText || 'OK')}</button>
                    </div>
                </div>`;
            document.body.appendChild(ov);

            const ok = ov.querySelector('[data-ok]'), cancel = ov.querySelector('[data-cancel]');
            const ta = ov.querySelector('.cad-input'), err = ov.querySelector('.cad-err');
            let settled = false;
            const armedAt = Date.now() + 450;

            const finish = (val) => {
                if (settled) return; settled = true;
                ok.disabled = true; if (cancel) cancel.disabled = true;
                document.removeEventListener('keydown', onKey, true);
                ov.classList.add('out'); setTimeout(() => ov.remove(), 180); resolve(val);
            };

            const submit = () => {
                if (settled || Date.now() < armedAt) return;
                if (cfg.input) {
                    const v = ta.value.trim();
                    if (v.length < (cfg.input.min || 1)) { err.textContent = `⚠ Andika angalau herufi ${cfg.input.min || 1}.`; ta.classList.add('bad'); ta.focus(); return; }
                    return finish(v);
                }
                finish(true);
            };

            const onKey = (e) => {
                if (e.key === 'Escape') { e.stopPropagation(); if (Date.now() >= armedAt) finish(cfg.input ? null : false); }
                else if (e.key === 'Enter' && !cfg.input && document.activeElement !== cancel) { e.preventDefault(); submit(); }
            };

            document.addEventListener('keydown', onKey, true);
            ok.addEventListener('click', submit);
            if (cancel) cancel.addEventListener('click', () => { if (Date.now() >= armedAt) finish(cfg.input ? null : false); });
            requestAnimationFrame(() => { ov.classList.add('in'); (ta || ok).focus(); });
        });
    }

    const confirmBox = (cfg) => dialog({ ...cfg, cancel: true });
    const promptBox = (cfg) => dialog({ ...cfg, cancel: true, input: cfg.input || { min: 10 } });
    const successBox = (cfg) => dialog({ tone: 'success', confirmText: 'OK', ...cfg, cancel: false });

    function toast(message, type) {
        let box = $('caToasts');
        if (!box) { box = document.createElement('div'); box.id = 'caToasts'; document.body.appendChild(box); }
        const t = document.createElement('div'); t.className = `cat ${type || 'success'}`; t.textContent = message; box.appendChild(t);
        requestAnimationFrame(() => t.classList.add('in'));
        setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 250); }, 3600);
    }

    const LOCKS = new Set();
    function busy(btn, label) {
        if (!btn) return () => { };
        const html = btn.innerHTML, was = btn.disabled;
        btn.disabled = true; btn.innerHTML = `<span class="ca-spin"></span> ${label || 'Please wait…'}`;
        return () => { btn.innerHTML = html; btn.disabled = was; };
    }

    async function guard(key, fn, btn, label) {
        if (LOCKS.has(key)) return undefined;
        LOCKS.add(key);
        const restore = busy(btn, label);
        document.body.classList.add('ca-working');
        try { return await fn(); }
        catch (err) { toast('⚠ ' + (err && err.message ? err.message : err), 'error'); }
        finally { LOCKS.delete(key); restore(); if (!LOCKS.size) document.body.classList.remove('ca-working'); }
    }

    // ================================================================
    // INJECTION — LEGAL MATTERS DROPDOWN
    // ================================================================
    function inject() {
        $('execLegalAlertsHost')?.remove();
        if ($('caLegalMattersGroup')) return;

        const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
        const nav = document.querySelector('.sidebar-nav');

        if (nav) {
            const wrap = document.createElement('div');
            wrap.id = 'caLegalMattersGroup';
            wrap.innerHTML = `
                <a href="#" class="sidebar-nav-parent ca-parent" id="caLegalParent" data-tooltip="Legal Matters" onclick="caToggleLegalMenu(event)">
                    <span style="font-size:18px;">⚖️</span>
                    <span class="nav-text">Legal Matters</span>
                    <span class="nav-badge" id="caParentBadge" style="display:none;">0</span>
                    <span class="ca-caret">▼</span>
                </a>
                <div class="sidebar-submenu ca-sub" id="caLegalSubmenu">
                    <a href="#" id="caNavLink" onclick="caOpenSubTab('${TAB_LIST}', this); return false;">
                        <span>📑</span><span class="nav-text">Contract Approvals</span>
                        <span class="nav-badge" id="caNavBadge" style="display:none;">0</span>
                    </a>
                    <a href="#" id="caAlertsLink" onclick="caOpenSubTab('${TAB_ALERTS}', this); return false;">
                        <span>🛡️</span><span class="nav-text">Legal Alerts</span>
                        <span class="nav-badge" id="caAlertsBadge" style="display:none;background:#dc2626;">0</span>
                    </a>
                </div>`;
            const first = nav.querySelector(':scope > a');
            first ? first.after(wrap) : nav.prepend(wrap);
        }

        const anchor = $('tab-overview') || $('tab1') || document.querySelector('.tab-content');
        const host = anchor ? anchor.parentElement : document.body;

        const list = document.createElement('div');
        list.className = 'tab-content'; list.id = TAB_LIST;
        list.innerHTML = `
            <div class="ca-card">
                <div class="ca-head">
                    <div>
                        <h2>📑 Contract Approvals</h2>
                        <p>${MODE === 'ceo' ? 'Mikataba ya post-paid iliyopitiwa na Legal na kuhakikiwa na Manager — inasubiri idhini yako ya mwisho.' : 'Mikataba ya post-paid iliyopitiwa na Legal — inasubiri uhakiki wako kabla ya kwenda kwa CEO.'}</p>
                    </div>
                    <button type="button" class="ca-btn line" onclick="caRefresh(this)">🔄 Refresh</button>
                </div>
                <div class="ca-kpis" id="caKpis"></div>
                <div class="ca-toolbar" id="caChips"></div>
                <div id="caList"><div class="ca-empty">⏳ Loading…</div></div>
            </div>`;
        host.appendChild(list);

        const page = document.createElement('div');
        page.className = 'tab-content'; page.id = TAB_REVIEW;
        page.innerHTML = '<div id="capPage"></div>';
        host.appendChild(page);

        const alertsTab = document.createElement('div');
        alertsTab.className = 'tab-content'; alertsTab.id = TAB_ALERTS;
        alertsTab.innerHTML = `
            <div class="ca-card">
                <div class="ca-head">
                    <div>
                        <h2>🛡️ Legal &amp; Compliance Alerts</h2>
                        <p>Tahadhari za kisheria za kampuni: leseni za udhibiti (BRELA, TBS, NEMC, OSHA), kesi za mahakamani/CMA, madeni sugu ya post-paid, na mikataba inayokaribia kuisha.</p>
                    </div>
                    <button type="button" class="ca-btn line" onclick="caRefresh(this)">🔄 Refresh</button>
                </div>
                <div class="ca-kpis" id="laKpis"></div>
                <div id="laAlertsList"><div class="ca-empty">⏳ Checking compliance &amp; legal alerts…</div></div>
            </div>`;
        host.appendChild(alertsTab);
    }

    window.caToggleLegalMenu = function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        const parent = $('caLegalParent');
        const sub = $('caLegalSubmenu');
        if (!parent || !sub) return;
        const willOpen = !sub.classList.contains('open');
        document.querySelectorAll('.sidebar-nav-parent.open').forEach(el => {
            if (el !== parent) {
                el.classList.remove('open');
                el.nextElementSibling?.classList.remove('open');
            }
        });
        parent.classList.toggle('open', willOpen);
        sub.classList.toggle('open', willOpen);
    };

    window.caOpenSubTab = function (tabId, linkEl) {
        go(tabId);
        document.querySelectorAll('#caLegalSubmenu a').forEach(a => a.classList.remove('active'));
        if (linkEl) linkEl.classList.add('active');
        $('caLegalParent')?.classList.add('open');
        $('caLegalSubmenu')?.classList.add('open');
    };

    // ================================================================
    // DATA LOADING
    // ================================================================
    async function load(silent) {
        try {
            const [contracts, ov, vault, cases, debts] = await Promise.all([
                API.get('/contracts').catch(() => []),
                API.get('/contracts/overview').catch(() => null),
                API.get('/legal/vault').catch(() => []),
                API.get('/legal/cases').catch(() => []),
                API.get('/legal/debts').catch(() => [])
            ]);
            CA.all = contracts || [];
            CA.alerts = buildAlerts(ov, vault, cases, debts);
            updateBadges();
            if (!silent) {
                render();
                renderAlertsPage();
            }
        } catch (err) {
            if (!silent && $('caList')) $('caList').innerHTML = `<div class="ca-empty">⚠ ${E(err.message)}</div>`;
        }
    }

    function buildAlerts(ov, vault, cases, debts) {
        const list = [];
        const licenses = (vault || []).filter(x => x.kind === 'license');
        const expiredLic = licenses.filter(l => { const d = daysDiff(l.expiryDate); return d !== null && d < 0; });
        const expiringLic = licenses.filter(l => { const d = daysDiff(l.expiryDate); return d !== null && d >= 0 && d <= 30; });

        expiredLic.forEach(l => list.push({
            category: 'license', level: 'red', icon: '🚨',
            title: `Expired License (${l.authority}): ${l.title}`,
            detail: `Expired ${Math.abs(daysDiff(l.expiryDate))} day(s) ago (${dt(l.expiryDate)}). Ref: ${l.referenceNo || '—'}`
        }));
        expiringLic.forEach(l => list.push({
            category: 'license', level: 'orange', icon: '⏰',
            title: `Expiring License (${l.authority}): ${l.title}`,
            detail: `Expires in ${daysDiff(l.expiryDate)} day(s) on ${dt(l.expiryDate)}. Start renewal immediately.`
        }));

        (cases || []).filter(c => c.status !== 'closed').forEach(c => {
            const d = daysDiff(c.nextHearingDate);
            if (d !== null && d >= 0 && d <= 14) {
                list.push({
                    category: 'case', level: 'orange', icon: '⚖️',
                    title: `Upcoming Hearing: ${c.caseNumber} — ${c.title}`,
                    detail: `vs. ${c.opposingParty} at ${c.courtOrForum || 'Court/Tribunal'} on ${dt(c.nextHearingDate)} (${d === 0 ? 'TODAY' : 'in ' + d + 'd'})`
                });
            }
        });

        (debts || []).filter(d => d.debtStatus === 'overdue').forEach(d => list.push({
            category: 'debt', level: 'red', icon: '⚠️',
            title: `Overdue Post-Paid Credit: ${d.customerName} (${d.orderId})`,
            detail: `Balance Owed: ${money(d.balance)} · ${d.daysOverdue} day(s) past due date (${dt(d.dueDate)})`
        }));

        (ov?.expiring || []).forEach(c => list.push({
            category: 'contract', level: 'blue', icon: '📑',
            title: `Customer Contract Expiring: ${c.party} (${c.contractId})`,
            detail: `Expires in ${c.daysToExpiry} day(s) on ${dt(c.endDate)}. Value: ${money(c.value)}`
        }));

        return list;
    }

    function updateBadges() {
        const contractCount = CA.all.filter(c => c.status === ME).length;
        const alertCount = CA.alerts.length;
        const total = contractCount + alertCount;

        const bContracts = $('caNavBadge');
        if (bContracts) { bContracts.textContent = contractCount; bContracts.style.display = contractCount ? '' : 'none'; }
        const bAlerts = $('caAlertsBadge');
        if (bAlerts) { bAlerts.textContent = alertCount; bAlerts.style.display = alertCount ? '' : 'none'; }
        const bParent = $('caParentBadge');
        if (bParent) { bParent.textContent = total; bParent.style.display = total ? '' : 'none'; }
    }

    function renderAlertsPage() {
        const kpiBox = $('laKpis');
        const listBox = $('laAlertsList');
        if (!kpiBox || !listBox) return;

        const licCount = CA.alerts.filter(a => a.category === 'license').length;
        const debtCount = CA.alerts.filter(a => a.category === 'debt').length;
        const caseCount = CA.alerts.filter(a => a.category === 'case').length;
        const ctrCount = CA.alerts.filter(a => a.category === 'contract').length;

        kpiBox.innerHTML = `
            <div class="ca-kpi ${licCount ? 'warn' : 'ok'}"><b>${licCount}</b><span>License Alerts</span></div>
            <div class="ca-kpi ${debtCount ? 'warn' : 'ok'}"><b>${debtCount}</b><span>Overdue Credit Debts</span></div>
            <div class="ca-kpi ${caseCount ? 'me' : ''}"><b>${caseCount}</b><span>Upcoming Hearings</span></div>
            <div class="ca-kpi"><b>${ctrCount}</b><span>Expiring Contracts</span></div>`;

        if (!CA.alerts.length) {
            listBox.innerHTML = '<div class="ca-empty">🎉 Hakuna tahadhari yoyote ya kisheria kwa sasa. Kampuni iko salama kisheria.</div>';
            return;
        }

        listBox.innerHTML = CA.alerts.map(a => `
            <div class="la-item ${a.level}">
                <div style="display:flex;gap:12px;align-items:flex-start;">
                    <span style="font-size:22px;line-height:1.2;">${a.icon}</span>
                    <div>
                        <div style="font-size:14px;font-weight:800;color:#0f172a;">${E(a.title)}</div>
                        <div style="font-size:12.5px;color:#475569;margin-top:3px;">${E(a.detail)}</div>
                    </div>
                </div>
                ${a.category === 'contract' ? '<button class="ca-btn line" onclick="caOpenSubTab(\'' + TAB_LIST + '\')">View Contracts →</button>' : ''}
            </div>`).join('');
    }

    // ================================================================
    // CONTRACT APPROVALS LIST
    // ================================================================
    function rows() {
        const f = CA.filter;
        if (f === 'mine') return CA.all.filter(c => c.status === ME);
        if (f === 'progress') return CA.all.filter(c => OTHERS.includes(c.status));
        if (f === 'done') return CA.all.filter(c => ['approved', 'rejected', 'changes-requested', 'cancelled'].includes(c.status));
        return CA.all;
    }

    function render() {
        if (!$('caKpis')) return;
        const mine = CA.all.filter(c => c.status === ME);
        const highRisk = mine.filter(c => c.riskLevel === 'high' || c.recommendation === 'not-recommended').length;
        const approved = CA.all.filter(c => c.status === 'approved' && !c.isExpired);

        $('caKpis').innerHTML = `
            <div class="ca-kpi me"><b>${mine.length}</b><span>Awaiting your decision</span></div>
            <div class="ca-kpi ${highRisk ? 'warn' : ''}"><b>${highRisk}</b><span>High risk / not recommended</span></div>
            <div class="ca-kpi"><b>${CA.all.filter(c => OTHERS.includes(c.status)).length}</b><span>Elsewhere in pipeline</span></div>
            <div class="ca-kpi ok"><b>${approved.length}</b><span>Active approved</span></div>`;

        $('caChips').innerHTML = [
            ['mine', `Awaiting me${mine.length ? ' ' + mine.length : ''}`],
            ['progress', 'In pipeline'],
            ['done', 'Decided'],
            ['all', 'All']
        ].map(([k, l]) => `<button class="ca-chip ${CA.filter === k ? 'active' : ''}" onclick="caFilter('${k}')">${l}</button>`).join('');

        const list = rows().sort((a, b) => new Date(a.updatedAt) - new Date(b.updatedAt));
        if (!list.length) {
            $('caList').innerHTML = `<div class="ca-empty">${CA.filter === 'mine' ? '🎉 Hakuna mkataba unaosubiri uamuzi wako.' : 'No contracts here.'}</div>`;
            return;
        }

        $('caList').innerHTML = `
            <div class="ca-wrap">
                <table class="ca-table">
                    <thead>
                        <tr>
                            <th>Contract</th><th>Customer / Order</th><th>Credit / Terms</th>
                            <th>Legal opinion</th><th>Status</th><th>Waiting</th><th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${list.map(c => {
                            const o = (c.orders || [])[0], mineRow = c.status === ME, d = days(c.updatedAt);
                            return `
                                <tr class="${mineRow ? 'mine' : ''}">
                                    <td><b>${E(c.contractId)}</b>${c.revision > 1 ? ` <span class="ca-pill purple">Rev ${c.revision}</span>` : ''}<br><span class="ca-muted">${E(c.type)}</span></td>
                                    <td>${E(c.party)}<br><span class="ca-muted">${o ? E(o.orderId) + ' · ' + money(o.totalAmount) : '—'}</span></td>
                                    <td>${money(c.creditLimit)}<br><span class="ca-muted">${c.paymentTermsDays ? c.paymentTermsDays + ' days' : '—'}</span></td>
                                    <td>${c.riskLevel ? pill(RISK, c.riskLevel) : '<span class="ca-muted">—</span>'}<br>${c.recommendation ? pill(REC, c.recommendation) : ''}</td>
                                    <td>${pill(STATUS, c.isExpired ? 'cancelled' : c.status)}</td>
                                    <td>${['approved', 'rejected', 'cancelled'].includes(c.status) ? '—' : d + 'd'}</td>
                                    <td><button class="ca-btn ${mineRow ? 'pri' : 'line'}" onclick="caOpen(${c.id}, this)">${mineRow ? '⚖️ Decide' : '👁 View'}</button></td>
                                </tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>`;
    }

    // ================================================================
    // REVIEW PAGE
    // ================================================================
    function go(tabId) {
        if (typeof window.switchTab === 'function') window.switchTab(tabId);
        else document.querySelectorAll('.tab-content').forEach(t => t.classList.toggle('active', t.id === tabId));
        if (tabId === TAB_REVIEW || tabId === TAB_LIST) {
            document.querySelectorAll('#caLegalSubmenu a').forEach(a => a.classList.remove('active'));
            $('caNavLink')?.classList.add('active');
            $('caLegalParent')?.classList.add('open');
            $('caLegalSubmenu')?.classList.add('open');
        }
        window.scrollTo({ top: 0 });
    }

    function blobUrl(dataUrl) {
        try {
            const [head, b64] = dataUrl.split(',');
            const mime = (head.match(/:(.*?);/) || [])[1] || 'application/octet-stream';
            const bin = atob(b64), arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            const url = URL.createObjectURL(new Blob([arr], { type: mime }));
            CA.blobs.push(url); return { url, mime };
        } catch (_) { return { url: dataUrl, mime: '' }; }
    }

    function revoke() { CA.blobs.forEach(u => URL.revokeObjectURL(u)); CA.blobs = []; }

    function showDoc(i) {
        const c = CA.current; if (!c) return;
        const a = (c.attachments || [])[i], v = $('capViewer'); if (!a || !v) return;
        document.querySelectorAll('.cap-file').forEach((b, k) => b.classList.toggle('active', k === i));
        const { url, mime } = blobUrl(a.data);
        const pdf = mime === 'application/pdf' || /.pdf$/i.test(a.name), img = mime.startsWith('image/');
        v.innerHTML = `
            <div class="cap-viewer-tools">
                <span>${E(a.name)}</span>
                <a href="${E(url)}" target="_blank" rel="noopener">↗ Open in new tab</a>
                <a href="${E(url)}" download="${E(a.name)}">⬇ Download</a>
            </div>
            ${pdf ? `<iframe src="${E(url)}" title="${E(a.name)}"></iframe>`
                : img ? `<div class="cap-imgwrap"><img src="${E(url)}" alt="${E(a.name)}"></div>`
                : `<div class="cap-nopreview">📄<p>Preview haipatikani kwa aina hii ya faili (Word).</p><a class="ca-btn pri" style="text-decoration:none;display:inline-block;" href="${E(url)}" download="${E(a.name)}">⬇ Download to read</a></div>`}`;
    }

    function tab(name) {
        document.querySelectorAll('.cap-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
        document.querySelectorAll('.cap-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === name));
    }

    function renderPage(c) {
        revoke();
        CA.current = c;
        CA.canDecide = c.status === ME;
        const o = (c.orders || [])[0], files = c.attachments || [];
        const bad = c.recommendation === 'not-recommended' || c.riskLevel === 'high';
        const ck = c.checklist ? Object.entries(CHECKLIST).map(([k, l]) => `<div class="cap-ck ${c.checklist[k] ? 'y' : 'n'}">${c.checklist[k] ? '✔' : '✖'} ${E(l)}</div>`).join('') : '';
        const hasOpinion = c.legalAnalysis || c.riskLevel;
        const hist = (c.events || []).length ? `<div class="cap-tl">${c.events.map(x => `
            <div>
                <b>${E(ACTION[x.action] || x.action)}</b>
                <small>${E(x.actorName || '—')}${x.actorRole ? ' (' + E(x.actorRole) + ')' : ''} · ${dt(x.createdAt)}</small>
                ${x.note ? `<div class="cap-note">${E(x.note)}</div>` : ''}
            </div>`).join('')}</div>` : '<div class="ca-empty">No history yet.</div>';

        $('capPage').innerHTML = `
            <div class="cap-top">
                <button type="button" class="cap-back" onclick="caBack()">← Back</button>
                <div class="cap-headtxt">
                    <div class="cap-eyebrow">${CA.canDecide ? '⚖️ Decision needed' : '📋 Contract details'} · ${E(c.contractId)}${c.revision > 1 ? ' · Revision ' + c.revision : ''}</div>
                    <h2>${E(c.party)}</h2>
                    <div class="cap-pills">
                        ${pill(STATUS, c.isExpired ? 'cancelled' : c.status)}
                        ${c.riskLevel ? pill(RISK, c.riskLevel) : ''}
                        ${c.recommendation ? pill(REC, c.recommendation) : ''}
                        <span class="ca-muted" style="font-size:13px;">${E(c.type)}</span>
                    </div>
                </div>
            </div>
            <div class="cap-stats">
                <div><span>Contract value</span><b>${money(c.value)}</b></div>
                <div><span>Credit limit</span><b>${money(c.creditLimit)}</b></div>
                <div><span>Payment terms</span><b>${c.paymentTermsDays ? c.paymentTermsDays + ' days' : '—'}</b></div>
                <div><span>Validity</span><b>${dt(c.startDate)} → ${dt(c.endDate)}</b></div>
                <div><span>Post-paid order</span><b>${o ? E(o.orderId) : '—'}</b><small>${o ? money(o.totalAmount) : ''}</small></div>
            </div>
            ${bad ? `<div class="cap-alert bad">⚠ Legal ${c.recommendation === 'not-recommended' ? 'does not recommend approving this contract' : 'rated this contract high risk'}. Soma uchambuzi kabla ya kuamua.</div>` : ''}
            <div class="cap-grid">
                <div class="cap-left">
                    <div class="cap-tabs">
                        <button type="button" class="cap-tab active" data-tab="doc" onclick="capTab('doc')">📄 Document${files.length ? ` (${files.length})` : ''}</button>
                        <button type="button" class="cap-tab" data-tab="details" onclick="capTab('details')">📋 Details</button>
                        <button type="button" class="cap-tab" data-tab="history" onclick="capTab('history')">🕒 History (${(c.events || []).length})</button>
                    </div>
                    <div class="cap-pane active" data-pane="doc">
                        ${files.length ? `<div class="cap-files">${files.map((a, i) => `<button type="button" class="cap-file" onclick="capShowDoc(${i})">📎 ${E(a.name)}</button>`).join('')}</div><div class="cap-viewer" id="capViewer"></div>` : '<div class="ca-empty">📭 No document was uploaded with this contract.</div>'}
                    </div>
                    <div class="cap-pane" data-pane="details">
                        ${row('Customer', E(c.party))}
                        ${row('Contract type', E(c.type))}
                        ${row('Phone / Email', E(c.customerPhone || '—') + ' · ' + E(c.customerEmail || '—'))}
                        ${row('Prepared by (Finance)', E(c.requestedByName || '—') + ' · ' + dt(c.requestedAt))}
                        ${o ? row('Customer on order', E(o.customerName || '—')) : ''}
                        <div class="cap-card-title" style="margin-top:14px;">Terms / details</div>
                        <div class="cap-note">${E(c.details || 'No details provided.')}</div>
                    </div>
                    <div class="cap-pane" data-pane="history">${hist}</div>
                </div>
                <div class="cap-right">
                    <div class="cap-card">
                        <div class="cap-card-title">⚖️ Legal opinion</div>
                        ${hasOpinion ? `
                            ${row('Risk', c.riskLevel ? pill(RISK, c.riskLevel) : '—')}
                            ${row('Recommendation', c.recommendation ? pill(REC, c.recommendation) : '—')}
                            ${c.reviewNotes ? `<div class="cap-card-title" style="margin-top:10px;">Summary</div><div class="cap-note">${E(c.reviewNotes)}</div>` : ''}
                            <div class="cap-note" style="margin-top:10px;">${E(c.legalAnalysis || '—')}</div>
                            ${c.conditions ? `<div class="cap-card-title" style="margin-top:10px;">Conditions</div><div class="cap-note">${E(c.conditions)}</div>` : ''}
                        ` : '<div class="ca-empty">Legal opinion not written yet.</div>'}
                    </div>
                    ${ck ? `<div class="cap-card"><div class="cap-card-title">Legal checklist</div>${ck}</div>` : ''}
                    ${c.managerNotes && c.status !== 'in-review' ? `<div class="cap-card"><div class="cap-card-title">Manager notes</div><div class="cap-note">${E(c.managerNotes)}</div></div>` : ''}
                    ${c.ceoNotes ? `<div class="cap-card"><div class="cap-card-title">CEO notes</div><div class="cap-note">${E(c.ceoNotes)}</div></div>` : ''}
                    ${CA.canDecide ? `
                        <div class="cap-card">
                            <div class="cap-card-title">Your notes <span class="ca-muted" style="text-transform:none;font-weight:500;">(optional — zinaonekana kwa timu)</span></div>
                            <textarea id="capNotes" class="cap-notes" placeholder="Maoni yako kwa Finance / timu…"></textarea>
                        </div>` : ''}
                </div>
            </div>
            ${CA.canDecide ? `
                <div class="cap-bar">
                    <div class="cap-hint">${MODE === 'ceo' ? 'Final approval — Finance atajulishwa ukiidhinisha.' : 'Ukithibitisha, mkataba unaenda kwa CEO.'}</div>
                    <div class="cap-bar-btns">
                        <button type="button" data-caact class="ca-btn red" onclick="capDecide('reject', this)">✕ Reject</button>
                        <button type="button" data-caact class="ca-btn info" onclick="capDecide('changes', this)">✏️ Request changes (Finance)</button>
                        <button type="button" data-caact class="ca-btn warn" onclick="capDecide('return', this)">↩️ Return to Legal</button>
                        <button type="button" data-caact class="ca-btn go" onclick="capMain(this)">${MODE === 'ceo' ? '✅ Approve contract' : '✅ Verify & send to CEO'}</button>
                    </div>
                </div>` : ''}`;

        go(TAB_REVIEW);
        if (files.length) showDoc(0);
    }

    function openContract(id, btn) {
        return guard('open', async () => { renderPage(await API.get(`/contracts/${id}`)); }, btn, 'Opening…');
    }

    async function back(force) {
        const notes = $('capNotes')?.value.trim();
        if (!force && CA.canDecide && notes) {
            const leave = await confirmBox({ tone: 'warn', icon: 'warn', title: 'Discard your notes?', message: 'You wrote notes but have not made a decision. Leave this page?', confirmText: 'Leave page', cancelText: 'Stay' });
            if (!leave) return;
        }
        revoke(); CA.current = null; CA.canDecide = false;
        go(TAB_LIST);
    }

    // ================================================================
    // DECISIONS
    // ================================================================
    const summary = (c) => [
        ['Contract', `${c.contractId} — ${c.party}`],
        ['Credit limit', money(c.creditLimit)],
        ['Legal risk', c.riskLevel ? RISK[c.riskLevel][0] : '—'],
        ['Recommendation', c.recommendation ? REC[c.recommendation][0] : '—']
    ];

    function mainAction(btn) {
        return guard('decision', async () => {
            const c = CA.current, notes = ($('capNotes')?.value || '').trim();
            const bad = c.recommendation === 'not-recommended' || c.riskLevel === 'high';
            const isCeo = MODE === 'ceo';
            const ok = await confirmBox({
                tone: bad ? 'warn' : 'question', icon: bad ? 'warn' : 'question',
                title: isCeo ? 'Approve this contract?' : 'Verify and send to CEO?',
                message: bad ? `Legal flagged this contract (${c.recommendation === 'not-recommended' ? 'not recommended' : 'high risk'}). Una uhakika unataka kuendelea?`
                    : isCeo ? 'Finance atajulishwa na ataweza kuachilia oda ya post-paid.' : 'Mkataba utaenda kwa CEO kwa idhini ya mwisho.',
                details: summary(c),
                confirmText: isCeo ? 'Yes, approve' : 'Yes, verify',
                cancelText: 'Review again'
            });
            if (!ok) return;
            await API.put(`/contracts/${c.id}/${isCeo ? 'ceo-decision' : 'manager-decision'}`, { decision: isCeo ? 'approve' : 'verify', notes });
            await successBox({
                title: isCeo ? 'Contract approved' : 'Sent to CEO',
                message: isCeo ? `${c.contractId} — ${c.party} imeidhinishwa. Finance amejulishwa na anaweza kuendelea na oda.` : `${c.contractId} — ${c.party} imethibitishwa na imetumwa kwa CEO.`,
                confirmText: 'Back to approvals'
            });
            back(true);
        }, btn, MODE === 'ceo' ? 'Approving…' : 'Verifying…');
    }

    const REASONS = {
        'return':  { tone: 'warn', icon: 'info', title: 'Return to Legal', msg: 'Legal itahitaji kuchambua tena. Eleza unachotaka kifafanuliwe au kirekebishwe kisheria.', ph: 'What should Legal clarify or fix…', btn: 'Return to Legal', done: 'Returned to Legal', doneMsg: 'Legal amejulishwa.' },
        'changes': { tone: 'info', icon: 'info', title: 'Request changes from Finance', msg: 'Mkataba unarudi kwa Finance ahariri na atume upya (utaanza upya kwa Legal). Eleza nini kibadilishwe.', ph: 'What must Finance change…', btn: 'Send back to Finance', done: 'Sent back to Finance', doneMsg: 'Finance amejulishwa kuhariri na kutuma upya.' },
        'reject':  { tone: 'danger', icon: 'danger', title: 'Reject this contract?', msg: 'Mkataba unakataliwa. Finance anaweza kuuhariri na kuutuma upya, au kuufuta.', ph: 'Reason for rejection…', btn: 'Reject contract', done: 'Contract rejected', doneMsg: 'Finance amejulishwa.' }
    };

    function decide(kind, btn) {
        const r = REASONS[kind];
        return guard('decision', async () => {
            const c = CA.current;
            const reason = await promptBox({
                tone: r.tone, icon: r.icon, title: r.title, message: r.msg,
                input: { min: 10, label: 'Reason', placeholder: r.ph },
                confirmText: r.btn, cancelText: 'Cancel'
            });
            if (reason === null) return;
            if (kind === 'return') {
                await API.put(`/contracts/${c.id}/${MODE === 'ceo' ? 'ceo-decision' : 'manager-decision'}`, { decision: 'return', notes: reason });
            } else {
                await API.put(`/contracts/${c.id}/${kind === 'reject' ? 'reject' : 'request-changes'}`, { reason });
            }
            await successBox({
                tone: r.tone, icon: r.icon, title: r.done,
                message: `${c.contractId} — ${c.party}: ${r.doneMsg}`,
                confirmText: 'Back to approvals'
            });
            back(true);
        }, btn, 'Sending…');
    }

    // ================================================================
    // START
    // ================================================================
    function hook() {
        if (typeof window.switchTab === 'function' && !window.switchTab.__ca) {
            const orig = window.switchTab;
            window.switchTab = function (tabId) {
                const r = orig.apply(this, arguments);
                if (tabId === TAB_LIST || tabId === TAB_ALERTS) load();
                if (tabId !== TAB_LIST && tabId !== TAB_REVIEW && tabId !== TAB_ALERTS) {
                    document.querySelectorAll('#caLegalSubmenu a').forEach(a => a.classList.remove('active'));
                }
                return r;
            };
            window.switchTab.__ca = true;
        }
    }

    window.caRefresh = (btn) => guard('refresh', async () => { await load(); toast('Refreshed', 'info'); }, btn, 'Refreshing…');
    window.caFilter = (k) => { CA.filter = k; render(); };
    window.caOpen = openContract;
    window.caBack = () => back(false);
    window.capTab = tab;
    window.capShowDoc = showDoc;
    window.capMain = mainAction;
    window.capDecide = decide;
    window.caLoad = () => load();

    function start() { inject(); hook(); load(true); setInterval(() => load(true), 120000); }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();