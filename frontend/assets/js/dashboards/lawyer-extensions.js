// ================================================================
// MAK DC INVESTMENT — LAWYER DASHBOARD EXTENSIONS (V2.5 MODERN UI)
// 06 Debt Recovery | 07 Regulatory & SPV Vault | 08 Cases & Claims | 09 Templates
// ================================================================
(function () {
    'use strict';

    // ============================================================
    // 1. STATE
    // ============================================================
    const LX_EXT = {
        debts: [],
        vault: [],
        cases: [],
        templates: [],
        debtFilter: 'overdue',
        vaultSub: 'licenses',
        caseFilter: 'active',
        tplFilter: '',
        blobs: []
    };

    // ============================================================
    // 2. CONSTANTS / META
    // ============================================================
    const AUTH_META = {
        'BRELA': ['BRELA (Companies Registry)', 'blue'],
        'TBS':   ['TBS (Standards & Quality)', 'green'],
        'NEMC':  ['NEMC (Environment)', 'teal'],
        'OSHA':  ['OSHA (Workplace Safety)', 'orange'],
        'TRA':   ['TRA (Tax Clearance)', 'purple'],
        'LG':    ['Makete DC / Business License', 'indigo'],
        'OTHER': ['Other Regulatory Body', 'gray']
    };

    const GOV_CAT = {
        'board-resolution':  'Board Resolution',
        'council-directive': 'Makete DC Council Approval',
        'incorporation':     'Incorporation & MEMARTS',
        'land-title':        'Title Deed / Quarry Lease'
    };

    const CASE_CAT = {
        'debt-suit':     'Debt Recovery Suit',
        'product-claim': 'Product / Defect Claim',
        'cma-labor':     'Labor Dispute (CMA - Tume ya Usuluhishi)',
        'land-quarry':   'Land / Quarry Dispute',
        'commercial':    'Commercial Dispute',
        'other':         'Other Legal Matter'
    };

    const CASE_STATUS = {
        'open':      ['Open / Filing', 'blue'],
        'hearing':   ['In Court / Hearing', 'orange'],
        'mediation': ['Mediation / Settlement', 'purple'],
        'judgment':  ['Judgment / Ruling', 'indigo'],
        'closed':    ['Closed / Resolved', 'green']
    };

    const TPL_CAT = {
        'postpaid':   'Post-paid Credit Agreement',
        'cash-sale':  'Cash Supply Contract',
        'supplier':   'Supplier / Quarry Lease',
        'employment': 'Employment Contract',
        'notice':     'Demand / Legal Notice',
        'other':      'General Legal Form'
    };

    // ============================================================
    // 3. HELPERS
    // ============================================================
    const $ = (id) => document.getElementById(id);

    const E = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));

    const money = (v) => (v === null || v === undefined || v === '')
        ? '—'
        : 'TSh ' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });

    const dt = (d) => d
        ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : '—';

    const daysDiff = (d) => d
        ? Math.ceil((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000)
        : null;

    // ============================================================
    // 4. TOAST / CONFIRM / GUARD
    // ============================================================
    function lxToast(message, type) {
        if (typeof window.toast === 'function') {
            try { return window.toast(message, type); } catch (_) {}
        }
        let box = $('lxToasts');
        if (!box) {
            box = document.createElement('div');
            box.id = 'lxToasts';
            box.style.cssText = 'position:fixed;top:84px;right:20px;z-index:100001;display:flex;flex-direction:column;gap:10px;pointer-events:none;';
            document.body.appendChild(box);
        }
        const t = document.createElement('div');
        const colors = { success: '#16a34a', error: '#dc2626', info: '#2563eb', warning: '#f59e0b' };
        t.style.cssText = 'background:#0f172a;color:#fff;padding:12px 18px;border-radius:12px;font-size:13px;font-weight:600;box-shadow:0 10px 30px rgba(0,0,0,.25);border-left:5px solid ' + (colors[type] || colors.success) + ';opacity:0;transform:translateX(30px);transition:all .25s;max-width:360px;';
        t.textContent = message;
        box.appendChild(t);
        requestAnimationFrame(() => { t.style.opacity = '1'; t.style.transform = 'none'; });
        setTimeout(() => {
            t.style.opacity = '0';
            t.style.transform = 'translateX(30px)';
            setTimeout(() => t.remove(), 250);
        }, 3600);
    }

    async function lxConfirm(cfg) {
        if (typeof window.confirmBox === 'function') {
            try { return await window.confirmBox(cfg); } catch (_) {}
        }
        return window.confirm(cfg.title || 'Are you sure?');
    }

    const LX_LOCKS = new Set();
    async function lxGuard(key, fn, btn, label) {
        if (LX_LOCKS.has(key)) return undefined;
        LX_LOCKS.add(key);
        let restore = () => {};
        if (btn) {
            const html = btn.innerHTML;
            const was = btn.disabled;
            btn.disabled = true;
            btn.innerHTML = `<span style="display:inline-block;width:12px;height:12px;border:2px solid rgba(255,255,255,.4);border-top-color:#fff;border-radius:50%;animation:lxspin .7s linear infinite;vertical-align:-2px;"></span> ${label || 'Please wait…'}`;
            restore = () => { btn.innerHTML = html; btn.disabled = was; };
        }
        try {
            return await fn();
        } catch (err) {
            lxToast('⚠ ' + (err && err.message ? err.message : err), 'error');
        } finally {
            LX_LOCKS.delete(key);
            restore();
        }
    }

    function blobUrl(dataUrl) {
        try {
            const [head, b64] = dataUrl.split(',');
            const mime = (head.match(/:(.*?);/) || [])[1] || 'application/octet-stream';
            const bin = atob(b64), arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            const url = URL.createObjectURL(new Blob([arr], { type: mime }));
            LX_EXT.blobs.push(url);
            return { url, mime };
        } catch (_) {
            return { url: dataUrl, mime: '' };
        }
    }

    // ============================================================
    // 5. EXTENSION CSS
    // ============================================================
    const EXT_CSS = `
    @keyframes lxspin{to{transform:rotate(360deg)}}
    .lxm-hero{background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 60%,#0284c7 100%);border-radius:18px;padding:24px 28px;color:#fff;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:20px;box-shadow:0 12px 28px rgba(15,23,42,.16);position:relative;overflow:hidden}
    .lxm-hero::after{content:'';position:absolute;right:-40px;top:-40px;width:190px;height:190px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.14),transparent 70%);pointer-events:none}
    .lxm-eyebrow{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1.2px;color:#93c5fd;margin-bottom:4px}
    .lxm-hero h2{margin:0 0 6px;font-size:22px;font-weight:900;color:#fff;letter-spacing:-.3px}
    .lxm-hero p{margin:0;font-size:13px;color:rgba(255,255,255,.84);max-width:600px;line-height:1.5}
    .lxm-hero-btns{display:flex;gap:10px;align-items:center;flex-wrap:wrap;z-index:1}
    .lxm-hbtn{border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.14);color:#fff;border-radius:10px;padding:9px 16px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit;transition:all .15s}
    .lxm-hbtn:hover{background:rgba(255,255,255,.24);transform:translateY(-1px)}
    .lxm-hbtn.solid{background:#22c55e;border-color:#22c55e;color:#fff;box-shadow:0 4px 12px rgba(34,197,94,.35)}
    .lxm-hbtn.solid:hover{background:#16a34a}
    .lxm-panel{background:#fff;border-radius:16px;padding:20px 22px;border:1px solid #e2e8f0;box-shadow:0 4px 18px rgba(15,23,42,.04)}
    .lxm-bar{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid #f1f5f9}
    .lxm-search{padding:9px 14px;border-radius:10px;border:1.5px solid #e2e8f0;font-size:13px;font-family:inherit;min-width:230px;background:#f8fafc}
    .lxm-search:focus{outline:none;border-color:#2563eb;background:#fff}
    .lx-kpi{background:#fff;border-radius:16px;padding:16px 18px;border:1px solid #e2e8f0;box-shadow:0 4px 14px rgba(15,23,42,.04);transition:all .18s}
    .lx-kpi:hover{transform:translateY(-2px);box-shadow:0 10px 24px rgba(15,23,42,.08)}
    .lx-kpi.blue{border-top:4px solid #2563eb}
    .lx-kpi.red{border-top:4px solid #dc2626}
    .lx-kpi.orange{border-top:4px solid #f59e0b}
    .lx-kpi.purple{border-top:4px solid #7c3aed}
    .lx-kpi.green{border-top:4px solid #16a34a}
    .lx-kpi.indigo{border-top:4px solid #4338ca}
    .lx-kpi.teal{border-top:4px solid #0f766e}
    .lx-kpi.gray{border-top:4px solid #94a3b8}
    .lx-kpi-top{display:flex;align-items:center;gap:8px}
    .lx-kpi-ico{font-size:18px}
    .lx-kpi-label{font-size:11px;font-weight:800;text-transform:uppercase;color:#64748b;letter-spacing:.5px}
    .lx-kpi-num{font-size:26px;font-weight:900;color:#0f172a;line-height:1.1;margin-top:6px}
    .lx-kpi-sub{font-size:11.5px;color:#94a3b8;margin-top:2px}
    .lx-chips{display:flex;gap:8px;flex-wrap:wrap}
    .lx-chip{border:1px solid #e2e8f0;background:#fff;border-radius:99px;padding:7px 15px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;color:#475569;transition:all .15s}
    .lx-chip:hover{background:#f8fafc;border-color:#cbd5e1}
    .lx-chip.active{background:#0f172a;color:#fff;border-color:#0f172a}
    .lx-pill{display:inline-block;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:800;background:#e5e7eb;color:#4b5563;white-space:nowrap}
    .lx-pill.blue{background:#dbeafe;color:#1d4ed8}
    .lx-pill.red{background:#fee2e2;color:#b91c1c}
    .lx-pill.orange{background:#ffedd5;color:#c2410c}
    .lx-pill.green{background:#dcfce7;color:#15803d}
    .lx-pill.purple{background:#ede9fe;color:#6d28d9}
    .lx-pill.gray{background:#f1f5f9;color:#64748b}
    .lx-pill.teal{background:#ccfbf1;color:#0f766e}
    .lx-pill.indigo{background:#e0e7ff;color:#4338ca}
    .lx-muted{color:#94a3b8;font-size:11.5px}
    .lx-empty{text-align:center;color:#64748b;padding:44px 16px;font-size:13px}
    .lxd-overlay{position:fixed;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:100000;padding:20px;opacity:0;transition:opacity .18s}
    .lxd-overlay.in{opacity:1}
    .lxd-box{background:#fff;border-radius:18px;max-width:480px;width:100%;padding:24px;box-shadow:0 30px 70px rgba(0,0,0,.35);position:relative}
    .lxd-box h3{margin:0 0 8px;font-size:18px;color:#0f172a}
    .lx-lbl{display:block;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:#475569;margin-bottom:4px}
    .lx-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .lxd-err{color:#dc2626;font-size:12px;min-height:16px;margin-top:6px}
    .lxd-actions{display:flex;gap:10px;justify-content:flex-end;margin-top:16px}
    .lxd-btn{border:none;border-radius:10px;padding:10px 20px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit}
    .lxd-btn.ghost{background:#f1f5f9;color:#334155}
    .lxd-btn.success{background:#16a34a;color:#fff}
    .lxd-btn.info{background:#2563eb;color:#fff}
    .lxd-btn.danger{background:#dc2626;color:#fff}
    .tpl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px}
    .tpl-card{background:#fff;border:1.5px solid #e2e8f0;border-top:4px solid #2563eb;border-radius:14px;padding:18px 20px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;transition:all .18s;box-shadow:0 4px 12px rgba(15,23,42,.03)}
    .tpl-card:hover{transform:translateY(-2px);box-shadow:0 12px 24px rgba(15,23,42,.08);border-color:#cbd5e1}
    .tpl-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .tpl-ver{font-family:monospace;font-size:11px;font-weight:800;padding:3px 9px;border-radius:6px;background:#f1f5f9;color:#334155}
    .tpl-title{font-size:16px;font-weight:800;color:#0f172a;margin:6px 0 4px;line-height:1.35}
    .tpl-desc{font-size:12.5px;color:#475569;line-height:1.5}
    .tpl-meta{font-size:11px;color:#94a3b8;display:flex;align-items:center;gap:6px}
    .tpl-actions{display:flex;gap:6px;flex-wrap:wrap;padding-top:12px;border-top:1px solid #f1f5f9}
    .tpl-btn{border:1px solid #cbd5e1;background:#fff;color:#334155;padding:7px 11px;border-radius:8px;font-size:11.5px;font-weight:700;cursor:pointer;font-family:inherit;text-decoration:none;display:inline-flex;align-items:center;gap:4px;transition:all .15s}
    .tpl-btn:hover{background:#f1f5f9;color:#0f172a}
    .tpl-btn.pri{background:#0f172a;border-color:#0f172a;color:#fff}
    .tpl-btn.pri:hover{background:#1e293b}
    .tpl-btn.del{color:#dc2626;border-color:#fecaca;margin-left:auto}
    .tpl-btn.del:hover{background:#fef2f2}
    .tpl-pv-box{background:#fff;border-radius:18px;max-width:860px;width:100%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 30px 70px rgba(0,0,0,.4)}
    .tpl-pv-head{background:#0f172a;color:#fff;padding:16px 22px;display:flex;justify-content:space-between;align-items:center;gap:12px}
    .tpl-pv-body{flex:1;overflow:auto;background:#f8fafc;min-height:460px}
    .tpl-pv-body iframe{width:100%;height:72vh;border:0;display:block}
    .lx-row{display:flex;justify-content:space-between;gap:12px;padding:12px 14px;border-radius:12px;background:#fff;border:1px solid #e2e8f0;margin-bottom:8px;cursor:pointer;transition:all .15s}
    .lx-row:hover{background:#f8fafc;border-color:#cbd5e1}
    .lx-row-main{flex:1;min-width:0}
    .lx-row-title{font-weight:800;color:#0f172a;font-size:13.5px}
    .lx-row-sub{color:#64748b;font-size:12px;margin-top:2px}
    .lx-row-side{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0}
    .lx-alert{border-radius:12px;padding:12px 15px;font-size:13px;margin-bottom:16px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155}
    `;

    // ============================================================
    // 6. INJECT SIDEBAR + TABS
    // ============================================================
    function injectExtensions() {
        if ($('tabDebts')) return;

        const st = document.createElement('style');
        st.textContent = EXT_CSS;
        document.head.appendChild(st);

        const nav = document.querySelector('.sidebar-nav');
        if (nav) {
            const links = [
                { tab: 'tabDebts',     num: '06', icon: '⚠️', label: 'Debt Recovery',     badge: 'navDebtBadge' },
                { tab: 'tabVault',     num: '07', icon: '🏛️', label: 'Regulatory & SPV',  badge: 'navVaultBadge' },
                { tab: 'tabCases',     num: '08', icon: '⚖️', label: 'Cases & Claims',    badge: 'navCaseBadge' },
                { tab: 'tabTemplates', num: '09', icon: '📄', label: 'Legal Templates',   badge: null }
            ];

            const allLink = nav.querySelector('a[data-tab="tabAll"]') || nav.querySelector('a:last-of-type');
            let anchor = allLink;

            links.forEach(l => {
                const a = document.createElement('a');
                a.href = '#';
                a.setAttribute('data-tab', l.tab);
                a.setAttribute('data-tooltip', l.label);
                // ✅ FIXED: backtick + correct quotes
                a.setAttribute('onclick', `switchTab('${l.tab}'); return false;`);
                a.innerHTML =
                    `<span style="font-size:17px;">${l.icon}</span>` +
                    `<span class="nav-text">${l.label}</span>` +
                    `<span class="nav-num">${l.num}</span>` +
                    (l.badge ? `<span class="nav-badge" id="${l.badge}" style="display:none;background:#dc2626;">0</span>` : '');

                if (anchor && anchor.parentNode === nav) {
                    anchor.after(a);
                    anchor = a;
                } else {
                    nav.appendChild(a);
                }
            });
        }

        const host = $('tabAll')?.parentElement || document.querySelector('.main-content') || document.body;

        // 06: DEBT RECOVERY
        const secDebts = document.createElement('div');
        secDebts.id = 'tabDebts';
        secDebts.className = 'tab-content';
        secDebts.innerHTML = `
        <div class="lxm-hero">
            <div>
                <div class="lxm-eyebrow">⚠️ Credit Enforcement &amp; Collections</div>
                <h2>Debt Recovery &amp; Default Notices</h2>
                <p>Monitor post-paid credit receivables, generate statutory Demand Notices, and suspend defaulting credit facilities.</p>
            </div>
            <div class="lxm-hero-btns">
                <button type="button" class="lxm-hbtn" onclick="lxLoadAllExtensions()">🔄 Sync Receivables</button>
            </div>
        </div>
        <div id="debtKpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:14px;margin-bottom:18px;"></div>
        <div class="lxm-panel">
            <div class="lxm-bar">
                <div id="debtChips" class="lx-chips"></div>
                <input type="search" id="searchDebts" class="lxm-search" placeholder="🔍 Search customer, order, contract…" oninput="lxRenderDebts()">
            </div>
            <div id="debtsContainer"><div class="lx-empty">⏳ Loading post-paid receivables…</div></div>
        </div>`;
        host.appendChild(secDebts);

        // 07: REGULATORY & SPV VAULT
        const secVault = document.createElement('div');
        secVault.id = 'tabVault';
        secVault.className = 'tab-content';
        secVault.innerHTML = `
        <div class="lxm-hero">
            <div>
                <div class="lxm-eyebrow">🏛️ Statutory &amp; Municipal Governance</div>
                <h2>Regulatory &amp; Makete DC SPV Vault</h2>
                <p>Centralized compliance register for BRELA, TBS, NEMC, OSHA &amp; TRA licenses alongside Board Resolutions and quarry/title deeds.</p>
            </div>
            <div class="lxm-hero-btns">
                <button type="button" class="lxm-hbtn" onclick="lxOpenVaultModal('resolution')">+ Add Resolution / Deed</button>
                <button type="button" class="lxm-hbtn solid" onclick="lxOpenVaultModal('license')">+ Add License / Permit</button>
            </div>
        </div>
        <div id="vaultKpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:14px;margin-bottom:18px;"></div>
        <div class="lxm-panel">
            <div class="lxm-bar">
                <div class="lx-chips">
                    <button type="button" class="lx-chip active" data-vtab="licenses" onclick="lxSwitchVaultSub('licenses')">📜 Licenses &amp; Statutory Filings</button>
                    <button type="button" class="lx-chip" data-vtab="governance" onclick="lxSwitchVaultSub('governance')">🏛️ Board &amp; SPV Governance</button>
                </div>
            </div>

            <div id="vaultLicPane">
                <div class="lxm-bar">
                    <div class="lx-chips">
                        <select id="filterVaultSt" class="lxm-search" style="min-width:160px;" onchange="lxRenderVault()">
                            <option value="">All statuses</option>
                            <option value="active">Active</option>
                            <option value="expiring">Expiring ≤ 30d</option>
                            <option value="expired">Expired</option>
                        </select>
                    </div>
                    <input type="search" id="searchVaultLic" class="lxm-search" placeholder="🔍 Search licenses…" oninput="lxRenderVault()">
                </div>
                <div id="vaultLicContainer"><div class="lx-empty">⏳ Loading licenses…</div></div>
            </div>

            <div id="vaultGovPane" style="display:none;">
                <div class="lxm-bar">
                    <div class="lx-chips">
                        <select id="filterVaultCat" class="lxm-search" style="min-width:200px;" onchange="lxRenderVault()">
                            <option value="">All categories</option>
                            ${Object.entries(GOV_CAT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                        </select>
                    </div>
                    <input type="search" id="searchVaultGov" class="lxm-search" placeholder="🔍 Search governance records…" oninput="lxRenderVault()">
                </div>
                <div id="vaultGovContainer"><div class="lx-empty">⏳ Loading governance records…</div></div>
            </div>
        </div>`;
        host.appendChild(secVault);

        // 08: CASES & CLAIMS
        const secCases = document.createElement('div');
        secCases.id = 'tabCases';
        secCases.className = 'tab-content';
        secCases.innerHTML = `
        <div class="lxm-hero">
            <div>
                <div class="lxm-eyebrow">⚖️ Litigation &amp; Dispute Docket</div>
                <h2>Cases, Claims &amp; Tribunal Tracker</h2>
                <p>Manage commercial suits, CMA labor disputes, land/quarry matters, and formal customer product claims with hearing alerts.</p>
            </div>
            <div class="lxm-hero-btns">
                <button type="button" class="lxm-hbtn solid" onclick="lxOpenCaseModal()">+ Register New Case / Claim</button>
            </div>
        </div>
        <div id="caseKpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:14px;margin-bottom:18px;"></div>
        <div class="lxm-panel">
            <div class="lxm-bar">
                <div id="caseChips" class="lx-chips"></div>
                <input type="search" id="searchCases" class="lxm-search" placeholder="🔍 Search cases, parties, forum…" oninput="lxRenderCases()">
            </div>
            <div id="casesContainer"><div class="lx-empty">⏳ Loading legal cases…</div></div>
        </div>`;
        host.appendChild(secCases);

        // 09: LEGAL TEMPLATES
        const secTpl = document.createElement('div');
        secTpl.id = 'tabTemplates';
        secTpl.className = 'tab-content';
        secTpl.innerHTML = `
        <div class="lxm-hero">
            <div>
                <div class="lxm-eyebrow">📄 Standardized Legal Instruments</div>
                <h2>Standard Legal Templates Library</h2>
                <p>Maintain version-controlled contract templates &amp; legal forms shared directly with Finance and Sales teams.</p>
            </div>
            <div class="lxm-hero-btns">
                <button type="button" class="lxm-hbtn solid" onclick="lxOpenTemplateModal()">+ Upload New Template</button>
            </div>
        </div>
        <div class="lxm-panel">
            <div class="lxm-bar">
                <div class="lx-chips">
                    <select id="filterTplCat" class="lxm-search" style="min-width:200px;" onchange="lxRenderTemplates()">
                        <option value="">All categories</option>
                        ${Object.entries(TPL_CAT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                    </select>
                </div>
                <input type="search" id="searchTemplates" class="lxm-search" placeholder="🔍 Search templates…" oninput="lxRenderTemplates()">
            </div>
            <div id="templatesContainer"><div class="lx-empty">⏳ Loading templates…</div></div>
        </div>`;
        host.appendChild(secTpl);
    }

    // ============================================================
    // 7. DATA LOADER
    // ============================================================
    async function loadAllExtensions() {
        try {
            const [debts, vault, cases, templates] = await Promise.all([
                API.getPostpaidDebts().catch(() => []),
                API.getLegalVault().catch(() => []),
                API.getLegalCases().catch(() => []),
                API.getLegalTemplates().catch(() => [])
            ]);

            LX_EXT.debts     = debts     || [];
            LX_EXT.vault     = vault     || [];
            LX_EXT.cases     = cases     || [];
            LX_EXT.templates = templates || [];

            renderDebts();
            renderVault();
            renderCases();
            renderTemplates();
            renderModernOverview();
        } catch (err) {
            console.error('Legal extensions load error:', err);
        }
    }

    // ============================================================
    // 8. DEBT RECOVERY
    // ============================================================
    function renderDebts() {
        const overdue   = LX_EXT.debts.filter(d => d.debtStatus === 'overdue');
        const within    = LX_EXT.debts.filter(d => d.debtStatus === 'within-terms');
        const totalOverdueAmt    = overdue.reduce((s, d) => s + Number(d.balance || 0), 0);
        const totalActiveCredit  = [...overdue, ...within].reduce((s, d) => s + Number(d.balance || 0), 0);

        const badge = $('navDebtBadge');
        if (badge) {
            badge.textContent = overdue.length;
            badge.style.display = overdue.length ? '' : 'none';
        }

        if ($('debtKpis')) {
            const kpis = [
                ['🚨', 'Overdue Accounts', overdue.length, `Owed: ${money(totalOverdueAmt)}`, overdue.length ? 'red' : 'gray'],
                ['⏳', 'Within Credit Terms', within.length, 'Active post-paid deliveries', 'blue'],
                ['💰', 'Total Unpaid Credit', money(totalActiveCredit), 'Across all open post-paid orders', 'orange'],
                ['✅', 'Settled / Paid', LX_EXT.debts.filter(d => d.debtStatus === 'settled').length, 'Completed in full', 'green']
            ];

            $('debtKpis').innerHTML = kpis.map(k => `
                <div class="lx-kpi ${k[4]}">
                    <div class="lx-kpi-top"><span class="lx-kpi-ico">${k[0]}</span><span class="lx-kpi-label">${k[1]}</span></div>
                    <div class="lx-kpi-num">${k[2]}</div>
                    <div class="lx-kpi-sub">${E(k[3])}</div>
                </div>`).join('');
        }

        if ($('debtChips')) {
            const chips = [
                ['overdue',     `Overdue (${overdue.length})`],
                ['within-terms', `Within terms (${within.length})`],
                ['settled',     'Settled'],
                ['all',         'All Post-paid']
            ];
            $('debtChips').innerHTML = chips.map(([k, l]) => `
                <button type="button" class="lx-chip ${LX_EXT.debtFilter === k ? 'active' : ''}" onclick="lxSetDebtFilter('${k}')">${l}</button>
            `).join('');
        }

        const q = ($('searchDebts')?.value || '').trim().toLowerCase();
        let rows = LX_EXT.debts.filter(d =>
            !q || (d.customerName + ' ' + d.orderId + ' ' + (d.contract?.contractId || '')).toLowerCase().includes(q)
        );
        if (LX_EXT.debtFilter !== 'all') {
            rows = rows.filter(d => d.debtStatus === LX_EXT.debtFilter);
        }
        rows.sort((a, b) => (b.daysOverdue || 0) - (a.daysOverdue || 0));

        const container = $('debtsContainer');
        if (!container) return;

        if (!rows.length) {
            container.innerHTML = '<div class="lx-empty">🎉 No accounts match this filter.</div>';
            return;
        }

        const bodyRows = rows.map(d => {
            let stPill;
            if (d.debtStatus === 'overdue') {
                stPill = `<span class="lx-pill red">${d.daysOverdue}d Overdue</span>`;
            } else if (d.debtStatus === 'within-terms') {
                stPill = `<span class="lx-pill blue">${Math.abs(d.daysOverdue)}d left</span>`;
            } else if (d.debtStatus === 'awaiting-delivery') {
                stPill = `<span class="lx-pill orange">Awaiting delivery</span>`;
            } else {
                stPill = `<span class="lx-pill green">Settled</span>`;
            }

            const lastNotice = (d.notices || [])[0];
            const noticeCell = lastNotice
                ? `<span class="lx-pill orange">${E(lastNotice.noticeNumber)}<br><small>${E(lastNotice.noticeType)} · ${dt(lastNotice.issuedAt)}</small></span>`
                : '<span class="lx-muted">None</span>';

            const actionCell = d.debtStatus !== 'settled'
                ? `<button type="button" class="lx-chip" style="background:#2563eb;color:#fff;border-color:#2563eb;" onclick="lxOpenNoticeModal('${E(d.orderId)}')">📨 Issue Notice</button>`
                : '—';

            return `
            <tr>
                <td>
                    <b>${E(d.orderId)}</b><br>
                    <small class="lx-muted">${E(d.contract?.contractId || 'No contract')}</small>
                </td>
                <td>
                    <b>${E(d.customerName)}</b><br>
                    <small class="lx-muted">${E(d.phone || '')}</small>
                </td>
                <td><b style="color:#b91c1c;">${money(d.balance)}</b></td>
                <td>
                    ${dt(d.dueDate)}<br>
                    <small class="lx-muted">${d.termsDays}d terms</small>
                </td>
                <td>${stPill}</td>
                <td>${noticeCell}</td>
                <td>${actionCell}</td>
            </tr>`;
        }).join('');

        container.innerHTML = `
        <div style="overflow-x:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead>
                    <tr style="background:#f8fafc;">
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Order / Contract</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Customer</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Balance Owed</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Due Date</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Status</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Notices Issued</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Action</th>
                    </tr>
                </thead>
                <tbody>${bodyRows}</tbody>
            </table>
        </div>`;
    }

    function setDebtFilter(k) {
        LX_EXT.debtFilter = k;
        renderDebts();
    }

    function openNoticeModal(orderId) {
        const d = LX_EXT.debts.find(x => x.orderId === orderId);
        if (!d) return;

        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
        <div class="lxd-box">
            <h3>📨 Issue Legal Debt Notice</h3>
            <p style="font-size:13px;color:#475569;margin:0 0 14px;">
                Order <b>${E(d.orderId)}</b> — <b>${E(d.customerName)}</b> (Balance: ${money(d.balance)})
            </p>

            <div style="display:grid;gap:10px;">
                <div>
                    <label class="lx-lbl">Action / Notice Type *</label>
                    <select id="dnType" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                        <option value="demand-1">1st Formal Demand Notice (7–14 Days)</option>
                        <option value="final-warning">Final Statutory Warning Before Litigation</option>
                        <option value="settlement">Deed of Settlement / Installment Plan</option>
                        <option value="suspend">Suspend Credit Facility (Default)</option>
                    </select>
                </div>
                <div>
                    <label class="lx-lbl">Grace Period (Days to Pay)</label>
                    <input type="number" id="dnGrace" value="14" min="1" max="90" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                </div>
                <div>
                    <label class="lx-lbl">Legal Terms / Summary Notes *</label>
                    <textarea id="dnNotes" rows="3" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;" placeholder="Describe the legal basis, demanded amounts, and any prior communication…"></textarea>
                </div>
                <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;">
                    <input type="checkbox" id="dnSuspend"> Suspend credit facility until settled
                </label>
            </div>

            <div class="lxd-err" id="dnErr"></div>
            <div class="lxd-actions">
                <button type="button" class="lxd-btn ghost" id="dnCancel">Cancel</button>
                <button type="button" class="lxd-btn success" id="dnSend">📨 Record &amp; Print Notice</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        $('dnCancel').onclick = () => ov.remove();
        $('dnSend').onclick = async () => {
            const notes = $('dnNotes').value.trim();
            if (notes.length < 5) {
                $('dnErr').textContent = '⚠ Please enter legal notes or demand terms.';
                return;
            }

            await lxGuard('issue-dn', async () => {
                const notice = await API.issueDebtNotice(orderId, {
                    noticeType: $('dnType').value,
                    graceDays: $('dnGrace').value,
                    notes,
                    suspendContract: $('dnSuspend').checked
                });
                ov.remove();
                lxToast(`✅ Notice ${notice.noticeNumber} issued`, 'success');
                printDemandNoticeLetter(d, notice);
                await loadAllExtensions();
                if (typeof loadLawyerDashboard === 'function') loadLawyerDashboard();
            }, $('dnSend'), 'Issuing…');
        };
    }

    function printDemandNoticeLetter(debt, notice) {
        const win = window.open('', '_blank');
        if (!win) return;
        win.document.write(`
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Demand Notice ${E(notice.noticeNumber)}</title>
<style>
    body{font-family:Georgia,serif;max-width:740px;margin:40px auto;line-height:1.6;color:#111}
    .hdr{text-align:center;border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:24px}
    .meta{display:flex;justify-content:space-between;margin-bottom:20px;font-size:14px}
    .box{background:#f8fafc;border:1px solid #cbd5e1;padding:14px;margin:18px 0}
    .sign{margin-top:40px}
</style>
</head>
<body>
    <div class="hdr">
        <h2 style="margin:0;">MAK DC INVESTMENT COMPANY LIMITED</h2>
        <div style="font-size:12px;letter-spacing:.5px;">Makete District Council SPV · P.O. Box Makete, Njombe, Tanzania</div>
    </div>

    <div class="meta">
        <div>
            <b>REF:</b> ${E(notice.noticeNumber)}<br>
            <b>ORDER:</b> ${E(debt.orderId)}<br>
            <b>CONTRACT:</b> ${E(debt.contract?.contractId || 'N/A')}
        </div>
        <div style="text-align:right;">
            <b>DATE:</b> ${dt(notice.issuedAt)}
        </div>
    </div>

    <div class="box">
        <b>TO:</b><br>
        ${E(debt.customerName)}<br>
        Tel: ${E(debt.phone)}<br>
        Email: ${E(debt.email)}
    </div>

    <h3 style="text-align:center;text-transform:uppercase;letter-spacing:.5px;">
        RE: STATUTORY DEMAND NOTICE FOR OUTSTANDING BALANCE OF ${money(notice.amountOwed)}
    </h3>

    <p>
        Take notice that pursuant to the supply agreement entered between yourself and MAK DC Investment Company Limited,
        you took delivery of construction materials under Order <b>${E(debt.orderId)}</b> whose payment fell due on
        <b>${dt(debt.dueDate)}</b>.
    </p>

    <table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:14px;">
        <tr><td style="padding:8px;border:1px solid #cbd5e1;">Total Order Value</td><td style="padding:8px;border:1px solid #cbd5e1;">${money(debt.totalAmount)}</td></tr>
        <tr><td style="padding:8px;border:1px solid #cbd5e1;">Amount Paid</td><td style="padding:8px;border:1px solid #cbd5e1;">${money(debt.paidAmount)}</td></tr>
        <tr><td style="padding:8px;border:1px solid #cbd5e1;"><b>Outstanding Balance Due</b></td><td style="padding:8px;border:1px solid #cbd5e1;"><b>${money(notice.amountOwed)}</b></td></tr>
        <tr><td style="padding:8px;border:1px solid #cbd5e1;">Notice Type</td><td style="padding:8px;border:1px solid #cbd5e1;">${E(notice.noticeType.toUpperCase())}</td></tr>
        <tr><td style="padding:8px;border:1px solid #cbd5e1;">Legal Particulars</td><td style="padding:8px;border:1px solid #cbd5e1;">${E(notice.notes || '')}</td></tr>
    </table>

    <p>
        You are hereby required to settle the full outstanding balance of
        <b>${money(notice.amountOwed)}</b> within <b>${notice.graceDays} days</b> from the date of this notice,
        failing which legal proceedings shall be instituted against you without further notice at your sole risk
        as to costs and interest.
    </p>

    <div class="sign">
        <p>Yours faithfully,</p>
        <p style="margin-top:60px;">___________________________</p>
        <p>For: <b>MAK DC Investment Company Limited</b></p>
    </div>

    <script>window.onload = () => window.print();</script>
</body>
</html>`);
        win.document.close();
    }

    // ============================================================
    // 9. VAULT
    // ============================================================
    function switchVaultSub(tab) {
        LX_EXT.vaultSub = tab;
        document.querySelectorAll('[data-vtab]').forEach(b => b.classList.toggle('active', b.dataset.vtab === tab));
        if ($('vaultLicPane')) $('vaultLicPane').style.display = tab === 'licenses' ? 'block' : 'none';
        if ($('vaultGovPane')) $('vaultGovPane').style.display = tab === 'governance' ? 'block' : 'none';
    }

    function renderVault() {
        const licenses   = LX_EXT.vault.filter(x => x.kind === 'license');
        const governance = LX_EXT.vault.filter(x => x.kind === 'resolution');

        let expired = 0, expiring = 0, active = 0;
        licenses.forEach(l => {
            const d = daysDiff(l.expiryDate);
            if (d !== null && d < 0) expired++;
            else if (d !== null && d <= 30) expiring++;
            else active++;
        });

        const alertTotal = expired + expiring;
        const badge = $('navVaultBadge');
        if (badge) {
            badge.textContent = alertTotal;
            badge.style.display = alertTotal ? '' : 'none';
        }

        if ($('vaultKpis')) {
            const kpis = [
                ['✅', 'Active Licenses', active, 'Compliant & valid', 'green'],
                ['⏰', 'Expiring ≤ 30d', expiring, 'Initiate renewal now', expiring ? 'orange' : 'gray'],
                ['🚨', 'Expired Licenses', expired, 'Immediate compliance risk', expired ? 'red' : 'gray'],
                ['🏛️', 'Board & SPV Docs', governance.length, 'Resolutions, Deeds & MEMARTS', 'indigo']
            ];
            $('vaultKpis').innerHTML = kpis.map(k => `
                <div class="lx-kpi ${k[4]}">
                    <div class="lx-kpi-top"><span class="lx-kpi-ico">${k[0]}</span><span class="lx-kpi-label">${k[1]}</span></div>
                    <div class="lx-kpi-num">${k[2]}</div>
                    <div class="lx-kpi-sub">${E(k[3])}</div>
                </div>`).join('');
        }

        // Licenses
        const qLic = ($('searchVaultLic')?.value || '').trim().toLowerCase();
        const fSt  = $('filterVaultSt')?.value || '';
        const licRows = licenses.filter(l => {
            const d = daysDiff(l.expiryDate);
            if (qLic && !(l.title + ' ' + (l.referenceNo || '') + ' ' + (l.authority || '')).toLowerCase().includes(qLic)) return false;
            if (fSt === 'expired')  return d !== null && d < 0;
            if (fSt === 'expiring') return d !== null && d >= 0 && d <= 30;
            if (fSt === 'active')   return d === null || d > 30;
            return true;
        }).sort((a, b) => (daysDiff(a.expiryDate) ?? 99999) - (daysDiff(b.expiryDate) ?? 99999));

        if ($('vaultLicContainer')) {
            if (!licRows.length) {
                $('vaultLicContainer').innerHTML = '<div class="lx-empty">No regulatory licenses or filings found.</div>';
            } else {
                $('vaultLicContainer').innerHTML = `
                <div style="overflow-x:auto;">
                    <table style="width:100%;border-collapse:collapse;font-size:13px;">
                        <thead>
                            <tr style="background:#f8fafc;">
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Authority</th>
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">License / Filing</th>
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Ref No.</th>
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Issued</th>
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Expiry</th>
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Status</th>
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Doc</th>
                            </tr>
                        </thead>
                        <tbody>
                        ${licRows.map(l => {
                            const d = daysDiff(l.expiryDate);
                            let stPill;
                            if (d === null)      stPill = '<span class="lx-pill gray">Perpetual</span>';
                            else if (d < 0)      stPill = `<span class="lx-pill red">Expired (${Math.abs(d)}d ago)</span>`;
                            else if (d <= 30)    stPill = `<span class="lx-pill orange">Expiring in ${d}d</span>`;
                            else                 stPill = `<span class="lx-pill green">Active (${d}d left)</span>`;

                            const docBtn = l.fileData
                                ? `<button type="button" class="lx-chip" onclick="lxPreviewVault(${l.id})">👁 Preview</button>`
                                : '—';

                            return `
                            <tr>
                                <td><b>${E(l.authority)}</b></td>
                                <td>
                                    ${E(l.title)}
                                    ${l.notes ? `<br><small class="lx-muted">${E(l.notes)}</small>` : ''}
                                </td>
                                <td>${E(l.referenceNo || '—')}</td>
                                <td>${dt(l.issueDate)}</td>
                                <td>${dt(l.expiryDate)}</td>
                                <td>${stPill}</td>
                                <td>${docBtn}</td>
                            </tr>`;
                        }).join('')}
                        </tbody>
                    </table>
                </div>`;
            }
        }

        // Governance
        const qGov = ($('searchVaultGov')?.value || '').trim().toLowerCase();
        const fCat = $('filterVaultCat')?.value || '';
        const govRows = governance.filter(g => {
            if (qGov && !(g.title + ' ' + (g.referenceNo || '') + ' ' + (g.notes || '')).toLowerCase().includes(qGov)) return false;
            if (fCat && g.category !== fCat) return false;
            return true;
        });

        if ($('vaultGovContainer')) {
            if (!govRows.length) {
                $('vaultGovContainer').innerHTML = '<div class="lx-empty">No Board Resolutions or SPV governance records found.</div>';
            } else {
                $('vaultGovContainer').innerHTML = `
                <div style="overflow-x:auto;">
                    <table style="width:100%;border-collapse:collapse;font-size:13px;">
                        <thead>
                            <tr style="background:#f8fafc;">
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Category</th>
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Subject / Resolution</th>
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Minute / Ref No.</th>
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Date Passed</th>
                                <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Doc</th>
                            </tr>
                        </thead>
                        <tbody>
                        ${govRows.map(g => `
                            <tr>
                                <td><b>${E(GOV_CAT[g.category] || g.category)}</b></td>
                                <td>
                                    ${E(g.title)}
                                    ${g.notes ? `<br><small class="lx-muted">${E(g.notes)}</small>` : ''}
                                </td>
                                <td>${E(g.referenceNo || '—')}</td>
                                <td>${dt(g.issueDate)}</td>
                                <td>${g.fileData
                                    ? `<button type="button" class="lx-chip" onclick="lxPreviewVault(${g.id})">👁 Preview Doc</button>`
                                    : 'No file'}
                                </td>
                            </tr>`).join('')}
                        </tbody>
                    </table>
                </div>`;
            }
        }
    }

    function previewVault(id) {
        const item = LX_EXT.vault.find(x => x.id === id);
        if (!item || !item.fileData) return;
        const { url, mime } = blobUrl(item.fileData);
        const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(item.fileName || '');
        const isImg = mime.startsWith('image/');

        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
        <div class="tpl-pv-box">
            <div class="tpl-pv-head">
                <div>
                    <div style="font-size:15px;font-weight:800;">📄 ${E(item.title)}</div>
                    <div style="font-size:11.5px;opacity:.75;">${E(item.fileName || '')}</div>
                </div>
                <div style="display:flex;gap:8px;align-items:center;">
                    <a class="lxm-hbtn" style="text-decoration:none;" href="${E(url)}" target="_blank" rel="noopener">↗ Open Tab</a>
                    <a class="lxm-hbtn solid" style="text-decoration:none;" href="${E(url)}" download="${E(item.fileName || 'document')}">⬇ Download</a>
                    <button type="button" class="lxm-hbtn" id="pvCloseVault">✕ Close</button>
                </div>
            </div>
            <div class="tpl-pv-body">
                ${isPdf
                    ? `<iframe src="${E(url)}" title="${E(item.title)}"></iframe>`
                    : isImg
                        ? `<div style="padding:20px;text-align:center;"><img src="${E(url)}" alt="${E(item.title)}" style="max-width:100%;max-height:70vh;border-radius:8px;"></div>`
                        : `<div style="padding:48px 24px;text-align:center;">
                            <div style="font-size:48px;margin-bottom:12px;">📝</div>
                            <div style="font-weight:800;font-size:15px;margin-bottom:6px;">Preview Not Available</div>
                            <p style="color:#64748b;font-size:13px;margin-bottom:16px;">Click below to download the file.</p>
                            <a class="lxm-hbtn solid" style="text-decoration:none;" href="${E(url)}" download="${E(item.fileName || 'document')}">⬇ Download File</a>
                           </div>`}
            </div>
        </div>`;
        document.body.appendChild(ov);
        $('pvCloseVault').onclick = () => ov.remove();
    }

    function openVaultModal(kind, existing = null) {
        const isLic = kind === 'license';
        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
        <div class="lxd-box" style="max-width:520px;">
            <h3>${existing ? '🔄 Renew License' : isLic ? '📜 Add Regulatory License / Filing' : '🏛️ Add Board / SPV Record'}</h3>
            <div style="display:grid;gap:10px;margin-top:12px;">
                ${isLic
                    ? `<div>
                        <label class="lx-lbl">Authority *</label>
                        <select id="vmAuth" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                            ${Object.entries(AUTH_META).map(([k, v]) => `<option value="${k}" ${existing?.authority === k ? 'selected' : ''}>${v[0]}</option>`).join('')}
                        </select>
                       </div>`
                    : `<div>
                        <label class="lx-lbl">Governance Category *</label>
                        <select id="vmCat" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                            ${Object.entries(GOV_CAT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                        </select>
                       </div>`}

                <div>
                    <label class="lx-lbl">Document / License Title *</label>
                    <input type="text" id="vmTitle" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                </div>
                <div>
                    <label class="lx-lbl">Certificate / Minute No.</label>
                    <input type="text" id="vmRef" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                </div>
                <div>
                    <label class="lx-lbl">${isLic ? 'Issue Date *' : 'Date Passed *'}</label>
                    <input type="date" id="vmIssue" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                </div>
                ${isLic ? `
                <div>
                    <label class="lx-lbl">Expiry Date (blank if perpetual)</label>
                    <input type="date" id="vmExpiry" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                </div>` : ''}
                <div>
                    <label class="lx-lbl">Attach Scan / PDF (Max 5MB)</label>
                    <input type="file" id="vmFile" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" style="width:100%;font-size:12px;">
                </div>
                <div>
                    <label class="lx-lbl">Notes / Conditions</label>
                    <textarea id="vmNotes" rows="2" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;"></textarea>
                </div>
            </div>
            <div class="lxd-err" id="vmErr"></div>
            <div class="lxd-actions">
                <button type="button" class="lxd-btn ghost" id="vmCancel">Cancel</button>
                <button type="button" class="lxd-btn success" id="vmSave">💾 Save Record</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        $('vmCancel').onclick = () => ov.remove();
        $('vmSave').onclick = async () => {
            const title = $('vmTitle').value.trim();
            const issueDate = $('vmIssue').value;
            if (!title || !issueDate) {
                $('vmErr').textContent = '⚠ Title and date are required.';
                return;
            }
            const file = $('vmFile').files[0];
            if (file && file.size > 5 * 1024 * 1024) {
                $('vmErr').textContent = '⚠ File must be under 5MB.';
                return;
            }

            let fileData = null, fileName = null;
            if (file) {
                fileName = file.name;
                fileData = await new Promise(r => {
                    const fr = new FileReader();
                    fr.onload = e => r(e.target.result);
                    fr.readAsDataURL(file);
                });
            }

            await lxGuard('save-vault', async () => {
                await API.createLegalVaultItem({
                    kind,
                    authority: isLic ? $('vmAuth').value : null,
                    category: !isLic ? $('vmCat').value : null,
                    title,
                    referenceNo: $('vmRef').value.trim(),
                    issueDate,
                    expiryDate: isLic ? ($('vmExpiry').value || null) : null,
                    notes: $('vmNotes').value.trim(),
                    fileName,
                    fileData,
                    renewedFromId: existing?.id || null
                });
                ov.remove();
                lxToast('✅ Saved to Regulatory & SPV Vault', 'success');
                await loadAllExtensions();
            }, $('vmSave'), 'Saving…');
        };
    }

    // ============================================================
    // 10. CASES
    // ============================================================
    function renderCases() {
        const active   = LX_EXT.cases.filter(c => c.status !== 'closed');
        const closed   = LX_EXT.cases.filter(c => c.status === 'closed');
        const upcoming = active.filter(c => {
            const d = daysDiff(c.nextHearingDate);
            return d !== null && d >= 0 && d <= 14;
        });
        const exposure = active.reduce((s, c) => s + Number(c.claimAmount || 0), 0);

        // Malalamiko mapya ya wateja (Customer Portal) ambayo bado "open" — yanasubiri hatua ya Mwanasheria
        const newClaims = active.filter(c => c.status === 'open'
            && c.category === 'product-claim'
            && /Customer Portal/i.test(c.createdByName || ''));
        const attention = new Set([...upcoming, ...newClaims]);

        const badge = $('navCaseBadge');
        if (badge) {
            badge.textContent = attention.size;
            badge.title = `${newClaims.length} new customer claim(s) · ${upcoming.length} hearing(s) within 14 days`;
            badge.style.display = attention.size ? '' : 'none';
        }

        if ($('caseKpis')) {
            const kpis = [
                ['⚖️', 'Active Cases & Claims', active.length, 'Open disputes & suits', active.length ? 'blue' : 'gray'],
                ['📅', 'Hearings ≤ 14 Days', upcoming.length, 'Upcoming court/CMA dates', upcoming.length ? 'orange' : 'gray'],
                ['💰', 'Total Claim Exposure', money(exposure), 'Active financial claims', 'purple'],
                ['✅', 'Closed / Resolved', closed.length, 'Concluded matters', 'green']
            ];
            $('caseKpis').innerHTML = kpis.map(k => `
                <div class="lx-kpi ${k[4]}">
                    <div class="lx-kpi-top"><span class="lx-kpi-ico">${k[0]}</span><span class="lx-kpi-label">${k[1]}</span></div>
                    <div class="lx-kpi-num">${k[2]}</div>
                    <div class="lx-kpi-sub">${E(k[3])}</div>
                </div>`).join('');
        }

        if ($('caseChips')) {
            const chips = [
                ['active', `Active (${active.length})`],
                ['closed', `Closed (${closed.length})`],
                ['all',    'All Matters']
            ];
            $('caseChips').innerHTML = chips.map(([k, l]) => `
                <button type="button" class="lx-chip ${LX_EXT.caseFilter === k ? 'active' : ''}" onclick="lxSetCaseFilter('${k}')">${l}</button>
            `).join('');
        }

        const q = ($('searchCases')?.value || '').trim().toLowerCase();
        let rows = LX_EXT.cases.filter(c =>
            !q || (c.caseNumber + ' ' + c.title + ' ' + c.opposingParty + ' ' + (c.courtOrForum || '') + ' ' + (c.orderId || '')).toLowerCase().includes(q)
        );
        if (LX_EXT.caseFilter === 'active') rows = rows.filter(c => c.status !== 'closed');
        if (LX_EXT.caseFilter === 'closed') rows = rows.filter(c => c.status === 'closed');

        const container = $('casesContainer');
        if (!container) return;

        if (!rows.length) {
            container.innerHTML = '<div class="lx-empty">No cases or claims recorded.</div>';
            return;
        }

        const bodyRows = rows.map(c => {
            const st = CASE_STATUS[c.status] || [c.status, 'gray'];
            const hd = daysDiff(c.nextHearingDate);
            const isWebClaim = (c.createdByName || '').includes('Customer Portal');

            return `
            <tr>
                <td>
                    <b>${E(c.caseNumber)}</b>
                    ${isWebClaim ? '<br><small class="lx-muted">🌐 Web Claim</small>' : ''}
                </td>
                <td>
                    <div style="font-weight:700;color:#0f172a;">${E(c.title)}</div>
                    <div style="font-size:11.5px;color:#64748b;">vs ${E(c.opposingParty)}</div>
                </td>
                <td>
                    ${E(c.courtOrForum || '—')}<br>
                    <small class="lx-muted">${E(c.externalCounsel || 'In-house')}</small>
                </td>
                <td><b>${money(c.claimAmount)}</b></td>
                <td>
                    ${dt(c.nextHearingDate)}
                    ${hd !== null && hd >= 0 && hd <= 14 ? `<br><span class="lx-pill orange">In ${hd}d</span>` : ''}
                </td>
                <td><span class="lx-pill ${st[1]}">${st[0]}</span></td>
                <td style="text-align:right;white-space:nowrap;">
                    <button type="button" class="action-btn primary" style="padding:6px 11px;border-radius:7px;border:none;cursor:pointer;font-size:12px;margin-right:4px;" onclick="lxOpenCaseDetails(${c.id})">👁️ Read Details</button>
                    <button type="button" style="padding:5px 10px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;cursor:pointer;font-size:12px;font-weight:700;margin-right:4px;" onclick="lxPrintCase(${c.id})" title="Print or Save as PDF">🖨️ PDF</button>
                    ${c.status === 'closed'
                        ? '<span class="lx-pill gray" style="padding:6px 10px;font-weight:700;">🔒 Closed</span>'
                        : `<button type="button" class="action-btn blue" style="padding:6px 11px;border-radius:7px;border:none;cursor:pointer;font-size:12px;background:#2563eb;color:#fff;" onclick="lxOpenCaseUpdate(${c.id})">✏️ Update</button>`}
                </td>

            </tr>`;
        }).join('');

        container.innerHTML = `
        <div style="overflow-x:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead>
                    <tr style="background:#f8fafc;">
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Case No.</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Matter / Opposing Party</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Forum / Counsel</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Claim Value</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Next Hearing</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Status</th>
                        <th style="text-align:left;padding:10px;border-bottom:2px solid #e2e8f0;">Actions</th>
                    </tr>
                </thead>
                <tbody>${bodyRows}</tbody>
            </table>
        </div>`;
    }

    function setCaseFilter(k) {
        LX_EXT.caseFilter = k;
        renderCases();
    }

    function openCaseModal() {
        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
        <div class="lxd-box" style="max-width:540px;text-align:left;">
            <h3>⚖️ Register New Case / Legal Claim</h3>
            <div style="display:grid;gap:10px;margin-top:12px;">
                <div class="lx-grid2">
                    <div>
                        <label class="lx-lbl">Category *</label>
                        <select id="cmCat" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                            ${Object.entries(CASE_CAT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="lx-lbl">Claim Amount (TSh)</label>
                        <input type="number" id="cmAmt" min="0" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                    </div>
                </div>
                <div>
                    <label class="lx-lbl">Case / Claim Title *</label>
                    <input type="text" id="cmTitle" placeholder="e.g. Recovery of Unpaid Concrete Blocks Supply" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                </div>
                <div>
                    <label class="lx-lbl">Opposing Party / Claimant *</label>
                    <input type="text" id="cmParty" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                </div>
                <div class="lx-grid2">
                    <div>
                        <label class="lx-lbl">Court / Tribunal / Forum</label>
                        <input type="text" id="cmCourt" placeholder="e.g. Makete District Court / CMA Njombe" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                    </div>
                    <div>
                        <label class="lx-lbl">Next Hearing Date</label>
                        <input type="date" id="cmDate" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                    </div>
                </div>
                <div>
                    <label class="lx-lbl">Summary &amp; Legal Strategy</label>
                    <textarea id="cmSum" rows="3" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;"></textarea>
                </div>
            </div>
            <div class="lxd-err" id="cmErr"></div>
            <div class="lxd-actions" style="margin-top:16px;">
                <button type="button" class="lxd-btn ghost" id="cmCancel">Cancel</button>
                <button type="button" class="lxd-btn success" id="cmSave">💾 Register Case</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        $('cmCancel').onclick = () => ov.remove();
        $('cmSave').onclick = async () => {
            const title = $('cmTitle').value.trim();
            const opposingParty = $('cmParty').value.trim();
            if (!title || !opposingParty) {
                $('cmErr').textContent = '⚠ Title and Opposing Party are required.';
                return;
            }

            await lxGuard('save-case', async () => {
                await API.createLegalCase({
                    category: $('cmCat').value,
                    title,
                    opposingParty,
                    claimAmount: $('cmAmt').value || null,
                    courtOrForum: $('cmCourt').value.trim(),
                    nextHearingDate: $('cmDate').value || null,
                    summary: $('cmSum').value.trim()
                });
                ov.remove();
                lxToast('✅ Case registered', 'success');
                await loadAllExtensions();
            }, $('cmSave'), 'Saving…');
        };
    }

    function openCaseDetails(id) {
        const c = LX_EXT.cases.find(x => x.id === id);
        if (!c) return;

        const st = CASE_STATUS[c.status] || [c.status, 'gray'];
        const isClosed = c.status === 'closed';

        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
        <div class="lxd-box" style="max-width:680px;width:95%;text-align:left;padding:0;overflow:hidden;">
            <div style="background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;padding:20px 24px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                <div>
                    <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:#93c5fd;">
                        ${E(c.caseNumber)} · ${E(CASE_CAT[c.category] || c.category)}
                    </div>
                    <h3 style="margin:4px 0 6px;font-size:19px;color:#fff;">${E(c.title)}</h3>
                    <span class="lx-pill ${st[1]}">${st[0]}</span>
                    ${isClosed ? ' <span style="font-size:11px;opacity:.8;">🔒 Read-Only Record</span>' : ''}
                </div>
                <button type="button" id="cdCloseTop" style="background:rgba(255,255,255,.18);border:none;color:#fff;font-size:18px;width:32px;height:32px;border-radius:8px;cursor:pointer;">✕</button>
            </div>

            <div style="padding:20px 24px;max-height:68vh;overflow:auto;">
                <div class="lx-grid2" style="margin-bottom:14px;">
                    <div style="padding:10px;background:#f8fafc;border-radius:10px;">
                        <div class="lx-lbl">Claimant / Opposing Party</div>
                        <div style="font-weight:700;">${E(c.opposingParty)}</div>
                    </div>
                    <div style="padding:10px;background:#f8fafc;border-radius:10px;">
                        <div class="lx-lbl">Claim Exposure</div>
                        <div style="font-weight:700;color:#b91c1c;">${money(c.claimAmount)}</div>
                    </div>
                </div>
                <div class="lx-grid2" style="margin-bottom:14px;">
                    <div style="padding:10px;background:#f8fafc;border-radius:10px;">
                        <div class="lx-lbl">Forum / Desk</div>
                        <div style="font-weight:700;">${E(c.courtOrForum || '—')}</div>
                    </div>
                    <div style="padding:10px;background:#f8fafc;border-radius:10px;">
                        <div class="lx-lbl">Next Hearing / Mention</div>
                        <div style="font-weight:700;">${isClosed ? 'Concluded' : dt(c.nextHearingDate)}</div>
                    </div>
                </div>

                <div style="margin-bottom:14px;">
                    <div class="lx-lbl">📄 Full Claim Statement / Particulars</div>
                    <div style="padding:12px;border:1px solid #e2e8f0;border-radius:10px;background:#fafafa;font-size:13px;line-height:1.55;">
                        ${E(c.summary || 'Hakuna maelezo ya ziada yaliyoandikwa.')}
                    </div>
                </div>

                <div style="margin-bottom:14px;">
                    <div class="lx-lbl">⚖️ Current Legal Status &amp; Action Note</div>
                    <div style="padding:12px;border:1px solid #e2e8f0;border-radius:10px;background:#fafafa;font-size:13px;line-height:1.55;">
                        ${E(c.latestUpdate || 'Pending initial legal review.')}
                    </div>
                </div>

                <div style="font-size:11px;color:#94a3b8;">Source: ${E(c.createdByName || 'Legal Department')}</div>
            </div>

            <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;gap:10px;justify-content:flex-end;">
                <button type="button" class="lxd-btn ghost" id="cdClose">Close</button>
                <button type="button" class="lxd-btn info" id="cdPrint">🖨️ Print / Save PDF</button>
                ${!isClosed ? `<button type="button" class="lxd-btn success" id="cdUpdate">✏️ Record Action / Update</button>` : ''}
            </div>
        </div>`;
        document.body.appendChild(ov);

        $('cdCloseTop').onclick = () => ov.remove();
        $('cdClose').onclick = () => ov.remove();
        $('cdPrint').onclick = () => printCaseDocument(id);
        if ($('cdUpdate')) {
            $('cdUpdate').onclick = () => {
                ov.remove();
                openCaseUpdate(id);
            };
        }
    }

  // ================================================================
// 🖨️ MODERN EXECUTIVE LEGAL CASE DOSSIER (PRINT / SAVE AS PDF)
// ================================================================
function printCaseDocument(id) {
    const c = LX_EXT.cases.find(x => x.id === id);
    if (!c) {
        lxToast('⚠ Kesi haijapatikana.', 'error');
        return;
    }

    const st = CASE_STATUS[c.status] || [c.status, 'gray'];
    const isClosed = c.status === 'closed';

    // Logo — tumia absolute URL
    let logoUrl = '';
    try {
        logoUrl = new URL('assets/makdc-logo.jpg', window.location.href).href;
    } catch (_) {
        logoUrl = 'assets/makdc-logo.jpg';
    }

    // Rangi za status
    const statusBg    = isClosed ? '#dcfce7' : '#dbeafe';
    const statusColor = isClosed ? '#15803d' : '#1d4ed8';

    // Jina la wakili
    const lawyerName =
        window.currentUser?.fullName ||
        document.querySelector('.user-name, #sidebarUserName')?.textContent?.trim() ||
        'Legal Counsel';

    // Fungua dirisha
    const win = window.open('', '_blank');
    if (!win) {
        lxToast('⚠ Ruhusu pop-ups kwenye browser yako ili kupakua nyaraka.', 'warning');
        return;
    }

    // ============================================================
    // HTML KAMILI
    // ============================================================
    win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Legal Dossier — ${E(c.caseNumber)}</title>
<style>
    @page { size: A4; margin: 14mm 16mm; }
    * { box-sizing: border-box; }
    body {
        font-family: 'Segoe UI', Inter, Arial, sans-serif;
        color: #0f172a;
        background: #e2e8f0;
        margin: 0;
        padding: 24px 12px;
        line-height: 1.55;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
    }
    .toolbar {
        max-width: 800px;
        margin: 0 auto 14px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        background: #0f172a;
        color: #fff;
        padding: 10px 18px;
        border-radius: 12px;
        box-shadow: 0 6px 20px rgba(15,23,42,.2);
    }
    .toolbar span { font-size: 13px; font-weight: 700; }
    .toolbar button {
        background: linear-gradient(135deg, #0288D1, #01579B);
        color: #fff;
        border: 1px solid rgba(255,255,255,.25);
        padding: 8px 18px;
        border-radius: 8px;
        font-weight: 800;
        font-size: 12.5px;
        cursor: pointer;
    }
    .sheet {
        max-width: 800px;
        margin: 0 auto;
        background: #fff;
        border-radius: 14px;
        box-shadow: 0 12px 35px rgba(15,23,42,.12);
        overflow: hidden;
        position: relative;
    }
    .watermark {
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%) rotate(-32deg);
        font-size: 58px;
        font-weight: 900;
        letter-spacing: 6px;
        color: rgba(15, 23, 42, 0.04);
        pointer-events: none;
        white-space: nowrap;
        z-index: 0;
    }
    .banner {
        background: linear-gradient(135deg, #0f172a 0%, #01579B 65%, #0288D1 100%);
        color: #fff;
        padding: 24px 30px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 18px;
        border-bottom: 4px solid #d4af37;
    }
    .brand-left { display: flex; align-items: center; gap: 15px; }
    .brand-left img {
        width: 62px;
        height: 62px;
        border-radius: 50%;
        object-fit: cover;
        border: 2.5px solid #d4af37;
        background: #fff;
        padding: 2px;
    }
    .company-name { font-size: 18px; font-weight: 900; letter-spacing: .4px; margin: 0; }
    .company-sub { font-size: 11.5px; color: #e0f2fe; margin-top: 2px; }
    .dept-tag {
        display: inline-block;
        margin-top: 6px;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 1px;
        text-transform: uppercase;
        background: rgba(212,175,55,.22);
        color: #fde68a;
        border: 1px solid rgba(212,175,55,.5);
        padding: 3px 9px;
        border-radius: 6px;
    }
    .doc-meta-right { text-align: right; font-size: 11.5px; }
    .doc-meta-right .ref-code {
        font-family: monospace;
        font-size: 15px;
        font-weight: 900;
        background: rgba(255,255,255,.15);
        padding: 4px 10px;
        border-radius: 6px;
        display: inline-block;
        margin-bottom: 4px;
    }

    .content { padding: 26px 30px 30px; position: relative; z-index: 1; }

    .doc-heading {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding-bottom: 14px;
        margin-bottom: 18px;
        border-bottom: 2px solid #e2e8f0;
    }
    .doc-heading h2 {
        margin: 0;
        font-size: 16px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: .5px;
        color: #0f172a;
    }
    .status-badge {
        padding: 5px 13px;
        border-radius: 99px;
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: .6px;
        background: ${statusBg};
        color: ${statusColor};
        border: 1px solid currentColor;
    }

    .kpi-strip {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 10px;
        margin-bottom: 20px;
    }
    .kpi-mini {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-top: 3px solid #0288D1;
        border-radius: 10px;
        padding: 10px 12px;
    }
    .kpi-mini span {
        display: block;
        font-size: 9.5px;
        font-weight: 800;
        text-transform: uppercase;
        color: #64748b;
        letter-spacing: .5px;
    }
    .kpi-mini strong {
        display: block;
        font-size: 13px;
        color: #0f172a;
        margin-top: 3px;
    }

    .info-grid {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 20px;
        font-size: 12.5px;
    }
    .info-grid th, .info-grid td {
        border: 1px solid #cbd5e1;
        padding: 9px 12px;
        text-align: left;
    }
    .info-grid th {
        background: #f1f5f9;
        width: 22%;
        font-size: 10.5px;
        font-weight: 800;
        text-transform: uppercase;
        color: #334155;
        letter-spacing: .4px;
    }

    .section { margin-bottom: 18px; }
    .sec-title {
        font-size: 11.5px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: .7px;
        color: #01579B;
        margin-bottom: 7px;
        display: flex;
        align-items: center;
        gap: 6px;
    }
    .sec-box {
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        border-left: 4px solid #0288D1;
        border-radius: 8px;
        padding: 13px 16px;
        font-size: 13px;
        color: #1e293b;
        white-space: pre-wrap;
    }
    .sec-box.resolution {
        background: ${isClosed ? '#f0fdf4' : '#fffbeb'};
        border-color: ${isClosed ? '#86efac' : '#fde68a'};
        border-left-color: ${isClosed ? '#16a34a' : '#f59e0b'};
    }

    .cert-bar {
        margin-top: 20px;
        padding: 12px 16px;
        border-radius: 10px;
        background: #f0f9ff;
        border: 1px solid #bae6fd;
        font-size: 11.5px;
        color: #0c4a6e;
    }

    .sign-row {
        margin-top: 36px;
        display: grid;
        grid-template-columns: 1fr 1fr 140px;
        gap: 24px;
        align-items: end;
    }
    .sign-block { font-size: 11.5px; color: #334155; }
    .sign-line {
        border-top: 1.5px solid #0f172a;
        margin-top: 44px;
        padding-top: 6px;
    }
    .stamp-box {
        height: 92px;
        border: 1.5px dashed #94a3b8;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        text-align: center;
        font-size: 9.5px;
        font-weight: 800;
        text-transform: uppercase;
        color: #94a3b8;
        letter-spacing: .6px;
    }

    .doc-footer {
        background: #f8fafc;
        border-top: 1px solid #e2e8f0;
        padding: 10px 30px;
        font-size: 10.5px;
        color: #64748b;
        display: flex;
        justify-content: space-between;
    }

    @media print {
        body { background: #fff; padding: 0; }
        .toolbar { display: none !important; }
        .sheet { box-shadow: none; border-radius: 0; max-width: 100%; }
    }
</style>
</head>
<body>
    <div class="toolbar">
        <span>📄 Official Legal Document Preview — ${E(c.caseNumber)}</span>
        <button onclick="window.print()">🖨️ Print / Save as PDF</button>
    </div>

    <div class="sheet">
        <div class="watermark">${isClosed ? 'CLOSED & RESOLVED' : 'LEGAL DOSSIER'}</div>

        <header class="banner">
            <div class="brand-left">
                <img src="${E(logoUrl)}" alt="MAK DC Logo" onerror="this.style.display='none'">
                <div>
                    <h1 class="company-name">MAK DC INVESTMENT COMPANY LIMITED</h1>
                    <div class="company-sub">Makete District Council Special Purpose Vehicle (SPV) · P.O. Box Makete, Njombe, Tanzania</div>
                    <span class="dept-tag">⚖️ Office of the Legal Counsel &amp; Compliance</span>
                </div>
            </div>
            <div class="doc-meta-right">
                <div class="ref-code">${E(c.caseNumber)}</div>
                <div>Issued: <b>${dt(new Date())}</b></div>
                <div>Classification: <b>Confidential</b></div>
            </div>
        </header>

        <div class="content">
            <div class="doc-heading">
                <h2>${isClosed ? 'Legal Case Closure &amp; Resolution Certificate' : 'Official Legal Case &amp; Claim Dossier'}</h2>
                <span class="status-badge">${E(st[0])}</span>
            </div>

            <!-- KPI STRIP -->
            <div class="kpi-strip">
                <div class="kpi-mini">
                    <span>Matter Category</span>
                    <strong>${E(CASE_CAT[c.category] || c.category)}</strong>
                </div>
                <div class="kpi-mini">
                    <span>Claim Exposure</span>
                    <strong>${money(c.claimAmount)}</strong>
                </div>
                <div class="kpi-mini">
                    <span>Date Registered</span>
                    <strong>${dt(c.createdAt)}</strong>
                </div>
                <div class="kpi-mini">
                    <span>${isClosed ? 'Date Concluded' : 'Next Hearing'}</span>
                    <strong>${isClosed ? dt(c.updatedAt) : dt(c.nextHearingDate)}</strong>
                </div>
            </div>

            <!-- INFO GRID -->
            <table class="info-grid">
                <tr>
                    <th>Claimant / Party</th>
                    <td>${E(c.opposingParty)}</td>
                    <th>Linked Order Ref</th>
                    <td>${E(c.orderId || 'N/A')}</td>
                </tr>
                <tr>
                    <th>Forum / Tribunal</th>
                    <td>${E(c.courtOrForum || 'Internal Legal & Customer Resolution Desk')}</td>
                    <th>Handling Counsel</th>
                    <td>${E(c.externalCounsel || 'In-House Legal Counsel')}</td>
                </tr>
                <tr>
                    <th>Origin / Source</th>
                    <td colspan="3">${E(c.createdByName || 'Legal Department Registry')}</td>
                </tr>
            </table>

            <!-- SECTION 1 -->
            <div class="section">
                <div class="sec-title">📌 1. Subject Matter of Dispute / Claim</div>
                <div class="sec-box">${E(c.title)}</div>
            </div>

            <!-- SECTION 2 -->
            <div class="section">
                <div class="sec-title">📄 2. Particulars of Claim &amp; Statement of Facts</div>
                <div class="sec-box">${E(c.summary || 'No detailed statement recorded.')}</div>
            </div>

            <!-- SECTION 3 -->
            <div class="section">
                <div class="sec-title">⚖️ 3. Legal Proceedings, Advisory &amp; ${isClosed ? 'Final Determination' : 'Action Taken'}</div>
                <div class="sec-box ${isClosed ? 'resolution' : ''}">${E(c.latestUpdate || 'Matter under active legal review.')}</div>
            </div>

            <!-- CERTIFICATION -->
            <div class="cert-bar">
                🛡️ <b>OFFICIAL CERTIFICATION:</b> This legal dossier has been duly compiled and verified from the official digital registry of MAK DC Investment Company Limited. Any alteration invalidates this record.
            </div>

            <!-- SIGNATURES -->
            <div class="sign-row">
                <div class="sign-block">
                    <div>Prepared &amp; Certified By:</div>
                    <div class="sign-line">${E(lawyerName)}</div>
                    <div style="font-size:10.5px;color:#64748b;margin-top:4px;">Legal Counsel — MAK DC Investment Co. Ltd</div>
                </div>
                <div class="sign-block">
                    <div>Noted &amp; Endorsed By:</div>
                    <div class="sign-line">Managing Director / CEO</div>
                    <div style="font-size:10.5px;color:#64748b;margin-top:4px;">MAK DC Investment Co. Ltd</div>
                </div>
                <div class="stamp-box">
                    Official<br>Company<br>Seal / Stamp
                </div>
            </div>
        </div>

        <footer class="doc-footer">
            <span>MAK DC Investment Company Limited · "Quality service is our priority."</span>
            <span>Ref: ${E(c.caseNumber)} · Page 1 of 1</span>
        </footer>
    </div>

    <script>
        window.onload = () => setTimeout(() => window.print(), 350);
    </script>
</body>
</html>`);

    win.document.close();
}
    function openCaseUpdate(id) {
        const c = LX_EXT.cases.find(x => x.id === id);
        if (!c) return;
        if (c.status === 'closed') {
            lxToast('🔒 Kesi hii imeshafungwa na hairuhusiwi kuhaririwa.', 'warning');
            return;
        }

        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
        <div class="lxd-box">
            <h3>🖋️ Update Case: ${E(c.caseNumber)}</h3>
            <div style="display:grid;gap:10px;margin-top:12px;">
                <div>
                    <label class="lx-lbl">Current Stage / Status</label>
                    <select id="cuStatus" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                        ${Object.entries(CASE_STATUS).map(([k, v]) => `<option value="${k}" ${c.status === k ? 'selected' : ''}>${v[0]}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="lx-lbl">Next Hearing / Mention Date</label>
                    <input type="date" id="cuDate" value="${c.nextHearingDate ? c.nextHearingDate.slice(0, 10) : ''}" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                </div>
                <div>
                    <label class="lx-lbl">Proceeding Notes / Latest Outcome *</label>
                    <textarea id="cuNote" rows="4" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">${E(c.latestUpdate || '')}</textarea>
                </div>
            </div>
            <div class="lxd-err" id="cuErr"></div>
            <div class="lxd-actions">
                <button type="button" class="lxd-btn ghost" id="cuCancel">Cancel</button>
                <button type="button" class="lxd-btn success" id="cuSave">💾 Save Update</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        $('cuCancel').onclick = () => ov.remove();
        $('cuSave').onclick = async () => {
            await lxGuard('upd-case', async () => {
                await API.updateLegalCase(id, {
                    status: $('cuStatus').value,
                    nextHearingDate: $('cuDate').value || null,
                    latestUpdate: $('cuNote').value.trim()
                });
                ov.remove();
                lxToast('✅ Case updated', 'success');
                await loadAllExtensions();
            }, $('cuSave'), 'Updating…');
        };
    }

    // ============================================================
    // 11. TEMPLATES
    // ============================================================
    function renderTemplates() {
        const box = $('templatesContainer');
        if (!box) return;

        const q = ($('searchTemplates')?.value || '').trim().toLowerCase();
        const cat = $('filterTplCat')?.value || '';

        const list = LX_EXT.templates.filter(t => {
            if (cat && t.category !== cat) return false;
            if (q && !(t.title + ' ' + (t.version || '') + ' ' + (t.description || '') + ' ' + (t.fileName || '')).toLowerCase().includes(q)) return false;
            return true;
        });

        if (!list.length) {
            box.innerHTML = `
            <div class="lx-empty" style="padding:46px 20px;">
                <div style="font-size:40px;margin-bottom:8px;">📄</div>
                <div style="font-size:15px;font-weight:800;color:#0f172a;margin-bottom:4px;">No Standard Templates Found</div>
                <div style="font-size:12.5px;color:#64748b;">Click <b>"+ Upload New Template"</b> above to publish approved contract templates for Finance &amp; Sales.</div>
            </div>`;
            return;
        }

        box.innerHTML = `<div class="tpl-grid">${list.map(t => {
            const { url } = blobUrl(t.fileData);
            return `
            <div class="tpl-card">
                <div>
                    <div class="tpl-top">
                        <span class="lx-pill blue">${E(TPL_CAT[t.category] || t.category)}</span>
                        <span class="tpl-ver">${E(t.version || 'v1.0')}</span>
                    </div>
                    <div class="tpl-title">${E(t.title)}</div>
                    <div class="tpl-desc">${E(t.description || 'Approved standard legal instrument for company operations.')}</div>
                    <div class="tpl-meta" style="margin-top:8px;">📎 ${E(t.fileName || 'Document')} · Updated ${dt(t.updatedAt)} by ${E(t.uploadedByName || 'Legal')}</div>
                </div>
                <div class="tpl-actions">
                    <button type="button" class="tpl-btn" onclick="lxPreviewTemplate(${t.id})">👁 Preview</button>
                    <a class="tpl-btn" href="${E(url)}" download="${E(t.fileName)}">⬇ Download</a>
                    <button type="button" class="tpl-btn" onclick="lxEditTemplate(${t.id})">🖋️ Edit</button>
                    <button type="button" class="tpl-btn del" onclick="lxDeleteTemplate(${t.id})">🗑️</button>
                </div>
            </div>`;
        }).join('')}</div>`;
    }

    function previewTemplate(id) {
        const t = LX_EXT.templates.find(x => x.id === id);
        if (!t || !t.fileData) return;

        const { url, mime } = blobUrl(t.fileData);
        const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(t.fileName || '');
        const isImg = mime.startsWith('image/');

        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
        <div class="tpl-pv-box">
            <div class="tpl-pv-head">
                <div>
                    <div style="font-size:15px;font-weight:800;">📄 ${E(t.title)} <span style="opacity:.7;font-size:12px;">(${E(t.version || 'v1.0')})</span></div>
                    <div style="font-size:11.5px;opacity:.75;">${E(t.fileName)} · ${E(TPL_CAT[t.category] || t.category)}</div>
                </div>
                <div style="display:flex;gap:8px;align-items:center;">
                    <a class="lxm-hbtn" style="text-decoration:none;" href="${E(url)}" target="_blank" rel="noopener">↗ Open Tab</a>
                    <a class="lxm-hbtn solid" style="text-decoration:none;" href="${E(url)}" download="${E(t.fileName)}">⬇ Download</a>
                    <button type="button" class="lxm-hbtn" id="pvClose">✕ Close</button>
                </div>
            </div>
            <div class="tpl-pv-body">
                ${isPdf
                    ? `<iframe src="${E(url)}" title="${E(t.title)}"></iframe>`
                    : isImg
                        ? `<div style="padding:20px;text-align:center;"><img src="${E(url)}" alt="${E(t.title)}" style="max-width:100%;max-height:70vh;border-radius:8px;"></div>`
                        : `<div style="padding:48px 24px;text-align:center;">
                            <div style="font-size:48px;margin-bottom:12px;">📝</div>
                            <div style="font-weight:800;font-size:15px;margin-bottom:6px;">Word Document (.doc / .docx)</div>
                            <p style="color:#64748b;font-size:13px;margin-bottom:16px;">Browser preview is only available for PDF and Image files. Click below to open or edit in Word.</p>
                            <a class="lxm-hbtn solid" style="text-decoration:none;" href="${E(url)}" download="${E(t.fileName)}">⬇ Download ${E(t.fileName)}</a>
                           </div>`}
            </div>
        </div>`;
        document.body.appendChild(ov);
        $('pvClose').onclick = () => ov.remove();
    }

    function openTemplateModal(existing = null) {
        const isEdit = !!existing;
        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
        <div class="lxd-box" style="max-width:520px;">
            <h3>${isEdit ? '🖋️ Edit Legal Template' : '📄 Upload Standard Legal Template'}</h3>
            <div style="display:grid;gap:10px;margin-top:12px;">
                <div>
                    <label class="lx-lbl">Template Title *</label>
                    <input type="text" id="tmTitle" value="${E(existing?.title || '')}" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                </div>
                <div class="lx-grid2">
                    <div>
                        <label class="lx-lbl">Category</label>
                        <select id="tmCat" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                            ${Object.entries(TPL_CAT).map(([k, v]) => `<option value="${k}" ${existing?.category === k ? 'selected' : ''}>${v}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="lx-lbl">Version</label>
                        <input type="text" id="tmVer" value="${E(existing?.version || 'v1.0')}" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                    </div>
                </div>
                <div>
                    <label class="lx-lbl">${isEdit ? 'Replace File (optional — leave blank to keep current)' : 'Template File (.pdf, .doc, .docx) *'}</label>
                    <input type="file" id="tmFile" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" style="width:100%;font-size:12px;">
                    ${isEdit ? `<small class="lx-muted">Current file: ${E(existing.fileName)}</small>` : ''}
                </div>
                <div>
                    <label class="lx-lbl">Usage Instructions</label>
                    <textarea id="tmDesc" rows="2" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">${E(existing?.description || '')}</textarea>
                </div>
            </div>
            <div class="lxd-err" id="tmErr"></div>
            <div class="lxd-actions">
                <button type="button" class="lxd-btn ghost" id="tmCancel">Cancel</button>
                <button type="button" class="lxd-btn success" id="tmSave">${isEdit ? '💾 Save Changes' : '📤 Upload Template'}</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        $('tmCancel').onclick = () => ov.remove();
        $('tmSave').onclick = async () => {
            const title = $('tmTitle').value.trim();
            const file = $('tmFile').files[0];
            if (!title) { $('tmErr').textContent = '⚠ Template title is required.'; return; }
            if (!isEdit && !file) { $('tmErr').textContent = '⚠ Please select a template file.'; return; }
            if (file && file.size > 5 * 1024 * 1024) { $('tmErr').textContent = '⚠ File must be under 5MB.'; return; }

            let fileData = null, fileName = null;
            if (file) {
                fileName = file.name;
                fileData = await new Promise(r => {
                    const fr = new FileReader();
                    fr.onload = e => r(e.target.result);
                    fr.readAsDataURL(file);
                });
            }

            const payload = {
                title,
                category: $('tmCat').value,
                version: $('tmVer').value.trim() || 'v1.0',
                description: $('tmDesc').value.trim(),
                ...(fileData && { fileName, fileData })
            };

            await lxGuard('save-tpl', async () => {
                if (isEdit) {
                    await API.updateLegalTemplate(existing.id, payload);
                    lxToast('✅ Template updated', 'success');
                } else {
                    await API.createLegalTemplate(payload);
                    lxToast('✅ Template published', 'success');
                }
                ov.remove();
                await loadAllExtensions();
            }, $('tmSave'), isEdit ? 'Updating…' : 'Uploading…');
        };
    }

    async function deleteTemplate(id) {
        const t = LX_EXT.templates.find(x => x.id === id);
        if (!t) return;

        const ok = await lxConfirm({
            tone: 'danger', icon: 'danger',
            title: 'Remove this template?',
            message: `"${t.title}" (${t.version}) will no longer be visible to Finance and Sales.`,
            confirmText: 'Yes, remove', cancelText: 'Cancel'
        });
        if (!ok) return;

        await lxGuard('del-tpl', async () => {
            await API.deleteLegalTemplate(id);
            lxToast('Template removed', 'info');
            await loadAllExtensions();
        });
    }

    // ============================================================
    // 12. MODERN OVERVIEW
    // ============================================================
    function renderModernOverview() {
        const ov = window.CT?.overview || { counts: {}, waiting: [], expiring: [], recentEvents: [], approvedValue: 0 };
        const c = ov.counts || {};

        const licenses   = LX_EXT.vault.filter(x => x.kind === 'license');
        const governance = LX_EXT.vault.filter(x => x.kind === 'resolution');
        const expiredLic = licenses.filter(l => { const d = daysDiff(l.expiryDate); return d !== null && d < 0; });
        const expiringLic = licenses.filter(l => { const d = daysDiff(l.expiryDate); return d !== null && d >= 0 && d <= 30; });
        const overdueDebts = LX_EXT.debts.filter(d => d.debtStatus === 'overdue');
        const overdueTotal = overdueDebts.reduce((s, d) => s + Number(d.balance || 0), 0);
        const activeCases = LX_EXT.cases.filter(x => x.status !== 'closed');
        const upcomingHearings = activeCases.filter(x => {
            const d = daysDiff(x.nextHearingDate);
            return d !== null && d >= 0 && d <= 14;
        });

        let score = 100;
        score -= expiredLic.length * 15;
        score -= expiringLic.length * 5;
        score -= overdueDebts.length * 6;
        score -= (c.returnedToMe || 0) * 5;
        score = Math.max(35, Math.min(100, score));

        const scoreColor = score >= 85 ? '#22c55e' : score >= 65 ? '#f59e0b' : '#ef4444';
        const scoreLabel = score >= 85 ? 'Strong Compliance' : score >= 65 ? 'Moderate Risk' : 'Action Required';

        const kpiHost = $('lxKpis');
        if (kpiHost) {
            kpiHost.style.gridTemplateColumns = 'repeat(auto-fit, minmax(185px, 1fr))';
            const kpis = [
                ['⏳', 'Awaiting Review', c.awaitingReview || 0, c.returnedToMe ? `${c.returnedToMe} returned for rework` : 'Contract review queue', (c.awaitingReview || 0) ? 'blue' : 'gray', "switchTab('tabQueue')"],
                ['⚠️', 'Overdue Credit', overdueDebts.length, overdueDebts.length ? `Owed: ${money(overdueTotal)}` : 'No overdue post-paid', overdueDebts.length ? 'red' : 'green', "switchTab('tabDebts')"],
                ['🏛️', 'Licenses & SPV', licenses.length, expiredLic.length ? `${expiredLic.length} expired!` : expiringLic.length ? `${expiringLic.length} expiring ≤30d` : `${governance.length} board docs`, expiredLic.length ? 'red' : expiringLic.length ? 'orange' : 'teal', "switchTab('tabVault')"],
                ['⚖️', 'Active Cases & CMA', activeCases.length, upcomingHearings.length ? `${upcomingHearings.length} hearing(s) ≤14d` : 'Court & labor dockets', upcomingHearings.length ? 'orange' : 'purple', "switchTab('tabCases')"],
                ['✅', 'Active Contracts', c.approved || 0, `Worth ${money(ov.approvedValue || 0)}`, 'green', "switchTab('tabApproved')"],
                ['⏰', 'Expiring ≤ 30d', (c.expiringSoon || 0) + expiringLic.length, `${c.expiringSoon || 0} contracts · ${expiringLic.length} licenses`, ((c.expiringSoon || 0) + expiringLic.length) ? 'orange' : 'gray', "switchTab('tabApproved')"]
            ];
            kpiHost.innerHTML = kpis.map(k => `
                <div class="lx-kpi ${k[4]}" onclick="${k[5]}" style="cursor:pointer;transition:transform .15s;">
                    <div class="lx-kpi-top"><span class="lx-kpi-ico">${k[0]}</span><span class="lx-kpi-label">${k[1]}</span></div>
                    <div class="lx-kpi-num">${k[2]}</div>
                    <div class="lx-kpi-sub">${E(k[3])}</div>
                </div>`).join('');
        }

        const heroText = $('lxHeroText');
        if (heroText && heroText.parentElement) {
            const summaryParts = [];
            if (c.awaitingReview) summaryParts.push(`${c.awaitingReview} contract(s) to vet`);
            if (overdueDebts.length) summaryParts.push(`${overdueDebts.length} overdue credit account(s)`);
            if (expiredLic.length + expiringLic.length) summaryParts.push(`${expiredLic.length + expiringLic.length} license alert(s)`);
            if (upcomingHearings.length) summaryParts.push(`${upcomingHearings.length} upcoming hearing(s)`);

            heroText.innerHTML = summaryParts.length
                ? `Priority items today: <b>${summaryParts.join(' · ')}</b>.`
                : 'All clear across contracts, regulatory licenses, credit recovery, and court dockets.';

            let healthBox = $('lxHealthScoreBox');
            if (!healthBox) {
                healthBox = document.createElement('div');
                healthBox.id = 'lxHealthScoreBox';
                healthBox.style.cssText = 'display:flex;align-items:center;gap:12px;background:rgba(255,255,255,0.14);backdrop-filter:blur(6px);padding:10px 16px;border-radius:14px;border:1px solid rgba(255,255,255,0.22);margin-top:12px;max-width:fit-content;';
                heroText.after(healthBox);
            }
            healthBox.innerHTML = `
                <div style="width:42px;height:42px;border-radius:50%;background:${scoreColor};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;box-shadow:0 4px 12px rgba(0,0,0,.2);">${score}%</div>
                <div>
                    <div style="font-size:10px;text-transform:uppercase;letter-spacing:.8px;opacity:.85;font-weight:700;">Legal Health Index</div>
                    <div style="font-size:13px;font-weight:800;">${scoreLabel} · <span style="font-weight:500;opacity:.9;">${LX_EXT.templates.length} active templates</span></div>
                </div>`;
        }

        let quickStrip = $('lxQuickActionsStrip');
        if (!quickStrip && kpiHost) {
            quickStrip = document.createElement('div');
            quickStrip.id = 'lxQuickActionsStrip';
            quickStrip.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px;';
            kpiHost.before(quickStrip);
        }
        if (quickStrip) {
            quickStrip.innerHTML = `
                <button type="button" class="lx-chip" style="background:#fff;border:1px solid #cbd5e1;" onclick="lxOpenVaultModal('license')">📜 + Add License (BRELA/TBS/NEMC)</button>
                <button type="button" class="lx-chip" style="background:#fff;border:1px solid #cbd5e1;" onclick="lxOpenVaultModal('resolution')">🏛️ + Board / SPV Resolution</button>
                <button type="button" class="lx-chip" style="background:#fff;border:1px solid #cbd5e1;" onclick="lxOpenCaseModal()">⚖️ + Register Case / CMA</button>
                <button type="button" class="lx-chip" style="background:#fff;border:1px solid #cbd5e1;" onclick="lxOpenTemplateModal()">📄 + Upload Contract Template</button>
                <button type="button" class="lx-chip" style="background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;border:none;font-weight:700;" onclick="lxOpenSystemGuide('workflow')">📖 Mwongozo &amp; Tour ya Mfumo</button>`;
        }

        const attBox = $('lxAttention');
        if (attBox) {
            const unified = [];
            (ov.waiting || []).forEach(w => unified.push({
                icon: '📄',
                title: `${w.party} · ${w.contractId}`,
                sub: `Contract Review · ${money(w.value)}`,
                pill: w.returnedTo === 'lawyer' ? 'Returned' : 'To Vet',
                meta: `${w.waitingDays}d waiting`,
                click: `openReview(${w.id})`
            }));
            overdueDebts.slice(0, 3).forEach(d => unified.push({
                icon: '⚠️',
                title: `${d.customerName} · ${d.orderId}`,
                sub: `Overdue Post-Paid · Balance ${money(d.balance)}`,
                pill: `<span class="lx-pill red">${d.daysOverdue}d overdue</span>`,
                meta: d.notices && d.notices.length ? `${d.notices.length} notice(s)` : 'No notice yet',
                click: `switchTab('tabDebts')`
            }));
            upcomingHearings.slice(0, 3).forEach(cs => {
                const hd = daysDiff(cs.nextHearingDate);
                unified.push({
                    icon: '⚖️',
                    title: `${cs.caseNumber} vs ${cs.opposingParty}`,
                    sub: `${cs.courtOrForum || 'Court/CMA'} · ${cs.title}`,
                    pill: `<span class="lx-pill orange">${hd === 0 ? 'TODAY' : 'In ' + hd + 'd'}</span>`,
                    meta: dt(cs.nextHearingDate),
                    click: `switchTab('tabCases')`
                });
            });

            if (unified.length) {
                attBox.innerHTML = unified.slice(0, 6).map(u => `
                    <div class="lx-row" onclick="${u.click}">
                        <div class="lx-row-main">
                            <div class="lx-row-title">${u.icon} ${E(u.title)}</div>
                            <div class="lx-row-sub">${E(u.sub)}</div>
                        </div>
                        <div class="lx-row-side">
                            ${u.pill}
                            <small class="lx-muted">${E(u.meta)}</small>
                        </div>
                    </div>`).join('');
            }
        }

        const expBox = $('lxExpiring');
        if (expBox) {
            const combinedExpiring = [];
            (ov.expiring || []).forEach(w => combinedExpiring.push({
                title: `${w.party} · ${w.contractId}`,
                sub: `Customer Contract · Ends ${dt(w.endDate)}`,
                days: w.daysToExpiry,
                click: `viewContract(${w.id})`
            }));
            [...expiredLic, ...expiringLic].forEach(l => combinedExpiring.push({
                title: `${l.authority}: ${l.title}`,
                sub: `Regulatory License · ${l.expiryDate ? 'Expiry ' + dt(l.expiryDate) : ''}`,
                days: daysDiff(l.expiryDate),
                click: `switchTab('tabVault')`
            }));

            if (combinedExpiring.length) {
                combinedExpiring.sort((a, b) => a.days - b.days);
                expBox.innerHTML = combinedExpiring.slice(0, 6).map(item => `
                    <div class="lx-row" onclick="${item.click}">
                        <div class="lx-row-main">
                            <div class="lx-row-title">${E(item.title)}</div>
                            <div class="lx-row-sub">${E(item.sub)}</div>
                        </div>
                        <div class="lx-row-side">
                            <span class="lx-pill ${item.days < 0 ? 'red' : item.days <= 7 ? 'red' : 'orange'}">
                                ${item.days < 0 ? Math.abs(item.days) + 'd expired' : item.days + 'd left'}
                            </span>
                        </div>
                    </div>`).join('');
            }
        }
    }

    // ============================================================
    // 13. SYSTEM GUIDE / TOUR
    // ============================================================
    const TOUR_STEPS = [
        { tab: 'tabOverview',  sel: 'a[data-tab="tabOverview"]',  title: '01 · Overview (Legal Command Center)', text: 'Huu ni ukurasa mkuu unaopima afya ya kisheria ya kampuni (Legal Health Index), mikataba inayongoja, madeni yaliyochelewa, na leseni zinazokaribia kuisha.' },
        { tab: 'tabQueue',     sel: 'a[data-tab="tabQueue"]',     title: '02 · Review Queue (Foleni ya Mikataba)', text: 'Mikataba mipya kutoka Finance hutua hapa. Fungua mkataba, angalia historia ya mteja, jaza Checklist ya kisheria, na utume maoni yako kwa Manager.' },
        { tab: 'tabApproval',  sel: 'a[data-tab="tabApproval"]',  title: '03 · In Approval (Mchakato wa Idhini)', text: 'Fuatilia mikataba iliyoko mezani kwa Manager na CEO, au iliyorudishwa Finance kwa marekebisho.' },
        { tab: 'tabApproved',  sel: 'a[data-tab="tabApproved"]',  title: '04 · Approved Register (Mikataba Hai)', text: 'Daftari la mikataba iliyoidhinishwa na CEO inayoruhusu wateja kupewa bidhaa za mkopo (Post-paid) pamoja na ufuatiliaji wa ukomo.' },
        { tab: 'tabAll',       sel: 'a[data-tab="tabAll"]',       title: '05 · All Contracts (Kumbukumbu Kuu)', text: 'Hifadhi ya mikataba yote tangu kampuni ianze — tafuta mkataba wowote kwa jina la mteja au namba ya mkataba.' },
        { tab: 'tabDebts',     sel: 'a[data-tab="tabDebts"]',     title: '06 · Debt Recovery (Madeni Sugu)', text: 'Huvuta oda za mkopo zilizopitisha muda wa kulipa. Unaweza kuchapisha Demand Notice au kusimamisha mkataba wa mteja anayedaiwa.' },
        { tab: 'tabVault',     sel: 'a[data-tab="tabVault"]',     title: '07 · Regulatory & SPV Vault', text: 'Hifadhi leseni za BRELA, TBS, NEMC, OSHA na TRA (zenye tahadhari ya siku 30), pamoja na Board Resolutions na maagizo ya Makete DC.' },
        { tab: 'tabCases',     sel: 'a[data-tab="tabCases"]',     title: '08 · Cases, Claims & CMA Tracker', text: 'Malalamiko ya wateja kutoka website huingia hapa moja kwa moja. Pia tunafuatilia kesi za mahakamani na CMA (Tume ya Usuluhishi).' },
        { tab: 'tabTemplates', sel: 'a[data-tab="tabTemplates"]', title: '09 · Standard Legal Templates', text: 'Pakia sampuli rasmi za mikataba ambazo Finance na Sales wanaweza kuziona na kuzipakua moja kwa moja.' }
    ];

    function openSystemGuide(defaultTab = 'workflow') {
        $('lxGuideModal')?.remove();

        const ov = document.createElement('div');
        ov.id = 'lxGuideModal';
        ov.className = 'lxd-overlay in';

        const modulesHtml = TOUR_STEPS.map(st => `
            <div style="display:flex;gap:12px;align-items:flex-start;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:8px;">
                <div style="flex:1;min-width:0;">
                    <div style="font-weight:800;font-size:13.5px;color:#0f172a;margin-bottom:3px;">${st.title}</div>
                    <div style="font-size:12.5px;color:#475569;line-height:1.5;">${st.text}</div>
                </div>
                <button type="button" class="lx-gd-jump" data-jump-tab="${st.tab}" style="flex-shrink:0;padding:7px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1d4ed8;font-weight:700;font-size:11.5px;cursor:pointer;font-family:inherit;white-space:nowrap;">Fungua →</button>
            </div>`).join('');

        const faqHtml = [
            ['Nifanyeje mkataba ukiwa na mapungufu kutoka Finance?', 'Fungua mkataba kwenye 02 Review Queue, bonyeza "↩️ Request changes", kisha eleza nini kibadilishwe. Utarudi Finance na wakirekebisha utarudi kwako kama Revision 2.'],
            ['Nitaonaje historia ya mteja kabla ya kupitisha mkataba?', 'Ukifungua mkataba wowote, mfumo huonyesha bango la "🔍 Party Due Diligence" juu ya ukurasa likionyesha mikataba ya zamani, madeni yasiyolipwa, na kesi za mteja huyo.'],
            ['Mteja akifuatilia lalamiko lake kwenye website ataona nini?', 'Ataona hatua (Status) na ujumbe uliouandika kwenye sehemu ya "Proceeding Notes / Latest Outcome" unapobonyeza Update kwenye kesi yake.'],
            ['Finance na Sales wanapata wapi sampuli za mikataba?', 'Sampuli zote unazopakia kwenye 09 Legal Templates zinaonekana moja kwa moja kwenye dashboard ya Finance na Sales chini ya menyu ya Legal Templates.']
        ].map(q => `
            <div style="margin-bottom:12px;padding:14px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;">
                <div style="font-weight:800;font-size:13.5px;color:#0f172a;margin-bottom:4px;">❓ ${q[0]}</div>
                <div style="font-size:12.5px;color:#475569;line-height:1.55;">${q[1]}</div>
            </div>`).join('');

        ov.innerHTML = `
        <div class="lxd-box" style="max-width:720px;padding:0;overflow:hidden;">
            <div style="background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;padding:20px 24px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                <div>
                    <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1.2px;color:#93c5fd;">📖 Interactive System Manual</div>
                    <h3 style="margin:4px 0 4px;font-size:19px;color:#fff;">Jinsi Legal Dashboard Inavyofanya Kazi</h3>
                    <p style="margin:0;font-size:12.5px;opacity:.85;">Mwongozo wa vitendo wa mtiririko wa kazi za kisheria — MAK DC Investment Company LTD</p>
                </div>
                <div style="display:flex;gap:8px;">
                    <button type="button" class="lxm-hbtn solid" id="gdStartTour">🎯 Anza Ziara</button>
                    <button type="button" class="lxm-hbtn" id="gdCloseTop">✕</button>
                </div>
            </div>

            <div style="display:flex;border-bottom:1px solid #e2e8f0;background:#fff;">
                <button type="button" data-gdtab="workflow" style="flex:1;padding:12px;border:none;background:transparent;font-weight:800;font-size:12.5px;cursor:pointer;font-family:inherit;border-bottom:2px solid transparent;color:#64748b;">🔄 Mtiririko wa Kazi</button>
                <button type="button" data-gdtab="modules" style="flex:1;padding:12px;border:none;background:transparent;font-weight:800;font-size:12.5px;cursor:pointer;font-family:inherit;border-bottom:2px solid transparent;color:#64748b;">🧭 Sehemu Zote (01–09)</button>
                <button type="button" data-gdtab="faq" style="flex:1;padding:12px;border:none;background:transparent;font-weight:800;font-size:12.5px;cursor:pointer;font-family:inherit;border-bottom:2px solid transparent;color:#64748b;">❓ Maswali ya Haraka</button>
            </div>

            <div style="padding:20px 24px;max-height:62vh;overflow:auto;">
                <div data-gdpane="workflow">
                    <h4 style="margin:0 0 12px;font-size:13px;text-transform:uppercase;letter-spacing:.6px;color:#0f172a;">1. Mzunguko wa Mkataba wa Mkopo (Post-Paid Contract Pipeline)</h4>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:20px;">
                        ${[
                            ['1️⃣ Finance', 'Huandaa ombi la mkataba na kupakia nyaraka za mteja.', '#eff6ff', '#1d4ed8'],
                            ['2️⃣ Legal (Wewe)', 'Unapitia nyaraka, unapima hatari (Risk), na kuandika Legal Opinion.', '#f5f3ff', '#6d28d9'],
                            ['3️⃣ Manager', 'Anahakiki mkataba na maoni yako kabla ya kwenda juu.', '#f0fdfa', '#0f766e'],
                            ['4️⃣ CEO', 'Anatoa idhini ya mwisho. Mkataba unakuwa Active.', '#eef2ff', '#4338ca'],
                            ['5️⃣ Sales & Finance', 'Wanaachilia mzigo wa mkopo kwa mteja kulingana na Credit Limit.', '#f0fdf4', '#15803d']
                        ].map(s => `
                            <div style="background:${s[2]};border:1px solid rgba(0,0,0,.06);border-radius:12px;padding:12px;">
                                <div style="font-weight:800;font-size:13px;color:${s[3]};margin-bottom:4px;">${s[0]}</div>
                                <div style="font-size:11.5px;color:#334155;line-height:1.45;">${s[1]}</div>
                            </div>`).join('')}
                    </div>
                    <div style="padding:14px;border-radius:12px;background:#fef2f2;border:1px solid #fecaca;margin-bottom:14px;">
                        <div style="font-weight:800;font-size:13px;color:#b91c1c;margin-bottom:4px;">⚠️ Mteja Akichelewesha Malipo</div>
                        <div style="font-size:12.5px;color:#7f1d1d;line-height:1.5;">Oda ikipitisha siku za mkataba, huonekana 06 Debt Recovery. Unatoa Demand Notice na unaweza kusimamisha mkataba wake asikopeshwe tena.</div>
                    </div>
                    <div style="padding:14px;border-radius:12px;background:#f0fdf4;border:1px solid #bbf7d0;margin-bottom:14px;">
                        <div style="font-weight:800;font-size:13px;color:#15803d;margin-bottom:4px;">🏛️ Leseni &amp; Utawala wa SPV</div>
                        <div style="font-size:12.5px;color:#14532d;line-height:1.5;">Vyeti vya BRELA, TBS, NEMC, OSHA vinavyokaribia kuisha vinatoa tahadhari siku 30 kabla kwako, kwa Manager, na kwa CEO.</div>
                    </div>
                    <div style="padding:14px;border-radius:12px;background:#eff6ff;border:1px solid #bfdbfe;">
                        <div style="font-weight:800;font-size:13px;color:#1d4ed8;margin-bottom:4px;">🌐 Malalamiko Kutoka Website</div>
                        <div style="font-size:12.5px;color:#1e3a8a;line-height:1.5;">Mteja akijaza lalamiko kwenye feedback.html, linaingia 08 Cases &amp; Claims likiwa na namba CASE-2026-XXXX.</div>
                    </div>
                </div>

                <div data-gdpane="modules" style="display:none;">${modulesHtml}</div>
                <div data-gdpane="faq" style="display:none;">${faqHtml}</div>
            </div>

            <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
                <small style="color:#94a3b8;font-size:11.5px;">MAK DC Investment Company LTD · Legal Portal v2.5</small>
                <button type="button" class="lxd-btn ghost" id="gdCloseBtn">Funga Mwongozo</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        const switchGd = (t) => {
            ov.querySelectorAll('[data-gdtab]').forEach(b => {
                const active = b.dataset.gdtab === t;
                b.classList.toggle('active', active);
                b.style.color = active ? '#0f172a' : '#64748b';
                b.style.borderBottomColor = active ? '#2563eb' : 'transparent';
            });
            ov.querySelectorAll('[data-gdpane]').forEach(p => {
                p.style.display = p.dataset.gdpane === t ? 'block' : 'none';
            });
        };
        ov.querySelectorAll('[data-gdtab]').forEach(b => b.onclick = () => switchGd(b.dataset.gdtab));
        switchGd(defaultTab);

        $('gdCloseTop').onclick = () => ov.remove();
        $('gdCloseBtn').onclick = () => ov.remove();
        $('gdStartTour').onclick = () => { ov.remove(); startInteractiveTour(0); };
        ov.querySelectorAll('[data-jump-tab]').forEach(btn => {
            btn.onclick = () => {
                const tab = btn.dataset.jumpTab;
                ov.remove();
                if (typeof window.switchTab === 'function') window.switchTab(tab);
            };
        });
    }

    function startInteractiveTour(idx) {
        $('lxTourOverlay')?.remove();
        document.querySelectorAll('.lx-tour-highlight').forEach(el => {
            el.style.outline = '';
            el.style.boxShadow = '';
            el.classList.remove('lx-tour-highlight');
        });

        if (idx >= TOUR_STEPS.length) {
            if (typeof window.switchTab === 'function') window.switchTab('tabOverview');
            lxToast('🎉 Hongera! Umekamilisha ziara ya Legal Dashboard.', 'success');
            return;
        }

        const step = TOUR_STEPS[idx];
        if (typeof window.switchTab === 'function') window.switchTab(step.tab);

        const target = document.querySelector(step.sel);
        if (target) {
            target.classList.add('lx-tour-highlight');
            target.style.outline = '2px solid #f59e0b';
            target.style.boxShadow = '0 0 0 4px rgba(245,158,11,.35)';
            target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
               const card = document.createElement('div');
        card.id = 'lxTourOverlay';
        card.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:100005;max-width:390px;width:calc(100vw - 48px);background:#0f172a;color:#fff;border-radius:18px;padding:20px 22px;box-shadow:0 24px 60px rgba(0,0,0,.45);border:1.5px solid rgba(255,255,255,.18);';
        card.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span style="font-size:11px;font-weight:800;color:#fbbf24;text-transform:uppercase;letter-spacing:.8px;">Hatua ${idx + 1} kati ya ${TOUR_STEPS.length}</span>
                <button type="button" id="trStop" style="background:none;border:none;color:rgba(255,255,255,.65);cursor:pointer;font-size:12px;font-weight:700;">✕ Maliza</button>
            </div>
            <div style="font-size:16px;font-weight:900;margin-bottom:6px;">${step.title}</div>
            <div style="font-size:13px;color:rgba(255,255,255,.85);line-height:1.55;margin-bottom:16px;">${step.text}</div>
            <div style="display:flex;justify-content:space-between;gap:8px;">
                <button type="button" id="trPrev" ${idx === 0 ? 'disabled' : ''} style="padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:transparent;color:#fff;font-weight:700;font-size:12px;cursor:pointer;opacity:${idx === 0 ? '.4' : '1'};">← Nyuma</button>
                <button type="button" id="trNext" style="padding:8px 18px;border-radius:10px;border:none;background:#22c55e;color:#fff;font-weight:800;font-size:12.5px;cursor:pointer;">${idx === TOUR_STEPS.length - 1 ? '✅ Kamilisha' : 'Inayofuata →'}</button>
            </div>`;
        document.body.appendChild(card);

        $('trStop').onclick = () => {
            card.remove();
            document.querySelectorAll('.lx-tour-highlight').forEach(el => {
                el.style.outline = '';
                el.style.boxShadow = '';
                el.classList.remove('lx-tour-highlight');
            });
        };
        $('trPrev').onclick = () => startInteractiveTour(idx - 1);
        $('trNext').onclick = () => startInteractiveTour(idx + 1);
    }

    // ============================================================
    // 14. EXPOSE GLOBALS
    // ============================================================
    window.lxLoadAllExtensions = loadAllExtensions;
    window.lxRenderDebts       = renderDebts;
    window.lxRenderVault       = renderVault;
    window.lxRenderCases       = renderCases;
    window.lxRenderTemplates   = renderTemplates;
    window.lxSetDebtFilter     = setDebtFilter;
    window.lxSetCaseFilter     = setCaseFilter;
    window.lxSwitchVaultSub    = switchVaultSub;
    window.lxOpenNoticeModal   = openNoticeModal;
    window.lxOpenVaultModal    = openVaultModal;
    window.lxPreviewVault      = previewVault;
    window.lxOpenCaseModal     = openCaseModal;
    window.lxOpenCaseUpdate    = openCaseUpdate;
    window.lxOpenCaseDetails   = openCaseDetails;
    window.lxPreviewTemplate   = previewTemplate;
    window.lxOpenTemplateModal = openTemplateModal;
    window.lxEditTemplate      = (id) => {
        const t = LX_EXT.templates.find(x => x.id === id);
        if (t) openTemplateModal(t);
    };
    window.lxDeleteTemplate    = deleteTemplate;
    window.lxOpenSystemGuide   = openSystemGuide;
    window.lxPrintCase         = printCaseDocument;


    // ============================================================
    // 15. BOOT
    // ============================================================
    document.addEventListener('DOMContentLoaded', () => {
        injectExtensions();
        loadAllExtensions();
    });

    // Also try immediate if DOM ready already
    if (document.readyState !== 'loading') {
        injectExtensions();
        loadAllExtensions();
    }

    // Sasisha kila dakika 2 (ukurasa ukionekana) ili malalamiko mapya yaonekane bila kurefresh
    setInterval(() => { if (!document.hidden) loadAllExtensions(); }, 120000);

})();