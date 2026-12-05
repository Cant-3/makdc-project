// ================================================================
// MAK DC INVESTMENT — LAWYER DASHBOARD EXTENSIONS (V2.5 MODERN UI)
// 06 Debt Recovery | 07 Regulatory & SPV Vault | 08 Cases & Claims | 09 Templates
// ================================================================
(function () {
    'use strict';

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

    // ================================================================
    // FALLBACK TOAST / CONFIRM / GUARD (kama hazipo kwenye dashboard)
    // ================================================================
    function lxToast(message, type) {
        if (typeof window.toast === 'function') {
            try { return window.toast(message, type); } catch (_) { /* fall through */ }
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
            try { return await window.confirmBox(cfg); } catch (_) { /* fall through */ }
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

    // ================================================================
    // MODERN CSS FOR EXTENSIONS
    // ================================================================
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

    /* KPI cards used by renderDebts/Vault/Cases */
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

    /* Chips */
    .lx-chips{display:flex;gap:8px;flex-wrap:wrap}
    .lx-chip{border:1px solid #e2e8f0;background:#fff;border-radius:99px;padding:7px 15px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;color:#475569;transition:all .15s}
    .lx-chip:hover{background:#f8fafc;border-color:#cbd5e1}
    .lx-chip.active{background:#0f172a;color:#fff;border-color:#0f172a}

    /* Pills */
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

    /* LXD Modal */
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

    /* Templates grid */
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

    /* Template preview modal */
    .tpl-pv-box{background:#fff;border-radius:18px;max-width:860px;width:100%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 30px 70px rgba(0,0,0,.4)}
    .tpl-pv-head{background:#0f172a;color:#fff;padding:16px 22px;display:flex;justify-content:space-between;align-items:center;gap:12px}
    .tpl-pv-body{flex:1;overflow:auto;background:#f8fafc;min-height:460px}
    .tpl-pv-body iframe{width:100%;height:72vh;border:0;display:block}

    /* Overview rows */
    .lx-row{display:flex;justify-content:space-between;gap:12px;padding:12px 14px;border-radius:12px;background:#fff;border:1px solid #e2e8f0;margin-bottom:8px;cursor:pointer;transition:all .15s}
    .lx-row:hover{background:#f8fafc;border-color:#cbd5e1}
    .lx-row-main{flex:1;min-width:0}
    .lx-row-title{font-weight:800;color:#0f172a;font-size:13.5px}
    .lx-row-sub{color:#64748b;font-size:12px;margin-top:2px}
    .lx-row-side{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0}

    .lx-alert{border-radius:12px;padding:12px 15px;font-size:13px;margin-bottom:16px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155}
    `;

    // ================================================================
    // INJECT SIDEBAR LINKS & MODERN TAB SECTIONS
    // ================================================================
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
                a.setAttribute('onclick', `switchTab('${l.tab}'); return false;`);
                a.innerHTML = `<span style="font-size:17px;">${l.icon}</span><span class="nav-text">${l.label}</span><span class="nav-num">${l.num}</span>` +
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
                    <button type="button" class="lxm-hbtn" onclick="lxExtRefresh()">🔄 Sync Receivables</button>
                </div>
            </div>
            <div class="lx-kpi-grid" id="debtKpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:14px;margin-bottom:20px;"></div>
            <div class="lxm-panel">
                <div class="lxm-bar">
                    <div class="lx-chips" id="debtChips"></div>
                    <input type="search" id="searchDebts" class="lxm-search" placeholder="🔍 Search customer, order, contract…" oninput="lxRenderDebts()">
                </div>
                <div style="overflow-x:auto;" id="debtsContainer">
                    <div class="lx-empty">⏳ Loading post-paid receivables…</div>
                </div>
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
            <div class="lx-kpi-grid" id="vaultKpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:14px;margin-bottom:20px;"></div>
            <div class="lxm-panel">
                <div class="lxm-bar">
                    <div class="lx-chips">
                        <button type="button" class="lx-chip active" data-vtab="licenses" onclick="lxSwitchVaultSub('licenses')">📜 Licenses &amp; Statutory Filings</button>
                        <button type="button" class="lx-chip" data-vtab="governance" onclick="lxSwitchVaultSub('governance')">🏛️ Board &amp; SPV Governance</button>
                    </div>
                </div>
                <div id="vaultLicPane">
                    <div class="lxm-bar" style="padding-bottom:10px;">
                        <input type="search" id="searchVaultLic" class="lxm-search" placeholder="🔍 Search licenses…" oninput="lxRenderVault()">
                        <select id="filterVaultSt" class="lxm-search" style="min-width:160px;" onchange="lxRenderVault()">
                            <option value="">All statuses</option>
                            <option value="active">Active</option>
                            <option value="expiring">Expiring ≤ 30d</option>
                            <option value="expired">Expired</option>
                        </select>
                    </div>
                    <div style="overflow-x:auto;" id="vaultLicContainer"><div class="lx-empty">⏳ Loading licenses…</div></div>
                </div>
                <div id="vaultGovPane" style="display:none;">
                    <div class="lxm-bar" style="padding-bottom:10px;">
                        <input type="search" id="searchVaultGov" class="lxm-search" placeholder="🔍 Search governance records…" oninput="lxRenderVault()">
                        <select id="filterVaultCat" class="lxm-search" style="min-width:200px;" onchange="lxRenderVault()">
                            <option value="">All categories</option>
                            ${Object.entries(GOV_CAT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                        </select>
                    </div>
                    <div style="overflow-x:auto;" id="vaultGovContainer"><div class="lx-empty">⏳ Loading governance records…</div></div>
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
            <div class="lx-kpi-grid" id="caseKpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:14px;margin-bottom:20px;"></div>
            <div class="lxm-panel">
                <div class="lxm-bar">
                    <div class="lx-chips" id="caseChips"></div>
                    <input type="search" id="searchCases" class="lxm-search" placeholder="🔍 Search case number, title, party…" oninput="lxRenderCases()">
                </div>
                <div style="overflow-x:auto;" id="casesContainer">
                    <div class="lx-empty">⏳ Loading legal cases…</div>
                </div>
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
                    <input type="search" id="searchTemplates" class="lxm-search" placeholder="🔍 Search templates…" oninput="lxRenderTemplates()">
                    <select id="filterTplCat" class="lxm-search" style="min-width:200px;" onchange="lxRenderTemplates()">
                        <option value="">All categories</option>
                        ${Object.entries(TPL_CAT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                    </select>
                </div>
                <div id="templatesContainer"><div class="lx-empty">⏳ Loading templates…</div></div>
            </div>`;
        host.appendChild(secTpl);
    }

    // ================================================================
    // LOAD ALL EXTENSIONS DATA
    // ================================================================
    async function loadAllExtensions() {
        try {
            const [debts, vault, cases, templates] = await Promise.all([
                API.getPostpaidDebts().catch(() => []),
                API.getLegalVault().catch(() => []),
                API.getLegalCases().catch(() => []),
                API.getLegalTemplates().catch(() => [])
            ]);
            LX_EXT.debts = debts || [];
            LX_EXT.vault = vault || [];
            LX_EXT.cases = cases || [];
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

    // ================================================================
    // 06: DEBT RECOVERY RENDER & ACTIONS
    // ================================================================
    function renderDebts() {
        const overdue = LX_EXT.debts.filter(d => d.debtStatus === 'overdue');
        const within = LX_EXT.debts.filter(d => d.debtStatus === 'within-terms');
        const totalOverdueAmt = overdue.reduce((s, d) => s + Number(d.balance || 0), 0);
        const totalActiveCredit = [...overdue, ...within].reduce((s, d) => s + Number(d.balance || 0), 0);

        const badge = $('navDebtBadge');
        if (badge) { badge.textContent = overdue.length; badge.style.display = overdue.length ? '' : 'none'; }

        if ($('debtKpis')) {
            $('debtKpis').innerHTML = [
                ['🚨', 'Overdue Accounts', overdue.length, `Owed: ${money(totalOverdueAmt)}`, overdue.length ? 'red' : 'gray'],
                ['⏳', 'Within Credit Terms', within.length, 'Active post-paid deliveries', 'blue'],
                ['💰', 'Total Unpaid Credit', money(totalActiveCredit), 'Across all open post-paid orders', 'orange'],
                ['✅', 'Settled / Paid', LX_EXT.debts.filter(d => d.debtStatus === 'settled').length, 'Completed in full', 'green']
            ].map(k => `
                <div class="lx-kpi ${k[4]}">
                    <div class="lx-kpi-top"><span class="lx-kpi-ico">${k[0]}</span><span class="lx-kpi-label">${k[1]}</span></div>
                    <div class="lx-kpi-num">${k[2]}</div>
                    <div class="lx-kpi-sub">${E(k[3])}</div>
                </div>`).join('');
        }

        if ($('debtChips')) {
            $('debtChips').innerHTML = [
                ['overdue', `Overdue (${overdue.length})`],
                ['within-terms', `Within terms (${within.length})`],
                ['settled', 'Settled'],
                ['all', 'All Post-paid']
            ].map(([k, l]) => `<button type="button" class="lx-chip ${LX_EXT.debtFilter === k ? 'active' : ''}" onclick="lxSetDebtFilter('${k}')">${l}</button>`).join('');
        }

        const q = ($('searchDebts')?.value || '').trim().toLowerCase();
        let rows = LX_EXT.debts.filter(d =>
            !q || (d.customerName + ' ' + d.orderId + ' ' + (d.contract?.contractId || '')).toLowerCase().includes(q)
        );
        if (LX_EXT.debtFilter !== 'all') rows = rows.filter(d => d.debtStatus === LX_EXT.debtFilter);
        rows.sort((a, b) => b.daysOverdue - a.daysOverdue);

        $('debtsContainer').innerHTML = rows.length ? `
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead>
                    <tr style="background:#f8fafc;text-align:left;">
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Order / Contract</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Customer</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Balance Owed</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Due Date</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Status</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Notices Issued</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.map(d => {
                        const stPill = d.debtStatus === 'overdue'
                            ? `<span class="lx-pill red">${d.daysOverdue}d Overdue</span>`
                            : d.debtStatus === 'within-terms'
                                ? `<span class="lx-pill blue">${Math.abs(d.daysOverdue)}d left</span>`
                                : d.debtStatus === 'awaiting-delivery'
                                    ? `<span class="lx-pill gray">Awaiting delivery</span>`
                                    : `<span class="lx-pill green">Settled</span>`;
                        const lastNotice = (d.notices || [])[0];
                        return `
                            <tr style="border-bottom:1px solid #f1f5f9;">
                                <td style="padding:13px 12px;">
                                    <b>${E(d.orderId)}</b><br>
                                    <small class="lx-muted">${d.contract ? E(d.contract.contractId) : 'No contract'}</small>
                                </td>
                                <td style="padding:13px 12px;">
                                    <b>${E(d.customerName)}</b><br>
                                    <small class="lx-muted">${E(d.phone)}</small>
                                </td>
                                <td style="padding:13px 12px;">
                                    <b>${money(d.balance)}</b><br>
                                    <small class="lx-muted">of ${money(d.totalAmount)}</small>
                                </td>
                                <td style="padding:13px 12px;">${dt(d.dueDate)}<br><small class="lx-muted">${d.termsDays}d terms</small></td>
                                <td style="padding:13px 12px;">${stPill}</td>
                                <td style="padding:13px 12px;">
                                    ${lastNotice
                                        ? `<span class="lx-pill orange">${E(lastNotice.noticeNumber)}</span><br><small class="lx-muted">${E(lastNotice.noticeType)} · ${dt(lastNotice.issuedAt)}</small>`
                                        : '<span class="lx-muted">None</span>'}
                                </td>
                                <td style="padding:13px 12px;">
                                    ${d.debtStatus !== 'settled'
                                        ? `<button class="lx-chip" style="background:#2563eb;color:#fff;border-color:#2563eb;" onclick="lxOpenNoticeModal('${E(d.orderId)}')">📨 Issue Notice</button>`
                                        : '<span class="lx-muted">—</span>'}
                                </td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>` : '<div class="lx-empty">🎉 No accounts match this filter.</div>';
    }

    function openNoticeModal(orderId) {
        const d = LX_EXT.debts.find(x => x.orderId === orderId);
        if (!d) return;
        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
            <div class="lxd-box">
                <h3>📨 Issue Legal Debt Notice</h3>
                <p style="margin:4px 0 14px;color:#64748b;font-size:13px;">
                    Order <b>${E(d.orderId)}</b> — <b>${E(d.customerName)}</b> (Balance: ${money(d.balance)})
                </p>
                <div style="display:grid;gap:12px;">
                    <div>
                        <label class="lx-lbl">Action / Notice Type *</label>
                        <select id="dnType" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                            <option value="demand-notice">1st Formal Demand Notice (7-14 Days)</option>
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
                        <textarea id="dnNotes" rows="3" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;" placeholder="State demand terms and consequences…"></textarea>
                    </div>
                    <label style="display:flex;align-items:center;gap:8px;font-size:13px;">
                        <input type="checkbox" id="dnSuspend">
                        Also suspend customer's post-paid contract immediately (blocks new credit orders)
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
            <!DOCTYPE html><html><head><title>Demand Notice ${E(notice.noticeNumber)}</title>
            <style>
                body{font-family:Georgia,serif;max-width:740px;margin:40px auto;line-height:1.6;color:#111}
                .hdr{text-align:center;border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:24px}
                .meta{display:flex;justify-content:space-between;margin-bottom:20px;font-size:14px}
                .box{background:#f8fafc;border:1px solid #cbd5e1;padding:14px;margin:18px 0}
            </style></head><body>
                <div class="hdr">
                    <h2>MAK DC INVESTMENT COMPANY LIMITED</h2>
                    <div>Makete District Council SPV · P.O. Box Makete, Njombe, Tanzania</div>
                </div>
                <div class="meta">
                    <div>REF: ${E(notice.noticeNumber)}<br>ORDER: ${E(debt.orderId)}<br>CONTRACT: ${E(debt.contract?.contractId || 'N/A')}</div>
                    <div>DATE: ${dt(notice.issuedAt)}</div>
                </div>
                <p>TO:<br>${E(debt.customerName)}<br>Tel: ${E(debt.phone)}<br>Email: ${E(debt.email)}</p>
                <h3>RE: STATUTORY DEMAND NOTICE FOR OUTSTANDING BALANCE OF ${money(notice.amountOwed)}</h3>
                <p>
                    Take notice that pursuant to the supply agreement entered between yourself and MAK DC Investment Company Limited, you took delivery of construction materials under Order <b>${E(debt.orderId)}</b> whose payment fell due on <b>${dt(debt.dueDate)}</b>.
                </p>
                <div class="box">
                    <div><b>Total Order Value:</b> ${money(debt.totalAmount)}</div>
                    <div><b>Amount Paid:</b> ${money(debt.paidAmount)}</div>
                    <div><b>Outstanding Balance Due:</b> ${money(notice.amountOwed)}</div>
                    <div><b>Notice Type:</b> ${E(notice.noticeType.toUpperCase())}</div>
                    <div><b>Legal Particulars:</b> ${E(notice.notes || '')}</div>
                </div>
                <p>
                    You are hereby required to settle the full outstanding balance of <b>${money(notice.amountOwed)}</b> within <b>${notice.graceDays} days</b> from the date of this notice, failing which legal proceedings shall be instituted against you without further notice at your sole risk as to costs and interest.
                </p>
                <p>Yours faithfully,</p>
                <br><br>
                <p>___________________________<br>
                <b>${E(notice.issuedByName || 'Legal Counsel')}</b><br>
                For: MAK DC Investment Company Limited</p>
                <script>window.onload = () => window.print();</script>
            </body></html>`);
        win.document.close();
    }

    // ================================================================
    // 07: REGULATORY & SPV VAULT RENDER & MODAL
    // ================================================================
    function switchVaultSub(tab) {
        LX_EXT.vaultSub = tab;
        document.querySelectorAll('[data-vtab]').forEach(b => b.classList.toggle('active', b.dataset.vtab === tab));
        $('vaultLicPane').style.display = tab === 'licenses' ? 'block' : 'none';
        $('vaultGovPane').style.display = tab === 'governance' ? 'block' : 'none';
    }

    function renderVault() {
        const licenses = LX_EXT.vault.filter(x => x.kind === 'license');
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
        if (badge) { badge.textContent = alertTotal; badge.style.display = alertTotal ? '' : 'none'; }

        if ($('vaultKpis')) {
            $('vaultKpis').innerHTML = [
                ['✅', 'Active Licenses', active, 'Compliant & valid', 'green'],
                ['⏰', 'Expiring ≤ 30d', expiring, 'Initiate renewal now', expiring ? 'orange' : 'gray'],
                ['🚨', 'Expired Licenses', expired, 'Immediate compliance risk', expired ? 'red' : 'gray'],
                ['🏛️', 'Board & SPV Docs', governance.length, 'Resolutions, Deeds & MEMARTS', 'indigo']
            ].map(k => `
                <div class="lx-kpi ${k[4]}">
                    <div class="lx-kpi-top"><span class="lx-kpi-ico">${k[0]}</span><span class="lx-kpi-label">${k[1]}</span></div>
                    <div class="lx-kpi-num">${k[2]}</div>
                    <div class="lx-kpi-sub">${E(k[3])}</div>
                </div>`).join('');
        }

        // Licenses table
        const qLic = ($('searchVaultLic')?.value || '').trim().toLowerCase();
        const fSt = $('filterVaultSt')?.value || '';
        const licRows = licenses.filter(l => {
            const d = daysDiff(l.expiryDate);
            if (qLic && !(l.title + ' ' + (l.referenceNo || '') + ' ' + (l.authority || '')).toLowerCase().includes(qLic)) return false;
            if (fSt === 'expired') return d !== null && d < 0;
            if (fSt === 'expiring') return d !== null && d >= 0 && d <= 30;
            if (fSt === 'active') return d === null || d > 30;
            return true;
        }).sort((a, b) => (daysDiff(a.expiryDate) ?? 99999) - (daysDiff(b.expiryDate) ?? 99999));

        $('vaultLicContainer').innerHTML = licRows.length ? `
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead>
                    <tr style="background:#f8fafc;text-align:left;">
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Authority</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">License / Statutory Filing</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Ref No.</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Issued</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Expiry</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Status</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Doc</th>
                    </tr>
                </thead>
                <tbody>
                    ${licRows.map(l => {
                        const d = daysDiff(l.expiryDate);
                        const stPill = d === null
                            ? '<span class="lx-pill gray">Perpetual</span>'
                            : d < 0
                                ? `<span class="lx-pill red">Expired (${Math.abs(d)}d ago)</span>`
                                : d <= 30
                                    ? `<span class="lx-pill orange">Expiring in ${d}d</span>`
                                    : `<span class="lx-pill green">Active (${d}d left)</span>`;
                        return `
                            <tr style="border-bottom:1px solid #f1f5f9;">
                                <td style="padding:13px 12px;"><b>${E(l.authority)}</b></td>
                                <td style="padding:13px 12px;">
                                    <b>${E(l.title)}</b>
                                    ${l.notes ? `<br><small class="lx-muted">${E(l.notes)}</small>` : ''}
                                </td>
                                <td style="padding:13px 12px;">${E(l.referenceNo || '—')}</td>
                                <td style="padding:13px 12px;">${dt(l.issueDate)}</td>
                                <td style="padding:13px 12px;">${dt(l.expiryDate)}</td>
                                <td style="padding:13px 12px;">${stPill}</td>
                                <td style="padding:13px 12px;">
                                    ${l.fileData
                                        ? `<button class="lx-chip" onclick="lxPreviewVault(${l.id})">👁 Preview</button>`
                                        : '<span class="lx-muted">—</span>'}
                                </td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>` : '<div class="lx-empty">No regulatory licenses or filings found.</div>';

        // Governance table
        const qGov = ($('searchVaultGov')?.value || '').trim().toLowerCase();
        const fCat = $('filterVaultCat')?.value || '';
        const govRows = governance.filter(g => {
            if (qGov && !(g.title + ' ' + (g.referenceNo || '') + ' ' + (g.notes || '')).toLowerCase().includes(qGov)) return false;
            if (fCat && g.category !== fCat) return false;
            return true;
        });

        $('vaultGovContainer').innerHTML = govRows.length ? `
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead>
                    <tr style="background:#f8fafc;text-align:left;">
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Category</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Subject / Resolution</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Minute / Ref No.</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Date Passed</th>
                        <th style="padding:11px 12px;font-size:11px;text-transform:uppercase;color:#64748b;">Doc</th>
                    </tr>
                </thead>
                <tbody>
                    ${govRows.map(g => `
                        <tr style="border-bottom:1px solid #f1f5f9;">
                            <td style="padding:13px 12px;">${E(GOV_CAT[g.category] || g.category)}</td>
                            <td style="padding:13px 12px;">
                                <b>${E(g.title)}</b>
                                ${g.notes ? `<br><small class="lx-muted">${E(g.notes)}</small>` : ''}
                            </td>
                            <td style="padding:13px 12px;">${E(g.referenceNo || '—')}</td>
                            <td style="padding:13px 12px;">${dt(g.issueDate)}</td>
                            <td style="padding:13px 12px;">
                                ${g.fileData
                                    ? `<button class="lx-chip" onclick="lxPreviewVault(${g.id})">👁 Preview Doc</button>`
                                    : '<span class="lx-muted">No file</span>'}
                            </td>
                        </tr>`).join('')}
                </tbody>
            </table>` : '<div class="lx-empty">No Board Resolutions or SPV governance records found.</div>';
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
                        <input type="text" id="vmTitle" value="${E(existing?.title || '')}" placeholder="${isLic ? 'e.g. TBS Mark of Quality — Concrete Blocks' : 'e.g. Board Resolution Approving Q3 Credit Policy'}" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                    </div>
                    <div class="lx-grid2">
                        <div>
                            <label class="lx-lbl">Certificate / Minute No.</label>
                            <input type="text" id="vmRef" value="${E(existing?.referenceNo || '')}" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                        </div>
                        <div>
                            <label class="lx-lbl">${isLic ? 'Issue Date *' : 'Date Passed *'}</label>
                            <input type="date" id="vmIssue" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                        </div>
                    </div>
                    ${isLic
                        ? `<div>
                            <label class="lx-lbl">Expiry Date (blank if perpetual)</label>
                            <input type="date" id="vmExpiry" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                           </div>`
                        : ''}
                    <div>
                        <label class="lx-lbl">Attach Scan / PDF (Max 5MB)</label>
                        <input type="file" id="vmFile" accept=".pdf,image/*" style="width:100%;">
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
            const title = $('vmTitle').value.trim(), issueDate = $('vmIssue').value;
            if (!title || !issueDate) { $('vmErr').textContent = '⚠ Title and date are required.'; return; }
            const file = $('vmFile').files[0];
            if (file && file.size > 5 * 1024 * 1024) { $('vmErr').textContent = '⚠ File must be under 5MB.'; return; }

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
                    fileName, fileData,
                    renewedFromId: existing?.id || null
                });
                ov.remove();
                lxToast('✅ Saved to Regulatory & SPV Vault', 'success');
                await loadAllExtensions();
            }, $('vmSave'), 'Saving…');
        };
    }
    // ================================================================
    // 08: CASES, CLAIMS & LITIGATION RENDER, DETAILS & UPDATE MODALS
    // ================================================================
    function renderCases() {
        const active = LX_EXT.cases.filter(c => c.status !== 'closed');
        const closed = LX_EXT.cases.filter(c => c.status === 'closed');
        const upcoming = active.filter(c => { const d = daysDiff(c.nextHearingDate); return d !== null && d >= 0 && d <= 14; });
        const exposure = active.reduce((s, c) => s + Number(c.claimAmount || 0), 0);

        const badge = $('navCaseBadge');
        if (badge) { badge.textContent = upcoming.length; badge.style.display = upcoming.length ? '' : 'none'; }

        if ($('caseKpis')) {
            $('caseKpis').innerHTML = [
                ['⚖️', 'Active Cases & Claims', active.length, 'Open disputes & suits', active.length ? 'blue' : 'gray'],
                ['📅', 'Hearings ≤ 14 Days', upcoming.length, 'Upcoming court/CMA dates', upcoming.length ? 'orange' : 'gray'],
                ['💰', 'Total Claim Exposure', money(exposure), 'Active financial claims', 'purple'],
                ['✅', 'Closed / Resolved', closed.length, 'Concluded matters', 'green']
            ].map(k => `<div class="lx-kpi ${k[4]}"><div class="lx-kpi-top"><span class="lx-kpi-ico">${k[0]}</span><span class="lx-kpi-label">${k[1]}</span></div><div class="lx-kpi-num">${k[2]}</div><div class="lx-kpi-sub">${E(k[3])}</div></div>`).join('');
        }

        if ($('caseChips')) {
            $('caseChips').innerHTML = [['active', `Active (${active.length})`], ['closed', `Closed (${closed.length})`], ['all', 'All Matters']]
                .map(([k, l]) => `<button type="button" class="lx-chip ${LX_EXT.caseFilter === k ? 'active' : ''}" onclick="lxSetCaseFilter('${k}')">${l}</button>`).join('');
        }

        const q = ($('searchCases')?.value || '').trim().toLowerCase();
        let rows = LX_EXT.cases.filter(c => !q || (c.caseNumber + ' ' + c.title + ' ' + c.opposingParty + ' ' + (c.courtOrForum || '') + ' ' + (c.orderId || '')).toLowerCase().includes(q));
        if (LX_EXT.caseFilter === 'active') rows = rows.filter(c => c.status !== 'closed');
        if (LX_EXT.caseFilter === 'closed') rows = rows.filter(c => c.status === 'closed');

        $('casesContainer').innerHTML = rows.length ? `
            <div class="lx-table-wrap"><table class="lx-table">
                <thead><tr><th>Case No.</th><th>Matter / Opposing Party</th><th>Forum / Counsel</th><th>Claim Value</th><th>Next Hearing</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                <tbody>${rows.map(c => {
                    const st = CASE_STATUS[c.status] || [c.status, 'gray'];
                    const hd = daysDiff(c.nextHearingDate);
                    const isWebClaim = (c.createdByName || '').includes('Customer Portal');
                    return `<tr>
                        <td>
                            <b>${E(c.caseNumber)}</b>
                            ${isWebClaim ? '<br><span class="lx-pill purple" style="font-size:10px;">🌐 Web Claim</span>' : ''}
                            <br><small class="lx-muted">${E(CASE_CAT[c.category] || c.category)}</small>
                        </td>
                        <td>
                            <b>${E(c.title)}</b>
                            <br><small class="lx-muted">vs. ${E(c.opposingParty)}</small>
                            ${c.orderId ? `<br><small style="color:#0288d1;font-weight:700;">📦 Order: ${E(c.orderId)}</small>` : ''}
                            ${c.latestUpdate ? `<br><small style="color:#334155;"><i>Update: ${E(c.latestUpdate)}</i></small>` : ''}
                        </td>
                        <td>${E(c.courtOrForum || '—')}<br><small class="lx-muted">${E(c.externalCounsel || 'In-house')}</small></td>
                        <td><b>${money(c.claimAmount)}</b></td>
                        <td>${dt(c.nextHearingDate)}${hd !== null && hd >= 0 && hd <= 14 ? `<br><span class="lx-pill orange">In ${hd}d</span>` : ''}</td>
                        <td><span class="lx-pill ${st[1]}">${st[0]}</span></td>
                        <td style="text-align:right;white-space:nowrap;">
                            <button class="action-btn primary" style="padding:6px 11px;border-radius:7px;border:none;cursor:pointer;font-size:12px;margin-right:4px;" onclick="lxOpenCaseDetails(${c.id})">👁️ Read Details</button>
                            <button class="fc-btn line" style="padding:5px 10px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;cursor:pointer;font-size:12px;font-weight:700;margin-right:4px;" onclick="lxPrintCase(${c.id})" title="Print or Save as PDF">🖨️ PDF</button>
                            ${c.status === 'closed'
                                ? `<span class="lx-pill gray" style="padding:6px 10px;font-weight:700;">🔒 Closed</span>`
                                : `<button class="action-btn blue" style="padding:6px 11px;border-radius:7px;border:none;cursor:pointer;font-size:12px;" onclick="lxOpenCaseUpdate(${c.id})">✏️ Update</button>`}
                        </td>
                    </tr>`;
                }).join('')}</tbody>
            </table></div>` : '<div class="lx-empty">No cases or claims recorded.</div>';
    }

    function openCaseDetails(id) {
        const c = LX_EXT.cases.find(x => x.id === id);
        if (!c) return;
        const st = CASE_STATUS[c.status] || [c.status, 'gray'];
        const isClosed = c.status === 'closed';

        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
            <div class="lxd-box question" style="max-width:680px;width:95%;text-align:left;padding:0;overflow:hidden;">
                <div style="background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;padding:20px 24px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                    <div>
                        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:#93c5fd;">
                            ${E(c.caseNumber)} · ${E(CASE_CAT[c.category] || c.category)}
                        </div>
                        <h3 style="margin:4px 0 6px;font-size:19px;color:#fff;">${E(c.title)}</h3>
                        <span class="lx-pill ${st[1]}">${st[0]}</span>
                        ${isClosed ? `<span class="lx-pill gray" style="margin-left:6px;">🔒 Read-Only Record</span>` : ''}
                    </div>
                    <button type="button" id="cdCloseTop" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:32px;height:32px;border-radius:50%;font-size:16px;cursor:pointer;">✕</button>
                </div>

                <div style="padding:22px 24px;max-height:72vh;overflow-y:auto;">
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:16px;font-size:13px;">
                        <div><span class="lx-muted" style="display:block;font-size:11px;text-transform:uppercase;font-weight:700;">Claimant / Opposing Party</span><b>${E(c.opposingParty)}</b></div>
                        <div><span class="lx-muted" style="display:block;font-size:11px;text-transform:uppercase;font-weight:700;">Claim Exposure</span><b style="color:#b91c1c;">${money(c.claimAmount)}</b></div>
                        <div><span class="lx-muted" style="display:block;font-size:11px;text-transform:uppercase;font-weight:700;">Linked Order ID</span><b>${E(c.orderId || 'None')}</b></div>
                        <div><span class="lx-muted" style="display:block;font-size:11px;text-transform:uppercase;font-weight:700;">Forum / Desk</span><b>${E(c.courtOrForum || '—')}</b></div>
                        <div><span class="lx-muted" style="display:block;font-size:11px;text-transform:uppercase;font-weight:700;">Submitted On</span><b>${dt(c.createdAt)}</b></div>
                        <div><span class="lx-muted" style="display:block;font-size:11px;text-transform:uppercase;font-weight:700;">Next Hearing / Mention</span><b>${isClosed ? 'Concluded' : dt(c.nextHearingDate)}</b></div>
                    </div>

                    <div style="margin-bottom:16px;">
                        <label class="lx-lbl" style="margin-bottom:6px;display:block;">📄 Full Claim Statement / Particulars (Maelezo Kamili ya Mteja)</label>
                        <div style="background:#fff;border:1.5px solid #cbd5e1;border-radius:12px;padding:14px 16px;font-size:13.5px;line-height:1.7;color:#1e293b;white-space:pre-wrap;">${E(c.summary || 'Hakuna maelezo ya ziada yaliyoandikwa.')}</div>
                    </div>

                    <div>
                        <label class="lx-lbl" style="margin-bottom:6px;display:block;">⚖️ Current Legal Status &amp; Action Note (Inaonekana pia kwa mteja akifuatilia)</label>
                        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:12px 14px;font-size:13px;color:#1e3a8a;white-space:pre-wrap;">${E(c.latestUpdate || 'Pending initial legal review.')}</div>
                    </div>
                </div>

                <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                    <small class="lx-muted">Source: ${E(c.createdByName || 'Legal Department')}</small>
                    <div style="display:flex;gap:8px;">
                        <button type="button" class="lxd-btn ghost" id="cdClose">Close</button>
                        <button type="button" class="lxd-btn success" id="cdPrint">🖨️ Print / Save PDF</button>
                        ${!isClosed ? `<button type="button" class="lxd-btn info" id="cdUpdate">✏️ Record Action / Update</button>` : ''}
                    </div>
                </div>
            </div>`;
        document.body.appendChild(ov);

        $('cdClose').onclick = () => ov.remove();
        $('cdCloseTop').onclick = () => ov.remove();
        $('cdPrint').onclick = () => printCaseDocument(id);
        if ($('cdUpdate')) {
            $('cdUpdate').onclick = () => {
                ov.remove();
                openCaseUpdate(id);
            };
        }
    }
        // ================================================================
    // 🖨️ PRINT / DOWNLOAD OFFICIAL LEGAL CASE DOCUMENT (PDF / PRINT)
    // ================================================================
    function printCaseDocument(id) {
        const c = LX_EXT.cases.find(x => x.id === id);
        if (!c) return;
        const st = CASE_STATUS[c.status] || [c.status, 'gray'];
        const isClosed = c.status === 'closed';

        const win = window.open('', '_blank');
        if (!win) {
            lxToast('⚠ Ruhusu pop-ups kwenye browser yako ili kupakua nyaraka.', 'warning');
            return;
        }

        win.document.write(`<!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <title>Legal Dossier — ${E(c.caseNumber)}</title>
            <style>
                body{font-family:'Times New Roman',Georgia,serif;max-width:780px;margin:32px auto;color:#111;line-height:1.6;padding:0 20px}
                .hdr{text-align:center;border-bottom:3px double #0f172a;padding-bottom:14px;margin-bottom:20px}
                .hdr h1{margin:0;font-size:20px;letter-spacing:.5px;text-transform:uppercase}
                .hdr .sub{font-size:12px;color:#475569;font-family:Arial,sans-serif;margin-top:3px}
                .doc-title{background:#f1f5f9;border:1px solid #cbd5e1;padding:10px 14px;text-align:center;font-family:Arial,sans-serif;font-weight:800;font-size:14px;text-transform:uppercase;letter-spacing:.8px;margin-bottom:18px}
                table{width:100%;border-collapse:collapse;margin-bottom:20px;font-family:Arial,sans-serif;font-size:12.5px}
                th,td{border:1px solid #94a3b8;padding:9px 12px;text-align:left}
                th{background:#f8fafc;width:24%;color:#334155;text-transform:uppercase;font-size:11px}
                h4{font-family:Arial,sans-serif;font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:#0f172a;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin:18px 0 8px}
                .box{border:1px solid #cbd5e1;background:#fafafa;padding:14px 16px;border-radius:4px;white-space:pre-wrap;font-size:13.5px}
                .stamp{margin-top:22px;padding:12px 16px;border:2px solid ${isClosed ? '#16a34a' : '#0288D1'};background:${isClosed ? '#f0fdf4' : '#f0f9ff'};font-family:Arial,sans-serif;font-size:12px}
                .signs{margin-top:55px;display:flex;justify-content:space-between;gap:40px;font-family:Arial,sans-serif;font-size:12px}
                .signs div{flex:1}
                .line{border-top:1px solid #111;margin-top:42px;padding-top:6px}
                @media print{body{margin:15px auto}.no-print{display:none}}
            </style>
        </head>
        <body>
            <div class="no-print" style="text-align:right;margin-bottom:12px;">
                <button onclick="window.print()" style="padding:9px 18px;background:#0f172a;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;">🖨️ Print / Save as PDF</button>
            </div>

            <div class="hdr">
                <h1>MAK DC Investment Company Limited</h1>
                <div class="sub">Makete District Council Special Purpose Vehicle (SPV) · P.O. Box Makete, Njombe, Tanzania</div>
                <div class="sub" style="font-weight:700;color:#0f172a;margin-top:4px;">OFFICE OF THE LEGAL COUNSEL &amp; COMPLIANCE</div>
            </div>

            <div class="doc-title">
                ${isClosed ? 'Official Legal Case Closure &amp; Resolution Record' : 'Official Legal Case &amp; Claim Dossier'} — ${E(c.caseNumber)}
            </div>

            <table>
                <tr>
                    <th>Case / Claim Ref</th><td><b>${E(c.caseNumber)}</b></td>
                    <th>Current Status</th><td><b>${E(st[0].toUpperCase())}</b></td>
                </tr>
                <tr>
                    <th>Matter Category</th><td>${E(CASE_CAT[c.category] || c.category)}</td>
                    <th>Date Registered</th><td>${dt(c.createdAt)}</td>
                </tr>
                <tr>
                    <th>Claimant / Party</th><td>${E(c.opposingParty)}</td>
                    <th>Linked Order ID</th><td>${E(c.orderId || 'N/A')}</td>
                </tr>
                <tr>
                    <th>Forum / Tribunal</th><td>${E(c.courtOrForum || 'Internal Legal Desk')}</td>
                    <th>Claim Exposure</th><td><b>${money(c.claimAmount)}</b></td>
                </tr>
                <tr>
                    <th>External Counsel</th><td>${E(c.externalCounsel || 'In-House Legal Counsel')}</td>
                    <th>${isClosed ? 'Date Concluded' : 'Next Hearing'}</th><td>${isClosed ? dt(c.updatedAt) : dt(c.nextHearingDate)}</td>
                </tr>
            </table>

            <h4>1. Subject Matter</h4>
            <div class="box" style="font-weight:700;">${E(c.title)}</div>

            <h4>2. Particulars of Claim / Statement of Facts</h4>
            <div class="box">${E(c.summary || 'No detailed statement recorded.')}</div>

            <h4>3. Legal Findings, Proceedings &amp; ${isClosed ? 'Final Resolution' : 'Current Action Note'}</h4>
            <div class="box">${E(c.latestUpdate || 'Matter under active legal review.')}</div>

            <div class="stamp">
                <b>LEGAL CERTIFICATION:</b> This document is an official record generated from the MAK DC Investment Company Limited Legal Management System on <b>${dt(new Date())}</b>.
            </div>

            <div class="signs">
                <div>
                    <div class="line">
                        <b>Prepared &amp; Certified By:</b><br>
                        Legal Counsel<br>
                        MAK DC Investment Company Limited
                    </div>
                </div>
                <div>
                    <div class="line">
                        <b>Noted / Approved By:</b><br>
                        Managing Director / CEO<br>
                        MAK DC Investment Company Limited
                    </div>
                </div>
            </div>

            <script>window.onload = () => window.print();</script>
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
            <div class="lxd-box" style="max-width:480px;">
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
                        <textarea id="cuNote" rows="3" placeholder="What happened in court/mediation today?" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">${E(c.latestUpdate || '')}</textarea>
                    </div>
                </div>
                <div class="lxd-actions">
                    <button type="button" class="lxd-btn ghost" id="cuCancel">Cancel</button>
                    <button type="button" class="lxd-btn info" id="cuSave">💾 Save Update</button>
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

    // ================================================================
    // 09: STANDARD LEGAL TEMPLATES
    // ================================================================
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
                        <div class="tpl-meta" style="margin-top:10px;">
                            📎 ${E(t.fileName || 'Document')} · Updated ${dt(t.updatedAt)} by ${E(t.uploadedByName || 'Legal')}
                        </div>
                    </div>
                    <div class="tpl-actions">
                        <button type="button" class="tpl-btn" onclick="lxPreviewTemplate(${t.id})">👁 Preview</button>
                        <a class="tpl-btn pri" href="${E(url)}" download="${E(t.fileName || 'template')}">⬇ Download</a>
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
                            ? `<div style="padding:10px;text-align:center;"><img src="${E(url)}" alt="${E(t.title)}" style="max-width:100%;"></div>`
                            : `<div style="text-align:center;padding:60px 20px;color:#64748b;">
                                <div style="font-size:46px;margin-bottom:8px;">📝</div>
                                <h4 style="margin:0 0 6px;color:#0f172a;">Word Document (.doc / .docx)</h4>
                                <p style="font-size:13px;margin:0 0 14px;">Browser preview is only available for PDF and Image files. Click below to open or edit in Word.</p>
                                <a class="tpl-btn pri" style="display:inline-flex;" href="${E(url)}" download="${E(t.fileName)}">⬇ Download ${E(t.fileName)}</a>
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
            <div class="lxd-box" style="max-width:500px;">
                <h3>${isEdit ? '🖋️ Edit Legal Template' : '📄 Upload Standard Legal Template'}</h3>
                <div style="display:grid;gap:10px;margin-top:12px;">
                    <div>
                        <label class="lx-lbl">Template Title *</label>
                        <input type="text" id="tmTitle" value="${E(existing?.title || '')}" placeholder="e.g. Standard Post-Paid Concrete Block Supply Agreement" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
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
                            <input type="text" id="tmVer" value="${E(existing?.version || 'v1.0')}" placeholder="e.g. v1.1" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">
                        </div>
                    </div>
                    <div>
                        <label class="lx-lbl">${isEdit ? 'Replace File (optional — leave blank to keep current)' : 'Template File (.pdf, .doc, .docx) *'}</label>
                        <input type="file" id="tmFile" accept=".pdf,.doc,.docx,image/*" style="width:100%;">
                        ${isEdit ? `<small class="lx-muted">Current file: ${E(existing.fileName)}</small>` : ''}
                    </div>
                    <div>
                        <label class="lx-lbl">Usage Instructions</label>
                        <textarea id="tmDesc" rows="2" placeholder="When should Finance or Sales use this template?" style="width:100%;padding:9px;border-radius:8px;border:1px solid #cbd5e1;">${E(existing?.description || '')}</textarea>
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

 // ================================================================
// 🚀 MODERN LEGAL COMMAND CENTER (OVERVIEW V2.0)
// ================================================================
function renderModernOverview() {
    const ov = window.CT?.overview || { counts: {}, waiting: [], expiring: [], recentEvents: [], approvedValue: 0 };
    const c = ov.counts || {};

    // 1. Takwimu za moduli zote
    const licenses = LX_EXT.vault.filter(x => x.kind === 'license');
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

    // 2. Legal Health Score (100% minus risk deductions)
    let score = 100;
    score -= expiredLic.length * 15;
    score -= expiringLic.length * 5;
    score -= overdueDebts.length * 6;
    score -= (c.returnedToMe || 0) * 5;
    score = Math.max(35, Math.min(100, score));
    const scoreColor = score >= 85 ? '#22c55e' : score >= 65 ? '#f59e0b' : '#ef4444';
    const scoreLabel = score >= 85 ? 'Strong Compliance' : score >= 65 ? 'Moderate Risk' : 'Action Required';

    // 3. Kadi 6 za KPI (Mikataba + Madeni + Leseni + Kesi)
    const kpiHost = $('lxKpis');
    if (kpiHost) {
        kpiHost.style.gridTemplateColumns = 'repeat(auto-fit, minmax(185px, 1fr))';
        kpiHost.innerHTML = [
            ['⏳', 'Awaiting Review', c.awaitingReview || 0, c.returnedToMe ? `${c.returnedToMe} returned for rework` : 'Contract review queue', (c.awaitingReview || 0) ? 'blue' : 'gray', "switchTab('tabQueue')"],
            ['⚠️', 'Overdue Credit', overdueDebts.length, overdueDebts.length ? `Owed: ${money(overdueTotal)}` : 'No overdue post-paid', overdueDebts.length ? 'red' : 'green', "switchTab('tabDebts')"],
            ['🏛️', 'Licenses & SPV', licenses.length, expiredLic.length ? `${expiredLic.length} expired!` : expiringLic.length ? `${expiringLic.length} expiring ≤30d` : `${governance.length} board docs`, expiredLic.length ? 'red' : expiringLic.length ? 'orange' : 'teal', "switchTab('tabVault')"],
            ['⚖️', 'Active Cases & CMA', activeCases.length, upcomingHearings.length ? `${upcomingHearings.length} hearing(s) ≤14d` : 'Court & labor dockets', upcomingHearings.length ? 'orange' : 'purple', "switchTab('tabCases')"],
            ['✅', 'Active Contracts', c.approved || 0, `Worth ${money(ov.approvedValue || 0)}`, 'green', "switchTab('tabApproved')"],
            ['⏰', 'Expiring ≤ 30d', (c.expiringSoon || 0) + expiringLic.length, `${c.expiringSoon || 0} contracts · ${expiringLic.length} licenses`, ((c.expiringSoon || 0) + expiringLic.length) ? 'orange' : 'gray', "switchTab('tabApproved')"]
        ].map(k => `
            <div class="lx-kpi ${k[4]}" onclick="${k[5]}" style="cursor:pointer;transition:transform .15s;">
                <div class="lx-kpi-top"><span class="lx-kpi-ico">${k[0]}</span><span class="lx-kpi-label">${k[1]}</span></div>
                <div class="lx-kpi-num">${k[2]}</div>
                <div class="lx-kpi-sub">${E(k[3])}</div>
            </div>`).join('');
    }

    // 4. Hero Banner (Legal Health Score + Summary)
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
            <div style="width:42px;height:42px;border-radius:50%;background:${scoreColor};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;box-shadow:0 4px 12px rgba(0,0,0,.2);">
                ${score}%
            </div>
            <div>
                <div style="font-size:10px;text-transform:uppercase;letter-spacing:.8px;opacity:.85;font-weight:700;">Legal Health Index</div>
                <div style="font-size:13px;font-weight:800;">${scoreLabel} · <span style="font-weight:500;opacity:.9;">${LX_EXT.templates.length} active templates</span></div>
            </div>`;
    }

    // 5. Quick Legal Actions Strip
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

    // 6. Priority Attention (Contracts + Overdue Debts + Hearings)
    const attBox = $('lxAttention');
    if (attBox) {
        const unified = [];
        (ov.waiting || []).forEach(w => unified.push({
            icon: '📄', title: `${w.party} · ${w.contractId}`,
            sub: `Contract Review · ${money(w.value)}`,
            pill: w.returnedTo === 'lawyer' ? '<span class="lx-pill orange">Returned</span>' : '<span class="lx-pill blue">To Vet</span>',
            meta: `${w.waitingDays}d waiting`,
            click: `openReview(${w.id})`
        }));
        overdueDebts.slice(0, 3).forEach(d => unified.push({
            icon: '⚠️', title: `${d.customerName} · ${d.orderId}`,
            sub: `Overdue Post-Paid · Balance ${money(d.balance)}`,
            pill: `<span class="lx-pill red">${d.daysOverdue}d overdue</span>`,
            meta: d.notices && d.notices.length ? `${d.notices.length} notice(s)` : 'No notice yet',
            click: `switchTab('tabDebts')`
        }));
        upcomingHearings.slice(0, 3).forEach(cs => {
            const hd = daysDiff(cs.nextHearingDate);
            unified.push({
                icon: '⚖️', title: `${cs.caseNumber} vs ${cs.opposingParty}`,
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

    // 7. Regulatory & Licenses Radar (Expiring Soon)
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
    // ================================================================
// 📖 INTERACTIVE SYSTEM GUIDE & SPOTLIGHT TOUR
// ================================================================
(function () {
    'use strict';

    const $ = (id) => document.getElementById(id);

    // Fallback toast (kama dashboard haina toast yake)
    function lxToast(message, type) {
        if (typeof window.toast === 'function') {
            try { return window.toast(message, type); } catch (_) { /* fall through */ }
        }
        let box = $('lxToasts');
        if (!box) {
            box = document.createElement('div');
            box.id = 'lxToasts';
            box.style.cssText = 'position:fixed;top:84px;right:20px;z-index:100001;display:flex;flex-direction:column;gap:10px;pointer-events:none;';
            document.body.appendChild(box);
        }
        const colors = { success: '#16a34a', error: '#dc2626', info: '#2563eb', warning: '#f59e0b' };
        const t = document.createElement('div');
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

    function injectGuideTrigger() {
        // 1. Ongeza kitufe kwenye Quick Actions za pembeni (Sidebar)
        const quickBox = document.querySelector('.sidebar-quick, .quick-actions');
        if (quickBox && !$('btnOpenSystemGuide')) {
            const btn = document.createElement('button');
            btn.id = 'btnOpenSystemGuide';
            btn.type = 'button';
            btn.style.cssText = 'width:100%;margin-top:8px;padding:9px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.14);color:#fff;font-weight:700;font-size:12px;cursor:pointer;font-family:inherit;';
            btn.innerHTML = '📖 Jinsi Mfumo Unavyofanya Kazi';
            btn.onclick = () => openSystemGuide('workflow');
            quickBox.appendChild(btn);
        }

        // 2. Ongeza kitufe kwenye Quick Actions Strip ya Overview
        const strip = $('lxQuickActionsStrip');
        if (strip && !$('btnOverviewGuide')) {
            const b = document.createElement('button');
            b.id = 'btnOverviewGuide';
            b.type = 'button';
            b.className = 'lx-btn';
            b.style.cssText = 'background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff;border:none;';
            b.innerHTML = '📖 Mwongozo &amp; Tour ya Mfumo';
            b.onclick = () => openSystemGuide('workflow');
            strip.appendChild(b);
        }
    }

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
            <div class="lxd-box" style="max-width:820px;width:95%;padding:0;overflow:hidden;text-align:left;">
                <div style="background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 60%,#0284c7 100%);color:#fff;padding:22px 26px;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;">
                    <div>
                        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1.2px;color:#93c5fd;">📖 Interactive System Manual</div>
                        <h3 style="margin:4px 0 4px;font-size:20px;color:#fff;">Jinsi Legal Dashboard Inavyofanya Kazi</h3>
                        <p style="margin:0;font-size:12.5px;color:rgba(255,255,255,.82);">Mwongozo wa vitendo wa mtiririko wa kazi za kisheria — MAK DC Investment Company LTD</p>
                    </div>
                    <div style="display:flex;gap:8px;align-items:center;">
                        <button type="button" id="gdStartTour" style="padding:9px 16px;border-radius:10px;border:none;background:#22c55e;color:#fff;font-weight:800;font-size:12.5px;cursor:pointer;font-family:inherit;">🎯 Anza Ziara (Live Tour)</button>
                        <button type="button" id="gdCloseTop" style="background:rgba(255,255,255,.16);border:none;color:#fff;width:34px;height:34px;border-radius:50%;font-size:16px;cursor:pointer;">✕</button>
                    </div>
                </div>

                <div style="display:flex;gap:6px;padding:12px 24px 0;background:#f8fafc;border-bottom:1px solid #e2e8f0;flex-wrap:wrap;">
                    <button type="button" class="lxp-tab active" data-gdtab="workflow" style="border:none;background:none;padding:10px 14px;font-weight:700;font-size:13px;color:#0f172a;cursor:pointer;font-family:inherit;border-bottom:3px solid #2563eb;margin-bottom:-1px;">🔄 Mtiririko wa Kazi</button>
                    <button type="button" class="lxp-tab" data-gdtab="modules" style="border:none;background:none;padding:10px 14px;font-weight:700;font-size:13px;color:#64748b;cursor:pointer;font-family:inherit;border-bottom:3px solid transparent;margin-bottom:-1px;">🧭 Sehemu Zote (01–09)</button>
                    <button type="button" class="lxp-tab" data-gdtab="faq" style="border:none;background:none;padding:10px 14px;font-weight:700;font-size:13px;color:#64748b;cursor:pointer;font-family:inherit;border-bottom:3px solid transparent;margin-bottom:-1px;">❓ Maswali ya Haraka</button>
                </div>

                <div style="padding:22px 26px;max-height:66vh;overflow-y:auto;background:#fff;">
                    <!-- TAB 1: WORKFLOW -->
                    <div data-gdpane="workflow">
                        <div style="margin-bottom:18px;">
                            <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#0284c7;margin-bottom:8px;">1. Mzunguko wa Mkataba wa Mkopo (Post-Paid Contract Pipeline)</div>
                            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;align-items:stretch;">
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
                        </div>

                        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;">
                            <div style="border:1.5px solid #e2e8f0;border-left:4px solid #dc2626;border-radius:12px;padding:14px;">
                                <div style="font-weight:800;font-size:13.5px;color:#0f172a;margin-bottom:4px;">⚠️ Mteja Akichelewesha Malipo</div>
                                <div style="font-size:12.5px;color:#475569;line-height:1.5;">Oda ikipitisha siku za mkataba, huonekana <b>06 Debt Recovery</b>. Unatoa <b>Demand Notice</b> na unaweza kusimamisha mkataba wake asikopeshwe tena.</div>
                            </div>
                            <div style="border:1.5px solid #e2e8f0;border-left:4px solid #f59e0b;border-radius:12px;padding:14px;">
                                <div style="font-weight:800;font-size:13.5px;color:#0f172a;margin-bottom:4px;">🏛️ Leseni &amp; Utawala wa SPV</div>
                                <div style="font-size:12.5px;color:#475569;line-height:1.5;">Vyeti vya <b>BRELA, TBS, NEMC, OSHA</b> vinavyokaribia kuisha vinatoa tahadhari siku 30 kabla kwako, kwa Manager, na kwa CEO.</div>
                            </div>
                            <div style="border:1.5px solid #e2e8f0;border-left:4px solid #2563eb;border-radius:12px;padding:14px;">
                                <div style="font-weight:800;font-size:13.5px;color:#0f172a;margin-bottom:4px;">🌐 Malalamiko Kutoka Website</div>
                                <div style="font-size:12.5px;color:#475569;line-height:1.5;">Mteja akijaza lalamiko kwenye <b>feedback.html</b>, linaingia <b>08 Cases &amp; Claims</b> likiwa na namba <code>CASE-2026-XXXX</code>.</div>
                            </div>
                        </div>
                    </div>

                    <!-- TAB 2: MODULES 01-09 -->
                    <div data-gdpane="modules" style="display:none;">
                        ${modulesHtml}
                    </div>

                    <!-- TAB 3: FAQ -->
                    <div data-gdpane="faq" style="display:none;">
                        ${faqHtml}
                    </div>
                </div>

                <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                    <div style="font-size:12px;color:#64748b;">MAK DC Investment Company LTD · Legal Portal v2.5</div>
                    <button type="button" id="gdCloseBtn" style="padding:9px 18px;border-radius:10px;border:none;background:#0f172a;color:#fff;font-weight:800;font-size:12.5px;cursor:pointer;font-family:inherit;">Funga Mwongozo</button>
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

        // Fungua tab husika mtu anapobonyeza "Fungua →" kwenye modules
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

    // Expose globally
    window.lxOpenSystemGuide = openSystemGuide;
    window.lxStartTour = () => startInteractiveTour(0);
    window.lxInjectGuideTrigger = injectGuideTrigger;

    // Auto-inject baada ya DOM kuwa tayari
    function boot() {
        // Subiri kidogo ili tabs nyingine ziwe zimewashwa
        setTimeout(() => {
            injectGuideTrigger();
        }, 1200);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
    // ================================================================
    // ✨ MODERNIZE CORE CONTRACT TABS (02 Review Queue -> 05 All Contracts)
    // ================================================================
    function upgradeCoreContractTabs() {
        const coreTabs = [
            {
                id: 'tabQueue',
                eyebrow: '⚖️ 02 · Legal Vetting Queue',
                title: 'Contract Review Queue',
                desc: 'Mikataba mipya kutoka Finance na iliyorejeshwa na Manager/CEO inayohitaji uchambuzi na maoni yako ya kisheria.',
                badgeId: 'queueBadge'
            },
            {
                id: 'tabApproval',
                eyebrow: '🏛️ 03 · Executive Sign-Off Pipeline',
                title: 'Contracts In Approval & Rework',
                desc: 'Fuatilia mikataba iliyotumwa kwa Manager na CEO kwa idhini, au iliyorudishwa Finance kwa marekebisho.',
                badgeId: null
            },
            {
                id: 'tabApproved',
                eyebrow: '✅ 04 · Active Credit Facilities',
                title: 'Approved Contracts Register',
                desc: 'Daftari rasmi la mikataba iliyoidhinishwa na CEO inayotumika kwa oda za mkopo (Post-paid) pamoja na ufuatiliaji wa ukomo.',
                badgeId: null
            },
            {
                id: 'tabAll',
                eyebrow: '📁 05 · Master Legal Archive',
                title: 'All Contracts Repository',
                desc: 'Kumbukumbu kuu ya mikataba yote iliyowahi kuandaliwa tangu kuanzishwa kwa mfumo — tafuta na ukague historia kamili.',
                badgeId: 'contractListBadge'
            }
        ];

        coreTabs.forEach(cfg => {
            const tab = $(cfg.id);
            if (!tab || tab.dataset.modernized) return;

            const oldCard = tab.querySelector('.lx-card, .card') || tab.firstElementChild;
            if (!oldCard) return;

            // Ficha kichwa cha zamani cha ndani ya card ili kisijirudie
            const oldHead = oldCard.querySelector('.lx-card-head, .card-header, .lxp-top');
            if (oldHead) oldHead.style.display = 'none';

            // Tengeneza Executive Hero Header juu ya tab
            const hero = document.createElement('div');
            hero.className = 'lxm-hero';
            hero.innerHTML = `
                <div>
                    <div class="lxm-eyebrow">${cfg.eyebrow}</div>
                    <h2>${cfg.title}</h2>
                    <p>${cfg.desc}</p>
                </div>
                <div class="lxm-hero-btns">
                    <button type="button" class="lxm-hbtn" onclick="refreshAll()">🔄 Sync Contracts</button>
                </div>`;

            tab.insertBefore(hero, oldCard);

            // Boresha mwonekano wa kadi ya jedwali iliyo chini yake
            oldCard.style.borderRadius = '16px';
            oldCard.style.border = '1px solid #e2e8f0';
            oldCard.style.boxShadow = '0 4px 18px rgba(15,23,42,.04)';
            oldCard.style.padding = '20px 22px';

            tab.dataset.modernized = '1';
        });
    }

    // ================================================================
    // PARTY HISTORY BANNER & PRINT LEGAL OPINION
    // ================================================================
    window.lxCheckPartyHistory = async function (partyName, containerId) {
        const box = $(containerId);
        if (!box || !partyName) return;
        try {
            const h = await API.getPartyHistory(partyName);
            const pastContracts = (h.contracts || []).length;
            const unpaid = (h.unpaidPostpaidOrders || []).length;
            const cases = (h.cases || []).length;
            if (!pastContracts && !unpaid && !cases) return;
            const hasWarning = unpaid > 0 || cases > 0 || (h.contracts || []).some(c => c.status === 'rejected');
            box.innerHTML = `
                <div class="lx-alert" style="margin-bottom:14px;${hasWarning
                    ? 'background:#fef2f2;border-color:#fca5a5;color:#991b1b;'
                    : 'background:#eff6ff;border-color:#93c5fd;color:#1e40af;'}">
                    <b>🔍 Party Due Diligence (${E(partyName)}):</b>
                    ${pastContracts} prior contract(s) ·
                    <b>${unpaid} unpaid post-paid order(s)</b> ·
                    <b>${cases} legal dispute(s)</b>.
                </div>`;
        } catch (_) { /* silent */ }
    };

    window.lxPrintLegalOpinion = function () {
        const c = window.CT?.current;
        if (!c) return;
        const win = window.open('', '_blank');
        if (!win) return;
        win.document.write(`
            <!DOCTYPE html><html><head><title>Legal Opinion — ${E(c.contractId)}</title>
            <style>
                body{font-family:Arial,sans-serif;max-width:760px;margin:30px auto;color:#111;line-height:1.55}
                .hdr{border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:18px;display:flex;justify-content:space-between}
                table{width:100%;border-collapse:collapse;margin:14px 0;font-size:13px}
                td,th{border:1px solid #cbd5e1;padding:8px 10px;text-align:left}
                .box{background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:6px;white-space:pre-wrap;font-size:13px}
            </style></head><body>
                <div class="hdr">
                    <div><b>MAK DC INVESTMENT COMPANY LTD</b><br>LEGAL DEPARTMENT — OFFICIAL CONTRACT VETTING OPINION</div>
                    <div style="text-align:right;">${E(c.contractId)}<br>Printed: ${dt(new Date())}</div>
                </div>
                <table>
                    <tr><th>Counterparty</th><td>${E(c.party)}</td><th>Contract Type</th><td>${E(c.type)}</td></tr>
                    <tr><th>Contract Value</th><td>${money(c.value)}</td><th>Approved Credit Limit</th><td>${money(c.creditLimit)}</td></tr>
                    <tr><th>Payment Terms</th><td>${c.paymentTermsDays ? c.paymentTermsDays + ' days' : '—'}</td><th>Validity</th><td>${dt(c.startDate)} → ${dt(c.endDate)}</td></tr>
                    <tr><th>Legal Risk Rating</th><td>${E((c.riskLevel || 'Unrated').toUpperCase())}</td><th>Recommendation</th><td>${E((c.recommendation || 'Pending').toUpperCase())}</td></tr>
                </table>
                <h4>1. Legal Analysis &amp; Risk Findings</h4>
                <div class="box">${E(c.legalAnalysis || 'No legal analysis recorded yet.')}</div>
                ${c.conditions ? `<h4>2. Conditions Precedent</h4><div class="box">${E(c.conditions)}</div>` : ''}
                ${c.reviewNotes ? `<h4>3. Executive Summary Note</h4><div class="box">${E(c.reviewNotes)}</div>` : ''}
                <br><br>
                <table style="border:none;">
                    <tr style="border:none;">
                        <td style="border:none;width:50%;">___________________________<br><b>Legal Counsel</b><br>MAK DC Investment Co. Ltd</td>
                        <td style="border:none;width:50%;">___________________________<br><b>Manager / CEO</b><br>Noted / Approved</td>
                    </tr>
                </table>
                <script>window.onload = () => window.print();</script>
            </body></html>`);
        win.document.close();
    };

    // Expose global handlers
    window.lxExtRefresh = () => lxGuard('ext-refresh', async () => {
        await loadAllExtensions();
        lxToast('Legal modules synced', 'info');
    });
    window.lxSetDebtFilter = (f) => { LX_EXT.debtFilter = f; renderDebts(); };
    window.lxRenderDebts = renderDebts;
    window.lxOpenNoticeModal = openNoticeModal;
    window.lxSwitchVaultSub = switchVaultSub;
    window.lxRenderVault = renderVault;
    window.lxOpenVaultModal = openVaultModal;
    window.lxRenewVault = (id) => {
        const item = LX_EXT.vault.find(x => x.id === id);
        if (item) openVaultModal('license', item);
    };
    window.lxPreviewVault = (id) => {
        const item = LX_EXT.vault.find(x => x.id === id);
        if (item?.fileData) window.open(blobUrl(item.fileData).url, '_blank', 'noopener');
    };
    window.lxSetCaseFilter = (f) => { LX_EXT.caseFilter = f; renderCases(); };
    window.lxRenderCases = renderCases;
    window.lxOpenCaseDetails = openCaseDetails;
    window.lxOpenCaseUpdate = openCaseUpdate;
    window.lxRenderTemplates = renderTemplates;
    window.lxPreviewTemplate = previewTemplate;
    window.lxOpenTemplateModal = openTemplateModal;
    window.lxEditTemplate = (id) => {
        const t = LX_EXT.templates.find(x => x.id === id);
        if (t) openTemplateModal(t);
    };
    window.lxDeleteTemplate = deleteTemplate;
    window.lxRenderModernOverview = renderModernOverview;
    window.lxLoadLegalExtensions = loadAllExtensions;
    window.lxPrintCase = printCaseDocument;


    function boot() {
        injectExtensions();
        loadAllExtensions();
        upgradeCoreContractTabs();
        injectGuideTrigger();
        loadAllExtensions();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();