// ================================================================
// MAK DC INVESTMENT — LAWYER DASHBOARD EXTENSIONS (V2.0)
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
    const E = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const money = (v) => (v === null || v === undefined || v === '') ? '—' : 'TSh ' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
    const dt = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const daysDiff = (d) => d ? Math.ceil((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000) : null;

    function blobUrl(dataUrl) {
        try {
            const [head, b64] = dataUrl.split(',');
            const mime = (head.match(/:(.*?);/) || [])[1] || 'application/octet-stream';
            const bin = atob(b64), arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            const url = URL.createObjectURL(new Blob([arr], { type: mime }));
            LX_EXT.blobs.push(url);
            return url;
        } catch (_) { return dataUrl; }
    }

    // ================================================================
    // INJECT SIDEBAR LINKS & TAB SECTIONS
    // ================================================================
    function injectExtensions() {
        if ($('tabDebts')) return;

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
            <div class="lx-card" style="background:#fff;border-radius:16px;padding:22px;box-shadow:0 4px 18px rgba(0,0,0,.06);">
                <div class="lxp-top" style="justify-content:space-between;align-items:center;margin-bottom:14px;">
                    <div>
                        <h2 style="margin:0 0 4px;">⚠️ Debt Recovery &amp; Default Notices</h2>
                        <p class="lx-muted" style="margin:0;">Monitor post-paid credit orders, issue statutory Demand Notices, and suspend defaulting contracts</p>
                    </div>
                    <button type="button" class="lx-btn ghost-dark" onclick="lxExtRefresh()">🔄 Sync Debts</button>
                </div>
                <div class="lx-kpis" id="debtKpis" style="margin-bottom:16px;"></div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;margin-bottom:14px;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;" id="debtChips"></div>
                    <input type="text" id="searchDebts" placeholder="Search customer, order ID, contract..." oninput="lxRenderDebts()" style="padding:8px 12px;border-radius:10px;border:1px solid #cbd5e1;min-width:230px;">
                </div>
                <div id="debtsContainer"><div class="lx-empty">⏳ Loading post-paid receivables…</div></div>
            </div>`;
        host.appendChild(secDebts);

        // 07: REGULATORY & SPV VAULT
        const secVault = document.createElement('div');
        secVault.id = 'tabVault';
        secVault.className = 'tab-content';
        secVault.innerHTML = `
            <div class="lx-card" style="background:#fff;border-radius:16px;padding:22px;box-shadow:0 4px 18px rgba(0,0,0,.06);">
                <div class="lxp-top" style="justify-content:space-between;align-items:center;margin-bottom:14px;">
                    <div>
                        <h2 style="margin:0 0 4px;">🏛️ Regulatory &amp; SPV Vault</h2>
                        <p class="lx-muted" style="margin:0;">Statutory licenses (BRELA, TBS, NEMC, OSHA, TRA) &amp; Makete DC SPV governance records</p>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" class="lx-btn ghost-dark" onclick="lxOpenVaultModal('resolution')">+ Add Resolution / Deed</button>
                        <button type="button" class="lx-btn green" onclick="lxOpenVaultModal('license')">+ Add License / Permit</button>
                    </div>
                </div>
                <div class="lx-kpis" id="vaultKpis" style="margin-bottom:16px;"></div>
                <div class="lxp-tabs" style="margin-bottom:14px;">
                    <button type="button" class="lxp-tab active" data-vtab="licenses" onclick="lxSwitchVaultSub('licenses')">📜 Licenses &amp; Filings</button>
                    <button type="button" class="lxp-tab" data-vtab="governance" onclick="lxSwitchVaultSub('governance')">🏛️ Board &amp; SPV Governance</button>
                </div>
                <div id="vaultLicPane">
                    <div style="display:flex;gap:10px;margin-bottom:12px;flex-wrap:wrap;">
                        <input type="text" id="searchVaultLic" placeholder="Search authority, license no, title..." oninput="lxRenderVault()" style="flex:1;min-width:220px;padding:8px 12px;border-radius:10px;border:1px solid #cbd5e1;">
                        <select id="filterVaultSt" onchange="lxRenderVault()" style="padding:8px 12px;border-radius:10px;border:1px solid #cbd5e1;">
                            <option value="">All statuses</option>
                            <option value="active">Active</option>
                            <option value="expiring">Expiring ≤ 30d</option>
                            <option value="expired">Expired</option>
                        </select>
                    </div>
                    <div id="vaultLicContainer"></div>
                </div>
                <div id="vaultGovPane" style="display:none;">
                    <div style="display:flex;gap:10px;margin-bottom:12px;flex-wrap:wrap;">
                        <input type="text" id="searchVaultGov" placeholder="Search resolution number, subject..." oninput="lxRenderVault()" style="flex:1;min-width:220px;padding:8px 12px;border-radius:10px;border:1px solid #cbd5e1;">
                        <select id="filterVaultCat" onchange="lxRenderVault()" style="padding:8px 12px;border-radius:10px;border:1px solid #cbd5e1;">
                            <option value="">All categories</option>
                            ${Object.entries(GOV_CAT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                        </select>
                    </div>
                    <div id="vaultGovContainer"></div>
                </div>
            </div>`;
        host.appendChild(secVault);

        // 08: CASES & CLAIMS
        const secCases = document.createElement('div');
        secCases.id = 'tabCases';
        secCases.className = 'tab-content';
        secCases.innerHTML = `
            <div class="lx-card" style="background:#fff;border-radius:16px;padding:22px;box-shadow:0 4px 18px rgba(0,0,0,.06);">
                <div class="lxp-top" style="justify-content:space-between;align-items:center;margin-bottom:14px;">
                    <div>
                        <h2 style="margin:0 0 4px;">⚖️ Cases, Claims &amp; Litigation</h2>
                        <p class="lx-muted" style="margin:0;">Track commercial suits, CMA labor disputes, land/quarry matters, and customer defect claims</p>
                    </div>
                    <button type="button" class="lx-btn green" onclick="lxOpenCaseModal()">+ Register New Case / Claim</button>
                </div>
                <div class="lx-kpis" id="caseKpis" style="margin-bottom:16px;"></div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;margin-bottom:14px;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;" id="caseChips"></div>
                    <input type="text" id="searchCases" placeholder="Search case no, title, party..." oninput="lxRenderCases()" style="padding:8px 12px;border-radius:10px;border:1px solid #cbd5e1;min-width:230px;">
                </div>
                <div id="casesContainer"><div class="lx-empty">⏳ Loading cases…</div></div>
            </div>`;
        host.appendChild(secCases);

        // 09: LEGAL TEMPLATES
        const secTpl = document.createElement('div');
        secTpl.id = 'tabTemplates';
        secTpl.className = 'tab-content';
        secTpl.innerHTML = `
            <div class="lx-card" style="background:#fff;border-radius:16px;padding:22px;box-shadow:0 4px 18px rgba(0,0,0,.06);">
                <div class="lxp-top" style="justify-content:space-between;align-items:center;margin-bottom:14px;">
                    <div>
                        <h2 style="margin:0 0 4px;">📄 Standard Legal Templates</h2>
                        <p class="lx-muted" style="margin:0;">Approved contract templates &amp; legal forms accessible by Finance and Sales</p>
                    </div>
                    <button type="button" class="lx-btn green" onclick="lxOpenTemplateModal()">+ Upload Template</button>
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
            ].map(k => `<div class="lx-kpi ${k[4]}"><div class="lx-kpi-top"><span class="lx-kpi-ico">${k[0]}</span><span class="lx-kpi-label">${k[1]}</span></div><div class="lx-kpi-num">${k[2]}</div><div class="lx-kpi-sub">${E(k[3])}</div></div>`).join('');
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
        let rows = LX_EXT.debts.filter(d => !q || (d.customerName + ' ' + d.orderId + ' ' + (d.contract?.contractId || '')).toLowerCase().includes(q));
        if (LX_EXT.debtFilter !== 'all') rows = rows.filter(d => d.debtStatus === LX_EXT.debtFilter);
        rows.sort((a, b) => b.daysOverdue - a.daysOverdue);

        $('debtsContainer').innerHTML = rows.length ? `
            <div class="lx-table-wrap">
                <table class="lx-table">
                    <thead>
                        <tr>
                            <th>Order / Contract</th>
                            <th>Customer</th>
                            <th>Balance Owed</th>
                            <th>Due Date</th>
                            <th>Status</th>
                            <th>Notices Issued</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map(d => {
                            const stPill = d.debtStatus === 'overdue' ? `<span class="lx-pill red">${d.daysOverdue}d Overdue</span>`
                                : d.debtStatus === 'within-terms' ? `<span class="lx-pill blue">${Math.abs(d.daysOverdue)}d left</span>`
                                : d.debtStatus === 'awaiting-delivery' ? `<span class="lx-pill gray">Awaiting delivery</span>`
                                : `<span class="lx-pill green">Settled</span>`;
                            const lastNotice = d.notices[0];
                            return `
                                <tr>
                                    <td><b>${E(d.orderId)}</b><br><small class="lx-muted">${d.contract ? E(d.contract.contractId) : 'No contract'}</small></td>
                                    <td><b>${E(d.customerName)}</b><br><small class="lx-muted">${E(d.phone)}</small></td>
                                    <td><b>${money(d.balance)}</b><br><small class="lx-muted">of ${money(d.totalAmount)}</small></td>
                                    <td>${dt(d.dueDate)}<br><small class="lx-muted">${d.termsDays}d terms</small></td>
                                    <td>${stPill}</td>
                                    <td>${lastNotice ? `<span class="lx-pill orange">${E(lastNotice.noticeNumber)}</span><br><small class="lx-muted">${E(lastNotice.noticeType)} · ${dt(lastNotice.issuedAt)}</small>` : '<span class="lx-muted">None</span>'}</td>
                                    <td>
                                        ${d.debtStatus !== 'settled' ? `<button class="action-btn primary" style="padding:6px 12px;border-radius:8px;border:none;cursor:pointer;font-size:12px;font-weight:600;" onclick="lxOpenNoticeModal('${E(d.orderId)}')">📨 Issue Notice</button>` : ''}
                                    </td>
                                </tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        ` : '<div class="lx-empty">🎉 No accounts match this filter.</div>';
    }

    function openNoticeModal(orderId) {
        const d = LX_EXT.debts.find(x => x.orderId === orderId);
        if (!d) return;

        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
            <div class="lxd-box question" style="max-width:520px;text-align:left;">
                <h3>📨 Issue Legal Debt Notice</h3>
                <p class="lx-muted" style="margin:0 0 12px;">Order <b>${E(d.orderId)}</b> — <b>${E(d.customerName)}</b> (Balance: ${money(d.balance)})</p>
                <div style="display:grid;gap:10px;">
                    <div>
                        <label class="lx-lbl">Action / Notice Type *</label>
                        <select id="dnType" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                            <option value="demand-notice">1st Formal Demand Notice (7-14 Days)</option>
                            <option value="final-warning">Final Statutory Warning Before Litigation</option>
                            <option value="payment-plan">Deed of Settlement / Installment Plan</option>
                            <option value="contract-suspended">Suspend Credit Facility (Default)</option>
                        </select>
                    </div>
                    <div>
                        <label class="lx-lbl">Grace Period (Days to Pay)</label>
                        <input type="number" id="dnGrace" value="7" min="1" max="90" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                    </div>
                    <div>
                        <label class="lx-lbl">Legal Terms / Summary Notes *</label>
                        <textarea id="dnNotes" rows="3" placeholder="State the legal basis, demand terms, and any conditional agreements..." style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;"></textarea>
                    </div>
                    <label style="display:flex;align-items:center;gap:8px;font-size:13px;">
                        <input type="checkbox" id="dnSuspend"> Also suspend underlying credit contract
                    </label>
                </div>
                <div class="lxd-err" id="dnErr"></div>
                <div class="lxd-actions" style="margin-top:16px;">
                    <button type="button" class="lxd-btn ghost" id="dnCancel">Cancel</button>
                    <button type="button" class="lxd-btn success" id="dnSend">📨 Record &amp; Print Notice</button>
                </div>
            </div>`;
        document.body.appendChild(ov);

        $('dnCancel').onclick = () => ov.remove();
        $('dnSend').onclick = async () => {
            const notes = $('dnNotes').value.trim();
            if (notes.length < 5) { $('dnErr').textContent = '⚠ Please enter legal notes or demand terms.'; return; }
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
            <html><head><title>Demand Notice ${E(notice.noticeNumber)}</title>
            <style>
                body{font-family:Georgia,serif;max-width:740px;margin:40px auto;line-height:1.6;color:#111}
                .hdr{text-align:center;border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:24px}
                .meta{display:flex;justify-content:space-between;margin-bottom:20px;font-size:14px}
                .box{background:#f8fafc;border:1px solid #cbd5e1;padding:14px;margin:18px 0}
            </style></head><body>
                <div class="hdr">
                    <h2 style="margin:0;">MAK DC INVESTMENT COMPANY LIMITED</h2>
                    <p style="margin:4px 0 0;font-size:13px;">Makete District Council SPV · P.O. Box Makete, Njombe, Tanzania</p>
                </div>
                <div class="meta">
                    <div><b>REF:</b> ${E(notice.noticeNumber)}<br><b>ORDER:</b> ${E(debt.orderId)}</div>
                    <div><b>DATE:</b> ${dt(notice.issuedAt)}<br><b>CONTRACT:</b> ${E(debt.contract?.contractId || 'N/A')}</div>
                </div>
                <p><b>TO:</b><br>${E(debt.customerName)}<br>Tel: ${E(debt.phone)}<br>Email: ${E(debt.email)}</p>
                <h3>RE: STATUTORY DEMAND NOTICE FOR OUTSTANDING BALANCE OF ${money(notice.amountOwed)}</h3>
                <p>Take notice that pursuant to the supply agreement entered between yourself and MAK DC Investment Company Limited, you took delivery of construction materials under <b>Order ${E(debt.orderId)}</b> whose payment fell due on <b>${dt(debt.dueDate)}</b>.</p>
                <div class="box">
                    <p><b>Total Order Value:</b> ${money(debt.totalAmount)}</p>
                    <p><b>Amount Paid:</b> ${money(debt.paidAmount)}</p>
                    <p><b>Outstanding Balance Due:</b> ${money(notice.amountOwed)}</p>
                    <p><b>Notice Type:</b> ${E(notice.noticeType.toUpperCase())}</p>
                    <p><b>Legal Particulars:</b> ${E(notice.notes || '')}</p>
                </div>
                <p>You are hereby required to settle the full outstanding balance of <b>${money(notice.amountOwed)}</b> within <b>${notice.graceDays} days</b> from the date of this notice, failing which legal proceedings shall be instituted against you without further notice at your sole risk as to costs and interest.</p>
                <p>Yours faithfully,</p>
                <br><br>
                <p>___________________________<br>${E(notice.issuedByName || 'Legal Counsel')}<br>For: MAK DC Investment Company Limited</p>
            </body></html>
        `);
        win.document.close();
        win.onload = () => win.print();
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
            ].map(k => `<div class="lx-kpi ${k[4]}"><div class="lx-kpi-top"><span class="lx-kpi-ico">${k[0]}</span><span class="lx-kpi-label">${k[1]}</span></div><div class="lx-kpi-num">${k[2]}</div><div class="lx-kpi-sub">${E(k[3])}</div></div>`).join('');
        }

        // LICENSES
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

        if ($('vaultLicContainer')) {
            $('vaultLicContainer').innerHTML = licRows.length ? `
                <div class="lx-table-wrap">
                    <table class="lx-table">
                        <thead><tr><th>Authority</th><th>License / Statutory Filing</th><th>Ref No.</th><th>Issued</th><th>Expiry</th><th>Status</th><th>Doc</th></tr></thead>
                        <tbody>
                            ${licRows.map(l => {
                                const d = daysDiff(l.expiryDate);
                                const stPill = d === null ? '<span class="lx-pill gray">Perpetual</span>'
                                    : d < 0 ? `<span class="lx-pill red">Expired (${Math.abs(d)}d ago)</span>`
                                    : d <= 30 ? `<span class="lx-pill orange">Expiring in ${d}d</span>`
                                    : `<span class="lx-pill green">Active (${d}d left)</span>`;
                                return `
                                    <tr>
                                        <td>${E(l.authority)}</td>
                                        <td><b>${E(l.title)}</b>${l.notes ? `<br><small class="lx-muted">${E(l.notes)}</small>` : ''}</td>
                                        <td>${E(l.referenceNo || '—')}</td>
                                        <td>${dt(l.issueDate)}</td>
                                        <td>${dt(l.expiryDate)}</td>
                                        <td>${stPill}</td>
                                        <td>${l.fileData ? `<button class="action-btn blue" style="padding:5px 10px;border-radius:6px;border:none;cursor:pointer;font-size:12px;" onclick="lxPreviewVault(${l.id})">📄 Doc</button>` : '—'}</td>
                                    </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<div class="lx-empty">No regulatory licenses or filings found.</div>';
        }

        // GOVERNANCE
        const qGov = ($('searchVaultGov')?.value || '').trim().toLowerCase();
        const fCat = $('filterVaultCat')?.value || '';
        const govRows = governance.filter(g => {
            if (qGov && !(g.title + ' ' + (g.referenceNo || '') + ' ' + (g.notes || '')).toLowerCase().includes(qGov)) return false;
            if (fCat && g.category !== fCat) return false;
            return true;
        });

        if ($('vaultGovContainer')) {
            $('vaultGovContainer').innerHTML = govRows.length ? `
                <div class="lx-table-wrap">
                    <table class="lx-table">
                        <thead><tr><th>Category</th><th>Subject / Resolution</th><th>Minute / Ref No.</th><th>Date Passed</th><th>Doc</th></tr></thead>
                        <tbody>
                            ${govRows.map(g => `
                                <tr>
                                    <td>${E(GOV_CAT[g.category] || g.category)}</td>
                                    <td><b>${E(g.title)}</b>${g.notes ? `<br><small class="lx-muted">${E(g.notes)}</small>` : ''}</td>
                                    <td>${E(g.referenceNo || '—')}</td>
                                    <td>${dt(g.issueDate)}</td>
                                    <td>${g.fileData ? `<button class="action-btn blue" style="padding:5px 12px;border-radius:6px;border:none;cursor:pointer;font-size:12px;" onclick="lxPreviewVault(${g.id})">📄 View PDF</button>` : 'No file'}</td>
                                </tr>`).join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<div class="lx-empty">No Board Resolutions or SPV governance records found.</div>';
        }
    }

    function openVaultModal(kind, existing = null) {
        const isLic = kind === 'license';
        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
            <div class="lxd-box question" style="max-width:520px;text-align:left;">
                <h3>${existing ? '🔄 Renew License' : isLic ? '📜 Add Regulatory License / Filing' : '🏛️ Add Board / SPV Record'}</h3>
                <div style="display:grid;gap:10px;margin-top:12px;">
                    ${isLic ? `
                        <div>
                            <label class="lx-lbl">Authority *</label>
                            <select id="vmAuth" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                                ${Object.entries(AUTH_META).map(([k, v]) => `<option value="${k}" ${existing?.authority === k ? 'selected' : ''}>${v[0]}</option>`).join('')}
                            </select>
                        </div>` : `
                        <div>
                            <label class="lx-lbl">Governance Category *</label>
                            <select id="vmCat" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                                ${Object.entries(GOV_CAT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                            </select>
                        </div>`}
                    <div>
                        <label class="lx-lbl">Document / License Title *</label>
                        <input type="text" id="vmTitle" value="${E(existing?.title || '')}" placeholder="${isLic ? 'e.g. TBS Mark of Quality — Concrete Blocks' : 'e.g. Board Resolution Approving Q3 Credit Policy'}" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                    </div>
                    <div class="lx-grid2">
                        <div>
                            <label class="lx-lbl">Certificate / Minute No.</label>
                            <input type="text" id="vmRef" value="${E(existing?.referenceNo || '')}" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                        </div>
                        <div>
                            <label class="lx-lbl">${isLic ? 'Issue Date *' : 'Date Passed *'}</label>
                            <input type="date" id="vmIssue" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                        </div>
                    </div>
                    ${isLic ? `
                        <div>
                            <label class="lx-lbl">Expiry Date (blank if perpetual)</label>
                            <input type="date" id="vmExpiry" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                        </div>` : ''}
                    <div>
                        <label class="lx-lbl">Attach Scan / PDF (Max 5MB)</label>
                        <input type="file" id="vmFile" accept=".pdf,image/*" style="width:100%;">
                    </div>
                    <div>
                        <label class="lx-lbl">Notes / Conditions</label>
                        <textarea id="vmNotes" rows="2" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;"></textarea>
                    </div>
                </div>
                <div class="lxd-err" id="vmErr"></div>
                <div class="lxd-actions" style="margin-top:16px;">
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
                fileData = await new Promise(r => { const fr = new FileReader(); fr.onload = e => r(e.target.result); fr.readAsDataURL(file); });
            }
            await lxGuard('save-vault', async () => {
                await API.createLegalVaultItem({
                    kind, authority: isLic ? $('vmAuth').value : null, category: !isLic ? $('vmCat').value : null,
                    title, referenceNo: $('vmRef').value.trim(), issueDate, expiryDate: isLic ? ($('vmExpiry').value || null) : null,
                    notes: $('vmNotes').value.trim(), fileName, fileData, renewedFromId: existing?.id || null
                });
                ov.remove();
                lxToast('✅ Saved to Regulatory & SPV Vault', 'success');
                await loadAllExtensions();
            }, $('vmSave'), 'Saving…');
        };
    }

    // ================================================================
    // 08: CASES, CLAIMS & LITIGATION RENDER & MODAL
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
            $('caseChips').innerHTML = [
                ['active', `Active (${active.length})`],
                ['closed', `Closed (${closed.length})`],
                ['all', 'All Matters']
            ].map(([k, l]) => `<button type="button" class="lx-chip ${LX_EXT.caseFilter === k ? 'active' : ''}" onclick="lxSetCaseFilter('${k}')">${l}</button>`).join('');
        }

        const q = ($('searchCases')?.value || '').trim().toLowerCase();
        let rows = LX_EXT.cases.filter(c => !q || (c.caseNumber + ' ' + c.title + ' ' + c.opposingParty + ' ' + (c.courtOrForum || '')).toLowerCase().includes(q));
        if (LX_EXT.caseFilter === 'active') rows = rows.filter(c => c.status !== 'closed');
        if (LX_EXT.caseFilter === 'closed') rows = rows.filter(c => c.status === 'closed');

        if ($('casesContainer')) {
            $('casesContainer').innerHTML = rows.length ? `
                <div class="lx-table-wrap">
                    <table class="lx-table">
                        <thead><tr><th>Case No.</th><th>Matter / Opposing Party</th><th>Forum / Counsel</th><th>Claim Value</th><th>Next Hearing</th><th>Status</th><th>Action</th></tr></thead>
                        <tbody>
                            ${rows.map(c => {
                                const st = CASE_STATUS[c.status] || [c.status, 'gray'];
                                const hd = daysDiff(c.nextHearingDate);
                                return `
                                    <tr>
                                        <td><b>${E(c.caseNumber)}</b><br><small class="lx-muted">${E(CASE_CAT[c.category] || c.category)}</small></td>
                                        <td><b>${E(c.title)}</b><br><small class="lx-muted">vs. ${E(c.opposingParty)}</small>${c.latestUpdate ? `<br><small style="color:#334155;"><i>Update: ${E(c.latestUpdate)}</i></small>` : ''}</td>
                                        <td>${E(c.courtOrForum || '—')}<br><small class="lx-muted">${E(c.externalCounsel || 'In-house')}</small></td>
                                        <td>${money(c.claimAmount)}</td>
                                        <td>${dt(c.nextHearingDate)}${hd !== null && hd >= 0 && hd <= 14 ? `<br><span class="lx-pill orange">In ${hd}d</span>` : ''}</td>
                                        <td><span class="lx-pill ${st[1]}">${st[0]}</span></td>
                                        <td><button class="action-btn info" style="padding:5px 10px;border-radius:6px;border:none;cursor:pointer;font-size:12px;" onclick="lxOpenCaseUpdate(${c.id})">✏️ Update</button></td>
                                    </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<div class="lx-empty">No cases or claims recorded.</div>';
        }
    }

    function openCaseModal() {
        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
            <div class="lxd-box question" style="max-width:540px;text-align:left;">
                <h3>⚖️ Register New Case / Legal Claim</h3>
                <div style="display:grid;gap:10px;margin-top:12px;">
                    <div class="lx-grid2">
                        <div>
                            <label class="lx-lbl">Category *</label>
                            <select id="cmCat" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                                ${Object.entries(CASE_CAT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                            </select>
                        </div>
                        <div>
                            <label class="lx-lbl">Claim Amount (TSh)</label>
                            <input type="number" id="cmAmt" min="0" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                        </div>
                    </div>
                    <div>
                        <label class="lx-lbl">Case / Claim Title *</label>
                        <input type="text" id="cmTitle" placeholder="e.g. Recovery of Unpaid Concrete Blocks Supply" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                    </div>
                    <div>
                        <label class="lx-lbl">Opposing Party / Claimant *</label>
                        <input type="text" id="cmParty" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                    </div>
                    <div class="lx-grid2">
                        <div>
                            <label class="lx-lbl">Court / Tribunal / Forum</label>
                            <input type="text" id="cmCourt" placeholder="e.g. Makete District Court / CMA" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                        </div>
                        <div>
                            <label class="lx-lbl">Next Hearing Date</label>
                            <input type="date" id="cmDate" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                        </div>
                    </div>
                    <div>
                        <label class="lx-lbl">Summary &amp; Legal Strategy</label>
                        <textarea id="cmSum" rows="3" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;"></textarea>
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
            const title = $('cmTitle').value.trim(), opposingParty = $('cmParty').value.trim();
            if (!title || !opposingParty) { $('cmErr').textContent = '⚠ Title and Opposing Party are required.'; return; }
            await lxGuard('save-case', async () => {
                await API.createLegalCase({
                    category: $('cmCat').value, title, opposingParty,
                    claimAmount: $('cmAmt').value || null, courtOrForum: $('cmCourt').value.trim(),
                    nextHearingDate: $('cmDate').value || null, summary: $('cmSum').value.trim()
                });
                ov.remove();
                lxToast('✅ Case registered', 'success');
                await loadAllExtensions();
            }, $('cmSave'), 'Saving…');
        };
    }

    function openCaseUpdate(id) {
        const c = LX_EXT.cases.find(x => x.id === id);
        if (!c) return;
        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
            <div class="lxd-box info" style="max-width:480px;text-align:left;">
                <h3>✏️ Update Case: ${E(c.caseNumber)}</h3>
                <div style="display:grid;gap:10px;margin-top:12px;">
                    <div>
                        <label class="lx-lbl">Current Stage / Status</label>
                        <select id="cuStatus" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                            ${Object.entries(CASE_STATUS).map(([k, v]) => `<option value="${k}" ${c.status === k ? 'selected' : ''}>${v[0]}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="lx-lbl">Next Hearing / Mention Date</label>
                        <input type="date" id="cuDate" value="${c.nextHearingDate ? c.nextHearingDate.slice(0, 10) : ''}" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                    </div>
                    <div>
                        <label class="lx-lbl">Proceeding Notes / Latest Outcome *</label>
                        <textarea id="cuNote" rows="3" placeholder="What happened in court/mediation today?" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">${E(c.latestUpdate || '')}</textarea>
                    </div>
                </div>
                <div class="lxd-actions" style="margin-top:16px;">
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
    // 09: STANDARD LEGAL TEMPLATES RENDER & MODAL
    // ================================================================
    function renderTemplates() {
        if (!$('templatesContainer')) return;
        $('templatesContainer').innerHTML = LX_EXT.templates.length ? `
            <div class="lx-table-wrap">
                <table class="lx-table">
                    <thead><tr><th>Template Title</th><th>Category</th><th>Version</th><th>Updated</th></tr></thead>
                    <tbody>
                        ${LX_EXT.templates.map(t => `
                            <tr>
                                <td><b>${E(t.title)}</b>${t.description ? `<br><small class="lx-muted">${E(t.description)}</small>` : ''}</td>
                                <td>${E(TPL_CAT[t.category] || t.category)}</td>
                                <td>${E(t.version)}</td>
                                <td>${dt(t.updatedAt)}<br><small class="lx-muted">by ${E(t.uploadedByName || 'Legal')}</small></td>
                            </tr>`).join('')}
                    </tbody>
                </table>
            </div>
        ` : '<div class="lx-empty">No standard templates uploaded yet. Click "+ Upload Template" to add approved agreements.</div>';
    }

    function openTemplateModal() {
        const ov = document.createElement('div');
        ov.className = 'lxd-overlay in';
        ov.innerHTML = `
            <div class="lxd-box question" style="max-width:480px;text-align:left;">
                <h3>📄 Upload Standard Legal Template</h3>
                <div style="display:grid;gap:10px;margin-top:12px;">
                    <div>
                        <label class="lx-lbl">Template Title *</label>
                        <input type="text" id="tmTitle" placeholder="e.g. Standard Post-Paid Concrete Block Supply Agreement" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                    </div>
                    <div class="lx-grid2">
                        <div>
                            <label class="lx-lbl">Category</label>
                            <select id="tmCat" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                                ${Object.entries(TPL_CAT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                            </select>
                        </div>
                        <div>
                            <label class="lx-lbl">Version</label>
                            <input type="text" id="tmVer" value="v1.0" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;">
                        </div>
                    </div>
                    <div>
                        <label class="lx-lbl">Template File (.docx, .pdf) *</label>
                        <input type="file" id="tmFile" accept=".pdf,.doc,.docx" style="width:100%;">
                    </div>
                    <div>
                        <label class="lx-lbl">Usage Instructions</label>
                        <textarea id="tmDesc" rows="2" placeholder="When should Finance or Sales use this template?" style="width:100%;padding:8px;border-radius:8px;border:1px solid #cbd5e1;"></textarea>
                    </div>
                </div>
                <div class="lxd-err" id="tmErr"></div>
                <div class="lxd-actions" style="margin-top:16px;">
                    <button type="button" class="lxd-btn ghost" id="tmCancel">Cancel</button>
                    <button type="button" class="lxd-btn success" id="tmSave">📤 Upload Template</button>
                </div>
            </div>`;
        document.body.appendChild(ov);

        $('tmCancel').onclick = () => ov.remove();
        $('tmSave').onclick = async () => {
            const title = $('tmTitle').value.trim(), file = $('tmFile').files[0];
            if (!title || !file) { $('tmErr').textContent = '⚠ Title and file are required.'; return; }
            if (file.size > 5 * 1024 * 1024) { $('tmErr').textContent = '⚠ File must be under 5MB.'; return; }
            const fileData = await new Promise(r => { const fr = new FileReader(); fr.onload = e => r(e.target.result); fr.readAsDataURL(file); });
            await lxGuard('save-tpl', async () => {
                await API.createLegalTemplate({
                    title, category: $('tmCat').value, version: $('tmVer').value.trim() || 'v1.0',
                    description: $('tmDesc').value.trim(), fileName: file.name, fileData
                });
                ov.remove();
                lxToast('✅ Template published', 'success');
                await loadAllExtensions();
            }, $('tmSave'), 'Uploading…');
        };
    }
    // ================================================================
    // 🚀 MODERN LEGAL COMMAND CENTER (OVERVIEW V2.0)
    // ================================================================
    function renderModernOverview() {
        const tabOverview = $('tabOverview') || document.querySelector('.tab-content');
        if (!tabOverview) return;

        const ov = window.CT?.overview || { counts: {}, waiting: [], expiring: [], recentEvents: [], approvedValue: 0 };
        const c = ov.counts || {};

        // 1. Kokotoa Takwimu za Moduli Zote
        const licenses = LX_EXT.vault.filter(x => x.kind === 'license');
        const governance = LX_EXT.vault.filter(x => x.kind === 'resolution');
        const expiredLic = licenses.filter(l => { const d = daysDiff(l.expiryDate); return d !== null && d < 0; });
        const expiringLic = licenses.filter(l => { const d = daysDiff(l.expiryDate); return d !== null && d >= 0 && d <= 30; });

        const overdueDebts = LX_EXT.debts.filter(d => d.debtStatus === 'overdue');
        const overdueTotal = overdueDebts.reduce((s, d) => s + Number(d.balance || 0), 0);

        const activeCases = LX_EXT.cases.filter(x => x.status !== 'closed');
        const upcomingHearings = activeCases.filter(x => { const d = daysDiff(x.nextHearingDate); return d !== null && d >= 0 && d <= 14; });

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

        // 4. Boresha Hero Banner (Weka Legal Health Score + Quick Actions)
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

            // Ongeza Health Score pill ndani ya Hero kama haipo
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

        // 5. Quick Legal Actions Strip (Chini ya Hero Banner)
        let quickStrip = $('lxQuickActionsStrip');
        if (!quickStrip && kpiHost) {
            quickStrip = document.createElement('div');
            quickStrip.id = 'lxQuickActionsStrip';
            quickStrip.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px;';
            kpiHost.before(quickStrip);
        }
        if (quickStrip) {
            quickStrip.innerHTML = `
                <button type="button" class="lx-btn ghost-dark" style="background:#fff;border:1px solid #cbd5e1;" onclick="lxOpenVaultModal('license')">📜 + Add License (BRELA/TBS/NEMC)</button>
                <button type="button" class="lx-btn ghost-dark" style="background:#fff;border:1px solid #cbd5e1;" onclick="lxOpenVaultModal('resolution')">🏛️ + Board / SPV Resolution</button>
                <button type="button" class="lx-btn ghost-dark" style="background:#fff;border:1px solid #cbd5e1;" onclick="lxOpenCaseModal()">⚖️ + Register Case / CMA</button>
                <button type="button" class="lx-btn ghost-dark" style="background:#fff;border:1px solid #cbd5e1;" onclick="lxOpenTemplateModal()">📄 + Upload Contract Template</button>`;
        }

        // 6. Unganisha Priority Attention (Contracts + Overdue Debts + Hearings)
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
                meta: d.notices.length ? `${d.notices.length} notice(s)` : 'No notice yet',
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

        // 7. Regulatory & Licenses Radar (Chini ya Expiring Soon)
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
    // PARTY HISTORY BANNER & PRINT LEGAL OPINION (Kwa ajili ya Contract Review)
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
            const hasWarning = unpaid > 0 || cases > 0 || h.contracts.some(c => c.status === 'rejected');
            box.innerHTML = `<div class="lx-alert" style="margin-bottom:14px;${hasWarning ? 'background:#fef2f2;border-color:#fca5a5;color:#991b1b;' : 'background:#eff6ff;border-color:#93c5fd;color:#1e40af;'}">
                <b>🔍 Party Due Diligence (${E(partyName)}):</b> ${pastContracts} prior contract(s) · <b>${unpaid} unpaid post-paid order(s)</b> · <b>${cases} legal dispute(s)</b>.
            </div>`;
        } catch (_) { /* silent */ }
    };

    window.lxPrintLegalOpinion = function () {
        const c = window.CT?.current;
        if (!c) return;
        const win = window.open('', '_blank');
        if (!win) return;
        win.document.write(`
            <html><head><title>Legal Opinion — ${E(c.contractId)}</title>
            <style>
                body{font-family:Arial,sans-serif;max-width:760px;margin:30px auto;color:#111;line-height:1.55}
                .hdr{border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:18px;display:flex;justify-content:space-between}
                table{width:100%;border-collapse:collapse;margin:14px 0;font-size:13px}
                td,th{border:1px solid #cbd5e1;padding:8px 10px;text-align:left}
                .box{background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:6px;white-space:pre-wrap;font-size:13px}
            </style></head><body>
                <div class="hdr">
                    <div>
                        <h2 style="margin:0;">MAK DC INVESTMENT COMPANY LTD</h2>
                        <p style="margin:4px 0 0;font-size:12px;color:#475569;">LEGAL DEPARTMENT — OFFICIAL CONTRACT VETTING OPINION</p>
                    </div>
                    <div style="text-align:right;">
                        <b>${E(c.contractId)}</b><br>Printed: ${dt(new Date())}
                    </div>
                </div>
                <table>
                    <tr><td width="30%"><b>Counterparty</b></td><td>${E(c.party)}</td><td width="22%"><b>Contract Type</b></td><td>${E(c.type)}</td></tr>
                    <tr><td><b>Contract Value</b></td><td>${money(c.value)}</td><td><b>Approved Credit Limit</b></td><td>${money(c.creditLimit)}</td></tr>
                    <tr><td><b>Payment Terms</b></td><td>${c.paymentTermsDays ? c.paymentTermsDays + ' days' : '—'}</td><td><b>Validity</b></td><td>${dt(c.startDate)} → ${dt(c.endDate)}</td></tr>
                    <tr><td><b>Legal Risk Rating</b></td><td>${E((c.riskLevel || 'Unrated').toUpperCase())}</td><td><b>Recommendation</b></td><td>${E((c.recommendation || 'Pending').toUpperCase())}</td></tr>
                </table>
                <h4>1. Legal Analysis &amp; Risk Findings</h4>
                <div class="box">${E(c.legalAnalysis || 'No legal analysis recorded yet.')}</div>
                ${c.conditions ? `<h4>2. Conditions Precedent</h4><div class="box">${E(c.conditions)}</div>` : ''}
                ${c.reviewNotes ? `<h4>3. Executive Summary Note</h4><div class="box">${E(c.reviewNotes)}</div>` : ''}
                <br><br>
                <table style="border:none;">
                    <tr>
                        <td style="border:none;width:50%;padding-top:40px;">
                            ___________________________<br>
                            <b>Legal Counsel</b><br>
                            MAK DC Investment Co. Ltd
                        </td>
                        <td style="border:none;width:50%;padding-top:40px;">
                            ___________________________<br>
                            <b>Manager / CEO</b><br>
                            Noted / Approved
                        </td>
                    </tr>
                </table>
            </body></html>
        `);
        win.document.close();
        win.onload = () => win.print();
    };

    // Expose global handlers
    window.lxExtRefresh = () => lxGuard('ext-refresh', async () => { await loadAllExtensions(); lxToast('Legal modules synced', 'info'); });
    window.lxSetDebtFilter = (f) => { LX_EXT.debtFilter = f; renderDebts(); };
    window.lxRenderDebts = renderDebts;
    window.lxOpenNoticeModal = openNoticeModal;
    window.lxSwitchVaultSub = switchVaultSub;
    window.lxRenderVault = renderVault;
    window.lxOpenVaultModal = openVaultModal;
    window.lxRenewVault = (id) => { const item = LX_EXT.vault.find(x => x.id === id); if (item) openVaultModal('license', item); };
    window.lxPreviewVault = (id) => { const item = LX_EXT.vault.find(x => x.id === id); if (item?.fileData) window.open(blobUrl(item.fileData), '_blank', 'noopener'); };
    window.lxSetCaseFilter = (f) => { LX_EXT.caseFilter = f; renderCases(); };
    window.lxRenderCases = renderCases;
    window.lxOpenCaseModal = openCaseModal;
    window.lxOpenCaseUpdate = openCaseUpdate;
    window.lxOpenTemplateModal = openTemplateModal;
    window.lxLoadLegalExtensions = loadAllExtensions;
    window.lxRenderModernOverview = renderModernOverview;

    function boot() {
        injectExtensions();
        loadAllExtensions();
        renderModernOverview();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();