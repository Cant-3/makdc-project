// ================================================================
// MAK DC INVESTMENT — LEGAL TEMPLATES & SYSTEM GUIDE (Finance & Sales)
// 1. Inaweka "📄 Legal Templates" iliyopangwa vyema kwenye sidebar
// 2. Inaweka "📖 Mwongozo wa Mfumo" (Interactive Guide & Live Tour)
// ================================================================
(function () {
    'use strict';

        const IS_SALES = /sales/i.test(location.pathname);
    const THEME = {
        pri: '#0288D1',
        dark: '#01579B',
        accent: '#d4af37',
        tint: '#f0f9ff'
    };

    const TAB_ID = 'tab-legal-templates';
    const CAT_LABELS = {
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
    const dt = (d) => d
        ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : '—';

    function dataUrlToBlob(dataUrl) {
        try {
            const [head, b64] = dataUrl.split(',');
            const mime = (head.match(/:(.*?);/) || [])[1] || 'application/octet-stream';
            const bin = atob(b64), arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            return URL.createObjectURL(new Blob([arr], { type: mime }));
        } catch (_) {
            return dataUrl;
        }
    }

    // ================================================================
    // 1. CSS YA KUPANGA SIDEBAR & MODAL YA MWONGOZO
    // ================================================================
    const CSS = `
    .ltw-nav-link{
        display:flex !important;
        align-items:center !important;
        gap:12px !important;
        padding:11px 16px !important;
        color:rgba(255,255,255,0.88) !important;
        text-decoration:none !important;
        font-size:13.5px !important;
        font-weight:600 !important;
        border-radius:10px !important;
        margin:4px 8px !important;
        transition:all .2s ease !important;
        border-left:3px solid transparent !important;
    }
    .ltw-nav-link:hover{
        background:rgba(255,255,255,0.12) !important;
        color:#fff !important;
        border-left-color:${THEME.accent} !important;
        transform:translateX(2px);
    }
    .ltw-nav-link.active{
        background:rgba(255,255,255,0.16) !important;
        color:#fff !important;
        font-weight:800 !important;
        border-left-color:${THEME.accent} !important;
    }
    .ltw-nav-link .ltw-ico{font-size:17px;width:22px;text-align:center;flex-shrink:0}
    .ltw-nav-link .nav-text{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sidebar.collapsed .ltw-nav-link{justify-content:center !important;padding:12px 0 !important;margin:4px auto !important;width:48px !important}
    .sidebar.collapsed .ltw-nav-link .nav-text{display:none !important}

    .ltw-hero{background:linear-gradient(135deg,${THEME.dark} 0%,${THEME.pri} 100%);border-radius:18px;padding:24px 28px;color:#fff;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:20px;border-bottom:3px solid ${THEME.accent};box-shadow:0 10px 26px rgba(15,23,42,.14)}
    .ltw-hero h2{margin:4px 0;font-size:21px;font-weight:900;color:#fff}
    .ltw-hero p{margin:0;font-size:13px;color:rgba(255,255,255,.85);max-width:600px}
    .ltw-eyebrow{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1.2px;color:#fde68a}
    .ltw-hbtn{border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.15);color:#fff;border-radius:10px;padding:9px 16px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit;transition:all .15s}
    .ltw-hbtn:hover{background:rgba(255,255,255,.25);transform:translateY(-1px)}

    .ltw-ov{position:fixed;inset:0;background:rgba(15,23,42,.62);backdrop-filter:blur(5px);z-index:100000;display:flex;align-items:center;justify-content:center;padding:18px}
    .ltw-box{background:#fff;border-radius:20px;max-width:820px;width:100%;max-height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 30px 70px rgba(0,0,0,.38)}
    .ltw-tab-btn{border:none;background:none;padding:11px 16px;font-size:13px;font-weight:800;color:#64748b;cursor:pointer;border-bottom:3px solid transparent;font-family:inherit}
    .ltw-tab-btn.active{color:${THEME.pri};border-bottom-color:${THEME.pri}}
    `;

    // ================================================================
    // 2. INJECT SIDEBAR ITEMS + TAB SECTION
    // ================================================================
    function inject() {
        if ($(TAB_ID)) return;

        const st = document.createElement('style');
        st.textContent = CSS;
        document.head.appendChild(st);

        const nav = document.querySelector('.sidebar-nav');
        if (nav) {
            // Weka divider ndogo safi kabla ya Legal & Help
            const divider = document.createElement('div');
            divider.style.cssText = 'height:1px;background:rgba(255,255,255,0.12);margin:10px 14px;';
            nav.appendChild(divider);

            // Item 1: 📄 Legal Templates
            const aTpl = document.createElement('a');
            aTpl.href = '#';
            aTpl.id = 'navLegalTemplatesLink';
            aTpl.className = 'sidebar-nav-item ltw-nav-link';
            aTpl.setAttribute('data-tooltip', 'Legal Templates');
            aTpl.onclick = function (e) {
                e.preventDefault();
                if (typeof switchSidebarTab === 'function') switchSidebarTab(TAB_ID, e);
                else if (typeof switchTab === 'function') switchTab(TAB_ID, e);
                document.querySelectorAll('.sidebar-nav a').forEach(el => el.classList.remove('active'));
                aTpl.classList.add('active');
                loadTemplates(false);
            };
            aTpl.innerHTML = `<span class="ltw-ico">📄</span><span class="nav-text">Legal Templates</span>`;
            nav.appendChild(aTpl);

            // Item 2: 📖 Mwongozo wa Mfumo (System Guide)
            const aGuide = document.createElement('a');
            aGuide.href = '#';
            aGuide.id = 'navSystemGuideLink';
            aGuide.className = 'sidebar-nav-item ltw-nav-link';
            aGuide.setAttribute('data-tooltip', 'Mwongozo wa Mfumo');
            aGuide.onclick = function (e) {
                e.preventDefault();
                openDepartmentGuide();
            };
            aGuide.innerHTML = `<span class="ltw-ico">📖</span><span class="nav-text">Mwongozo wa Mfumo</span>`;
            nav.appendChild(aGuide);
        }

        // Weka tab section ndani ya main content
        const host = $('tab-dashboard')?.parentElement
            || document.querySelector('.tab-content')?.parentElement
            || document.body;
        const sec = document.createElement('div');
        sec.id = TAB_ID;
        sec.className = 'tab-content';
        sec.innerHTML = `
            <div class="ltw-hero">
                <div>
                    <div class="ltw-eyebrow">⚖️ Approved Legal Instruments</div>
                    <h2>📄 Standard Legal Templates</h2>
                    <p>Sampuli rasmi za mikataba zilizoidhinishwa na Mwanasheria wa kampuni — pakua na utumie kabla ya kuwasilisha mkataba wa mkopo au mauzo.</p>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="ltw-hbtn" onclick="openDepartmentGuide()">📖 Mwongozo</button>
                    <button type="button" class="ltw-hbtn" onclick="loadSharedLegalTemplates(true)">🔄 Refresh</button>
                </div>
            </div>
            <div style="background:#fff;border-radius:16px;padding:22px;box-shadow:0 4px 18px rgba(0,0,0,.05);border:1px solid #e2e8f0;">
                <div id="sharedLegalTplContainer"><div style="text-align:center;padding:40px;color:#94a3b8;">⏳ Loading templates…</div></div>
            </div>`;
        host.appendChild(sec);
    }

    // ================================================================
    // 3. LOAD & RENDER LEGAL TEMPLATES
    // ================================================================
    async function loadTemplates(notify) {
        const box = $('sharedLegalTplContainer');
        if (!box) return;
        try {
            const list = await API.getLegalTemplates() || [];
            if (!list.length) {
                box.innerHTML = `
                    <div style="text-align:center;padding:50px 20px;color:#94a3b8;">
                        <div style="font-size:44px;margin-bottom:10px;">📭</div>
                        <div style="font-weight:700;color:#475569;">Hakuna sampuli (Templates) zilizopakiwa bado</div>
                        <div style="font-size:12.5px;margin-top:4px;">Mwanasheria akipakia sampuli rasmi zitaonekana hapa.</div>
                    </div>`;
                return;
            }

            box.innerHTML = `
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;">
                    ${list.map(t => {
                        const url = dataUrlToBlob(t.fileData);
                        return `
                            <div style="border:1.5px solid #e2e8f0;border-top:4px solid ${THEME.pri};border-radius:14px;padding:18px 20px;background:#fff;display:flex;flex-direction:column;justify-content:space-between;gap:12px;box-shadow:0 4px 12px rgba(0,0,0,.03);">
                                <div>
                                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                                        <span style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;padding:3px 9px;border-radius:99px;background:${THEME.tint};color:${THEME.pri};">
                                            ${E(CAT_LABELS[t.category] || t.category)}
                                        </span>
                                        <span style="font-family:monospace;font-size:11px;font-weight:800;padding:3px 9px;border-radius:6px;background:#f1f5f9;color:#334155;">
                                            ${E(t.version || 'v1.0')}
                                        </span>
                                    </div>
                                    <div style="font-size:15px;font-weight:800;color:#0f172a;line-height:1.35;margin:4px 0;">
                                        ${E(t.title)}
                                    </div>
                                    ${t.description ? `<div style="font-size:12.5px;color:#475569;line-height:1.5;">${E(t.description)}</div>` : ''}
                                </div>
                                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding-top:12px;border-top:1px solid #f1f5f9;">
                                    <small style="font-size:11px;color:#94a3b8;">Updated ${dt(t.updatedAt)}</small>
                                    <a href="${E(url)}" download="${E(t.fileName || 'template')}" style="display:inline-flex;align-items:center;gap:4px;padding:8px 14px;border-radius:8px;background:${THEME.dark};color:#fff;text-decoration:none;font-size:12px;font-weight:700;">
                                        ⬇ Download
                                    </a>
                                </div>
                            </div>`;
                    }).join('')}
                </div>`;
            if (notify && typeof window.showToast === 'function') {
                window.showToast('Templates refreshed', 'info');
            }
        } catch (err) {
            box.innerHTML = `<div style="text-align:center;padding:40px;color:#dc2626;">⚠ ${E(err.message)}</div>`;
        }
    }

    // ================================================================
    // 4. INTERACTIVE SYSTEM GUIDE MODAL (FINANCE & SALES)
    // ================================================================
    function openDepartmentGuide() {
        $('ltwGuideModal')?.remove();
        const ov = document.createElement('div');
        ov.id = 'ltwGuideModal';
        ov.className = 'ltw-ov';

        const steps = IS_SALES ? [
            ['1️⃣ Kupokea / Kuunda Oda', 'Oda za wateja kutoka website au za simu zinaingia kwenye Orders. Hakikisha mteja na gharama ya usafiri vimekubaliwa.'],
            ['2️⃣ Kutuma Finance', 'Bonyeza "Send to Finance" ili Finance iandae malipo (Prepaid) au mkataba wa mkopo (Post-paid).'],
            ['3️⃣ Utoaji wa Mzigo (Delivery)', 'Finance ikithibitisha malipo au CEO akipitisha mkataba wa mkopo, oda inaonekana "Ready for Delivery" ili ukabidhi mzigo.'],
            ['4️⃣ Sampuli za Mikataba', 'Tumia menyu ya "📄 Legal Templates" kupakua mikataba rasmi iliyoidhinishwa na Mwanasheria.']
        ] : [
            ['1️⃣ Cash Inflow & Orders', 'Oda zinazotumwa na Sales huonekana kwenye "Pending Payment". Chagua Prepaid (malipo kabla) au Post-paid (mkopo).'],
            ['2️⃣ Post-paid Contracts Workflow', 'Kwa oda za mkopo, andaa mkataba kwenye "Post-paid Contracts" → unaenda kwa Lawyer → Manager → CEO → unarudi kwako kuachilia oda.'],
            ['3️⃣ Outflow, Payroll & Transfers', 'Tumia "Finance" kwa malipo ya kampuni, "Fund Transfer" kuhamisha makusanyo kwenda Operations, na "Staff Payments" kwa mishahara.'],
            ['4️⃣ Sampuli za Mikataba', 'Pakua sampuli rasmi kwenye "📄 Legal Templates" kabla ya kupakia mkataba mpya wa mteja.']
        ];

        const tourItems = IS_SALES ? [
            { tab: 'tab-dashboard',         title: '🏠 Dashboard Overview',  desc: 'Muhtasari wa mauzo, oda zinazosubiri, na utendaji wa idara.' },
            { tab: 'sub-all-orders',        title: '📦 Orders Management',   desc: 'Simamia oda zote, jadiliana bei ya usafiri na mteja, na tuma oda Finance.' },
            { tab: 'sub-pending-delivery',  title: '🚚 Delivery Tracking',   desc: 'Fuatilia mizigo iliyolipiwa na thibitisha ikishafika kwa mteja.' },
            { tab: TAB_ID,                  title: '📄 Legal Templates',     desc: 'Pakua mikataba rasmi ya mauzo na usambazaji iliyoidhinishwa na Mwanasheria.' }
        ] : [
            { tab: 'tab-dashboard',           title: '🏠 Finance Overview',   desc: 'Muhtasari wa Net Worth, Cash Inflow vs Outflow, na rasilimali za kampuni.' },
            { tab: 'tab-postpaid-contracts',  title: '📑 Post-paid Contracts', desc: 'Andaa mikataba ya mikopo, fuatilia hatua ya Lawyer/Manager/CEO, na uachilie oda zilizopitishwa.' },
            { tab: 'tab-all-orders',          title: '💰 Cash Inflow & Receipts', desc: 'Weka maelekezo ya malipo, thibitisha miamala, na toa risiti rasmi.' },
            { tab: 'tab-company-payments',    title: '📋 Finance & Accounts', desc: 'Simamia akaunti za kampuni, malipo ya wazabuni, na uhamisho wa fedha.' },
            { tab: TAB_ID,                    title: '📄 Legal Templates',    desc: 'Pakua sampuli za mikataba zilizoidhinishwa na Mwanasheria.' }
        ];

        ov.innerHTML = `
            <div class="ltw-box">
                <div style="background:linear-gradient(135deg,${THEME.dark} 0%,${THEME.pri} 100%);color:#fff;padding:22px 26px;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;">
                    <div>
                        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1.2px;color:#fde68a;">📖 Interactive System Guide</div>
                        <h3 style="margin:4px 0 4px;font-size:20px;color:#fff;">Jinsi ${IS_SALES ? 'Sales & Marketing' : 'Finance'} Dashboard Inavyofanya Kazi</h3>
                        <p style="margin:0;font-size:12.5px;color:rgba(255,255,255,.82);">Mwongozo wa hatua kwa hatua wa utendaji kazi na muunganiko na idara nyingine</p>
                    </div>
                    <button type="button" id="ltwCloseTop" style="background:rgba(255,255,255,.16);border:none;color:#fff;width:34px;height:34px;border-radius:50%;font-size:16px;cursor:pointer;">✕</button>
                </div>

                <div style="display:flex;gap:6px;padding:12px 24px 0;background:#f8fafc;border-bottom:1px solid #e2e8f0;flex-wrap:wrap;">
                    <button type="button" class="ltw-tab-btn active" data-gt="workflow">🔄 Mtiririko wa Kazi</button>
                    <button type="button" class="ltw-tab-btn" data-gt="tour">🧭 Sehemu Muhimu (Quick Jump)</button>
                </div>

                <div style="padding:22px 26px;max-height:66vh;overflow-y:auto;background:#fff;">
                    <div data-gp="workflow">
                        <div style="display:grid;gap:10px;">
                            ${steps.map(s => `
                                <div style="border:1.5px solid #e2e8f0;border-left:4px solid ${THEME.pri};border-radius:12px;padding:14px 18px;background:#fff;">
                                    <div style="font-weight:800;font-size:14px;color:#0f172a;margin-bottom:4px;">${s[0]}</div>
                                    <div style="font-size:13px;color:#475569;line-height:1.55;">${s[1]}</div>
                                </div>`).join('')}
                        </div>
                    </div>

                    <div data-gp="tour" style="display:none;">
                        <div style="display:grid;gap:10px;">
                            ${tourItems.map(item => `
                                <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 16px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;">
                                    <div>
                                        <div style="font-weight:800;font-size:13.5px;color:#0f172a;">${item.title}</div>
                                        <div style="font-size:12px;color:#64748b;margin-top:2px;">${item.desc}</div>
                                    </div>
                                    <button type="button" class="ltw-jump-btn" data-jump-tab="${item.tab}" style="padding:7px 14px;border-radius:8px;border:none;background:${THEME.pri};color:#fff;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;font-family:inherit;">Fungua →</button>
                                </div>`).join('')}
                        </div>
                    </div>
                </div>

                <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                    <div style="font-size:12px;color:#64748b;">MAK DC Investment Company LTD</div>
                    <button type="button" id="ltwCloseBtn" style="padding:9px 18px;border-radius:10px;border:none;background:${THEME.dark};color:#fff;font-weight:800;font-size:12.5px;cursor:pointer;font-family:inherit;">Funga</button>
                </div>
            </div>`;
        document.body.appendChild(ov);

        // Tab switching
        ov.querySelectorAll('[data-gt]').forEach(btn => {
            btn.onclick = () => {
                ov.querySelectorAll('[data-gt]').forEach(b => b.classList.toggle('active', b === btn));
                ov.querySelectorAll('[data-gp]').forEach(p => {
                    p.style.display = p.dataset.gp === btn.dataset.gt ? 'block' : 'none';
                });
            };
        });

        // Quick jump buttons
        ov.querySelectorAll('[data-jump-tab]').forEach(btn => {
            btn.onclick = () => {
                const tab = btn.dataset.jumpTab;
                ov.remove();
                if (typeof switchSidebarTab === 'function') switchSidebarTab(tab);
                else if (typeof switchTab === 'function') switchTab(tab);
            };
        });

        $('ltwCloseTop').onclick = () => ov.remove();
        $('ltwCloseBtn').onclick = () => ov.remove();
    }

    function hookTabSwitches() {
        ['switchTab', 'switchSidebarTab'].forEach(fnName => {
            const orig = window[fnName];
            if (typeof orig === 'function' && !orig.__tplHooked) {
                const wrapped = function (tabId) {
                    const res = orig.apply(this, arguments);
                    if (tabId === TAB_ID) loadTemplates(false);
                    else $('navLegalTemplatesLink')?.classList.remove('active');
                    return res;
                };
                wrapped.__tplHooked = true;
                window[fnName] = wrapped;
            }
        });
    }

    window.loadSharedLegalTemplates = loadTemplates;
    window.openDepartmentGuide = openDepartmentGuide;

    function boot() {
        inject();
        hookTabSwitches();
        loadTemplates(false);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();