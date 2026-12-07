// MAK DC INVESTMENT — FINANCE: POST-PAID CONTRACTS & FOLLOW-UP
// Imejumuishwa ndani ya dropdown ya "💰 Cash Inflow ▼" (Blue Theme)
// ================================================================
(function () {
    'use strict';

    const FC = { all: [], debts: [], filter: 'action', debtFilter: 'active', files: [], editing: null, orderId: null };

    const STATUS = {
        'pending-review':    ['With Legal (not started)', 'blue', 'Legal'],
        'in-review':         ['Legal review', 'purple', 'Legal'],
        'pending-manager':   ['With Manager', 'teal', 'Manager'],
        'pending-ceo':       ['With CEO', 'indigo', 'CEO'],
        'changes-requested': ['Changes requested', 'orange', 'You'],
        'rejected':          ['Rejected', 'red', 'You'],
        'approved':          ['Approved', 'green', 'You'],
        'cancelled':         ['Cancelled', 'gray', '—']
    };
    const ACTION_TEXT = {
        'requested': 'Submitted for legal review', 'edited': 'Edited', 'review-started': 'Legal started the review',
        'sent-to-manager': 'Legal opinion sent to Manager', 'changes-requested': 'Changes requested',
        'rejected': 'Rejected', 'resubmitted': 'Resubmitted', 'cancelled': 'Cancelled',
        'manager-verified': 'Verified by Manager → CEO', 'manager-returned': 'Returned to Legal by Manager',
        'ceo-approved': 'Approved by CEO', 'ceo-returned': 'Returned to Legal by CEO',
        'linked-to-order': 'Existing contract attached to order', 'order-released': 'Order released — Sales notified'
    };

    const $ = (id) => document.getElementById(id);
    const e = (v) => (typeof esc === 'function' ? esc(v) : String(v ?? ''));
    const money = (v) => (v === null || v === undefined || v === '') ? '—' : 'TSh ' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
    const dt = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const toast = (t, m, type) => (typeof cpToast === 'function' ? cpToast(t, m, type || 'success') : console.log(t, m));
    const pill = (st) => { const m = STATUS[st] || [st, 'gray']; return `<span class="fc-pill ${m[1]}">${e(m[0])}</span>`; };
    const confirmAsk = (message, title) => (typeof cpConfirm === 'function'
        ? cpConfirm({ title: title || 'Confirm', message }).then(r => (typeof r === 'object' ? r.confirmed : !!r))
        : Promise.resolve(window.confirm(message)));

    const CSS = `
    .fc-hero{background:linear-gradient(135deg,#01579B 0%,#0288D1 100%);border-radius:16px;padding:22px 26px;color:#fff;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:18px;border-bottom:3px solid #d4af37;box-shadow:0 8px 24px rgba(2,136,209,.18)}
    .fc-hero h2{font-size:20px;margin:2px 0 4px;color:#fff;font-weight:900}
    .fc-hero p{margin:0;color:rgba(255,255,255,.85);font-size:13px}
    .fc-eyebrow{font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:1.2px;color:#fde68a}
    .fc-hbtn{border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.15);color:#fff;border-radius:10px;padding:8px 15px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit}
    .fc-hbtn:hover{background:rgba(255,255,255,.25)}

    .fc-card{background:#fff;border-radius:16px;padding:20px 22px;box-shadow:0 4px 18px rgba(0,0,0,.05);border:1px solid #e2e8f0}
    .fc-steps{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 16px;font-size:11px;font-weight:700;color:#475569}
    .fc-steps span{background:#f0f9ff;border:1px solid #bae6fd;color:#01579B;border-radius:99px;padding:5px 12px} .fc-steps b{color:#94a3b8;align-self:center}
    .fc-toolbar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
    .fc-chip{border:1px solid #e2e8f0;background:#fff;border-radius:99px;padding:7px 15px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;color:#475569}
    .fc-chip.active{background:#0288D1;color:#fff;border-color:#0288D1} .fc-chip i{font-style:normal;background:#ef4444;color:#fff;border-radius:99px;padding:0 6px;margin-left:5px;font-size:10px}
    .fc-table{width:100%;border-collapse:collapse;font-size:13px} .fc-wrap{overflow-x:auto}
    .fc-table th{text-align:left;font-size:11px;text-transform:uppercase;color:#64748b;padding:10px;background:#f8fafc;border-bottom:2px solid #e2e8f0}
    .fc-table td{padding:11px 10px;border-bottom:1px solid #f1f5f9;vertical-align:top}
    .fc-muted{color:#64748b;font-size:11px} .fc-empty{text-align:center;color:#64748b;padding:38px 10px}
    .fc-pill{display:inline-block;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:800;background:#e5e7eb;color:#4b5563;white-space:nowrap}
    .fc-pill.blue{background:#dbeafe;color:#1d4ed8}.fc-pill.purple{background:#ede9fe;color:#6d28d9}.fc-pill.teal{background:#ccfbf1;color:#0f766e}
    .fc-pill.indigo{background:#e0e7ff;color:#4338ca}.fc-pill.orange{background:#ffedd5;color:#c2410c}.fc-pill.red{background:#fee2e2;color:#b91c1c}.fc-pill.green{background:#dcfce7;color:#15803d}
    .fc-btn{border:none;border-radius:8px;padding:7px 13px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;margin:2px}
    .fc-btn.go{background:linear-gradient(135deg,#22c55e,#16a34a);color:#fff}.fc-btn.pri{background:#0288D1;color:#fff}.fc-btn.warn{background:#f59e0b;color:#fff}
    .fc-btn.line{background:#fff;border:1px solid #cbd5e1;color:#334155}.fc-btn.red{background:#ef4444;color:#fff}.fc-btn:disabled{opacity:.6;cursor:wait}
    .fc-modal .modal-box{max-width:760px}
    .fc-form label{display:block;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:#334155;margin:12px 0 5px}
    .fc-form input,.fc-form select,.fc-form textarea{width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:13px;box-sizing:border-box;background:#fff}
    .fc-form textarea{min-height:90px;resize:vertical}
    .fc-g2{display:grid;grid-template-columns:1fr 1fr;gap:12px}.fc-g3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
    @media(max-width:640px){.fc-g2,.fc-g3{grid-template-columns:1fr}}
    .fc-order{background:rgba(2,136,209,.07);border-left:4px solid #0288D1;border-radius:10px;padding:12px 16px;font-size:13px}
    .fc-alert{background:#fff7ed;border:1px solid #fdba74;color:#9a3412;border-radius:10px;padding:10px 12px;font-size:13px;margin-bottom:12px}
    .fc-note{background:#f1f5f9;border-radius:8px;padding:8px 11px;font-size:12px;margin-top:4px;white-space:pre-wrap}
    .fc-file{display:inline-block;background:#e0f2fe;color:#0369a1;border-radius:8px;padding:5px 11px;font-size:12px;font-weight:700;margin:3px 4px 0 0;text-decoration:none}
    .fc-row{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:13px}.fc-row span:first-child{color:#64748b}.fc-row span:last-child{font-weight:700;text-align:right}
    .fc-title{font-size:12px;font-weight:800;text-transform:uppercase;color:#0288D1;margin:16px 0 6px}
    .fc-tl{border-left:2px solid #e2e8f0;margin-left:5px;padding-left:14px}.fc-tl div{margin-bottom:11px;font-size:12.5px}.fc-tl small{color:#64748b;display:block}
    #fcSetupBox{display:none;margin-bottom:16px;border:1.5px solid #bae6fd;background:#f0f9ff;border-radius:12px;padding:16px}
    #fcSetupBox h4{margin:0 0 4px;font-size:13px;color:#01579B}
    #fcSetupBox .fcs-sub{font-size:12px;color:#475569;margin-bottom:10px}
    #fcSetupBox label{display:block;font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;color:#334155;margin:10px 0 4px}
    #fcSetupBox input,#fcSetupBox select,#fcSetupBox textarea{width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:13px;box-sizing:border-box;background:#fff}
    #fcSetupBox textarea{min-height:70px;resize:vertical}
    .fcs-info{font-size:13px;color:#334155}.fcs-info.err{color:#b91c1c}
    .fcs-card{border-radius:10px;padding:12px 14px;font-size:13px;margin-bottom:6px}
    .fcs-card.ok{background:#ecfdf5;border:1px solid #86efac;color:#166534}.fcs-card.wait{background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a}
    .fcs-card.bad{background:#fff7ed;border:1px solid #fdba74;color:#9a3412}.fcs-card.use{background:#fff;border:1px dashed #0288D1;color:#01579B;margin-bottom:12px}
    .fcs-drop{border:2px dashed #94a3b8;border-radius:10px;padding:14px;text-align:center;background:#fff}`;

    // ------------------------------------------------------------
    // 1) UI INJECTION (NDANI YA 💰 CASH INFLOW SUBMENU)
    // ------------------------------------------------------------
    function inject() {
        if ($('tab-contracts')) return;
        const st = document.createElement('style');
        st.textContent = CSS + '\n.fc-modal{display:none!important}.fc-modal.show{display:flex!important}';
        document.head.appendChild(st);

        // Tafuta submenu ya Cash Inflow (yenye navReceiptsBadge au navAllOrdersBadge)
        const receiptsLink = $('navReceiptsBadge')?.closest('a') || $('navAllOrdersBadge')?.closest('a');
        const cashInflowSubmenu = receiptsLink?.closest('.sidebar-submenu');

        if (cashInflowSubmenu) {
            const aCtr = document.createElement('a');
            aCtr.href = '#';
            aCtr.onclick = function (ev) { ev.preventDefault(); switchTab('tab-contracts', ev); };
            aCtr.innerHTML = `<span>📑</span><span class="nav-text">Post-paid Contracts</span><span class="sub-count" id="fcNavBadge" style="display:none;margin-left:auto;">0</span>`;
            cashInflowSubmenu.appendChild(aCtr);

            const aFollow = document.createElement('a');
            aFollow.href = '#';
            aFollow.onclick = function (ev) { ev.preventDefault(); switchTab('tab-postpaid-followup', ev); };
            aFollow.innerHTML = `<span>📅</span><span class="nav-text">Post-paid Follow-up</span><span class="sub-count" id="fcFollowBadge" style="display:none;margin-left:auto;background:#f59e0b;color:#fff;">0</span>`;
            cashInflowSubmenu.appendChild(aFollow);
        }

        const host = $('tab-dashboard')?.parentElement || document.querySelector('.dashboard-content') || document.body;

        // Tab 1: Post-paid Contracts
        const tab = document.createElement('div');
        tab.className = 'tab-content'; tab.id = 'tab-contracts';
        tab.innerHTML = `
            <div class="fc-hero">
                <div>
                    <div class="fc-eyebrow">💰 Cash Inflow · Credit Agreements</div>
                    <h2>📑 Post-paid Contracts</h2>
                    <p>Oda ya post-paid inahitaji mkataba uliopitishwa na Legal, Manager na CEO kabla ya kuachiliwa kwa Sales.</p>
                </div>
                <button type="button" class="fc-hbtn" onclick="fcLoad()">🔄 Refresh</button>
            </div>
            <div class="fc-card" id="fcTab">
                <div class="fc-steps">
                    <span>1 · Finance anaandaa</span><b>›</b><span>2 · Lawyer</span><b>›</b><span>3 · Manager</span><b>›</b><span>4 · CEO</span><b>›</b><span>5 · Finance anaachilia</span><b>›</b><span>6 · Sales delivery</span>
                </div>
                <div id="fcChips" class="fc-toolbar"></div>
                <div class="fc-wrap" id="fcList"><div class="fc-empty">⏳ Loading…</div></div>
            </div>`;
        host.appendChild(tab);

        // Tab 2: Post-paid Follow-up
        const tabFollow = document.createElement('div');
        tabFollow.className = 'tab-content'; tabFollow.id = 'tab-postpaid-followup';
        tabFollow.innerHTML = `
            <div class="fc-hero">
                <div>
                    <div class="fc-eyebrow">💰 Cash Inflow · Credit Receivables</div>
                    <h2>📅 Post-paid Credit Follow-up</h2>
                    <p>Oda za mkopo zilizoachiliwa kwa Sales na zilizokabidhiwa kwa wateja — fuatilia siku za kulipa na thibitisha malipo.</p>
                </div>
                <button type="button" class="fc-hbtn" onclick="fcLoad()">🔄 Refresh</button>
            </div>
            <div class="fc-card">
                <div id="fcDebtChips" class="fc-toolbar"></div>
                <div class="fc-wrap" id="fcDebtList"><div class="fc-empty">⏳ Loading post-paid receivables…</div></div>
            </div>`;
        host.appendChild(tabFollow);

        // Modals (zimejificha hadi .show iongezwe)
        const m = document.createElement('div');
        m.innerHTML = `
            <div id="fcFormModal" class="modal-overlay fc-modal" style="z-index:10001;">
                <div class="modal-box">
                    <div class="modal-header" style="background:linear-gradient(135deg,#01579B,#0288D1);color:#fff;"><h3 id="fcFormTitle" style="color:#fff;">📑 Contract</h3><button class="modal-close" onclick="closeModal('fcFormModal')">✕</button></div>
                    <div class="modal-body fc-form">
                        <div id="fcReturnAlert"></div>
                        <div id="fcOrderBox" class="fc-order"></div>
                        <div class="fc-g2">
                            <div><label>Contract type *</label>
                                <select id="fcType">
                                    <option>Post-paid Supply Agreement</option>
                                    <option>Customer Supply Contract</option>
                                    <option>Service Agreement</option>
                                    <option>Distribution / Agency Agreement</option>
                                </select>
                            </div>
                            <div><label>Customer / party *</label><input type="text" id="fcParty"></div>
                        </div>
                        <div class="fc-g2">
                            <div><label>Phone</label><input type="text" id="fcPhone"></div>
                            <div><label>Email</label><input type="email" id="fcEmail"></div>
                        </div>
                        <div class="fc-g3">
                            <div><label>Contract value (TSh)</label><input type="number" id="fcValue"></div>
                            <div><label>Credit limit (TSh) *</label><input type="number" id="fcCredit"></div>
                            <div><label>Payment terms (days) *</label><input type="number" id="fcTerms"></div>
                        </div>
                        <div class="fc-g2">
                            <div><label>Start date</label><input type="date" id="fcStart"></div>
                            <div><label>End date</label><input type="date" id="fcEnd"></div>
                        </div>
                        <label>Terms / details</label><textarea id="fcDetails"></textarea>
                        <label>Contract documents (PDF, Word, image — max 5 files, 5 MB each)</label>
                        <input type="file" id="fcFiles" multiple accept=".pdf,.doc,.docx,image/*" onchange="fcPickFiles(event)">
                        <div id="fcFileList" style="margin-top:6px;"></div>
                        <div id="fcResubmitBox" style="display:none;">
                            <label>What did you change? *</label><textarea id="fcResubmitNote"></textarea>
                        </div>
                        <div id="fcFormMsg" style="margin-top:10px;font-size:12px;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="fc-btn line" onclick="closeModal('fcFormModal')">Cancel</button>
                        <button class="fc-btn pri" id="fcSaveBtn" onclick="fcSave(false)">💾 Save</button>
                        <button class="fc-btn go" id="fcSendBtn" onclick="fcSave(true)">📤 Send to Legal</button>
                    </div>
                </div>
            </div>
            <div id="fcViewModal" class="modal-overlay fc-modal" style="z-index:10001;">
                <div class="modal-box">
                    <div class="modal-header" style="background:linear-gradient(135deg,#01579B,#0288D1);color:#fff;"><h3 id="fcViewTitle" style="color:#fff;">Contract</h3><button class="modal-close" onclick="closeModal('fcViewModal')">✕</button></div>
                    <div class="modal-body" id="fcViewBody"></div>
                    <div class="modal-footer"><button class="fc-btn pri" onclick="closeModal('fcViewModal')">Close</button></div>
                </div>
            </div>`;
            const payTypeSel = $('setupPaymentType');
            if (payTypeSel && !$('fcSetupBox')) {
                const box = document.createElement('div');
                box.id = 'fcSetupBox';
                const parentGroup = payTypeSel.closest('.cp-form-group, .form-group') || payTypeSel.parentElement;
                parentGroup.after(box);
            }

        document.body.appendChild(m);
    } 

    const needsAction = (c) => ['changes-requested', 'rejected'].includes(c.status)
        || (c.status === 'approved' && !c.isExpired && (c.orders || []).some(o => o.status === 'ready-for-finance'));

    async function load(silent) {
        try {
            const [contracts, debts] = await Promise.all([
                API.get('/contracts').catch(() => []),
                API.get('/legal/debts').catch(() => [])
            ]);
            FC.all = contracts || [];
            FC.debts = debts || [];
            updateBadges();
            if (!silent) {
                render();
                renderDebtFollowup();
            }
        } catch (err) {
            if (!silent && $('fcList')) $('fcList').innerHTML = `<div class="fc-empty">⚠ ${e(err.message)}</div>`;
        }
    }

    function updateBadges() {
        const n = FC.all.filter(needsAction).length;
        const b = $('fcNavBadge');
        if (b) { b.textContent = n; b.style.display = n ? '' : 'none'; }
        const activeDebts = FC.debts.filter(d => d.debtStatus !== 'settled').length;
        const bf = $('fcFollowBadge');
        if (bf) { bf.textContent = activeDebts; bf.style.display = activeDebts ? '' : 'none'; }
    }

    function renderDebtFollowup() {
        const chipsBox = $('fcDebtChips');
        const listBox = $('fcDebtList');
        if (!chipsBox || !listBox) return;
        const overdue = FC.debts.filter(d => d.debtStatus === 'overdue');
        const within = FC.debts.filter(d => d.debtStatus === 'within-terms');
        const awaitingDel = FC.debts.filter(d => d.debtStatus === 'awaiting-delivery');
        const settled = FC.debts.filter(d => d.debtStatus === 'settled');

        chipsBox.innerHTML = [
            ['active', `Unpaid (${overdue.length + within.length + awaitingDel.length})`],
            ['overdue', `Overdue${overdue.length ? ` ${overdue.length}` : ''}`],
            ['awaiting-delivery', `With Sales Delivery (${awaitingDel.length})`],
            ['settled', `Paid / Settled (${settled.length})`]
        ].map(([k, l]) => `<button class="fc-chip ${FC.debtFilter === k ? 'active' : ''}" onclick="fcDebtFilter('${k}')">${l}</button>`).join('');

        let rows = FC.debts;
        if (FC.debtFilter === 'active') rows = rows.filter(d => d.debtStatus !== 'settled');
        else if (FC.debtFilter === 'overdue') rows = overdue;
        else if (FC.debtFilter === 'awaiting-delivery') rows = awaitingDel;
        else if (FC.debtFilter === 'settled') rows = settled;

        if (!rows.length) {
            listBox.innerHTML = `<div class="fc-empty">📭 Hakuna oda za post-paid katika kundi hili.</div>`;
            return;
        }

        listBox.innerHTML = `
            <table class="fc-table">
                <thead>
                    <tr>
                        <th>Order / Contract</th>
                        <th>Customer</th>
                        <th>Balance Owed</th>
                        <th>Delivery & Due Date</th>
                        <th>Status</th>
                        <th>Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.map(d => {
                        const stPill = d.debtStatus === 'overdue'
                            ? `<span class="fc-pill red">🚨 ${d.daysOverdue}d Overdue</span>`
                            : d.debtStatus === 'within-terms'
                            ? `<span class="fc-pill blue">⏳ ${Math.abs(d.daysOverdue)}d left to pay</span>`
                            : d.debtStatus === 'awaiting-delivery'
                            ? `<span class="fc-pill indigo">🚚 With Sales (Delivery)</span>`
                            : `<span class="fc-pill green">✅ Paid in Full</span>`;
                        return `
                            <tr>
                                <td>
                                    <b>${e(d.orderId)}</b><br>
                                    <span class="fc-muted">${d.contract ? e(d.contract.contractId) : '—'}</span>
                                </td>
                                <td>
                                    <b>${e(d.customerName)}</b><br>
                                    <span class="fc-muted">${e(d.phone)}</span>
                                </td>
                                <td>
                                    <b>${money(d.balance)}</b><br>
                                    <span class="fc-muted">Total: ${money(d.totalAmount)}</span>
                                </td>
                                <td>
                                    ${d.deliveredAt ? `Delivered: ${dt(d.deliveredAt)}<br>Due: <b>${dt(d.dueDate)}</b>` : `<span class="fc-muted">Awaiting delivery (${d.termsDays}d terms)</span>`}
                                </td>
                                <td>${stPill}</td>
                                <td>
                                    ${d.debtStatus !== 'settled' ? `<button class="fc-btn go" onclick="openVerifyPaymentModal('${e(d.orderId)}')">✅ Record Payment</button>` : ''}
                                </td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>`;
    }

    function filtered() {
        const f = FC.filter;
        if (f === 'action') return FC.all.filter(needsAction);
        if (f === 'progress') return FC.all.filter(c => ['pending-review', 'in-review', 'pending-manager', 'pending-ceo'].includes(c.status));
        if (f === 'approved') return FC.all.filter(c => c.status === 'approved');
        return FC.all;
    }

    function render() {
        const nAct = FC.all.filter(needsAction).length;
        $('fcChips').innerHTML = [
            ['action', `Action needed${nAct ? ` ${nAct}` : ''}`],
            ['progress', 'In approval'],
            ['approved', 'Approved'],
            ['all', 'All']
        ].map(([k, l]) => `<button class="fc-chip ${FC.filter === k ? 'active' : ''}" onclick="fcFilter('${k}')">${l}</button>`).join('');

        const rows = filtered();
        if (!rows.length) {
            $('fcList').innerHTML = `<div class="fc-empty">${FC.filter === 'action' ? '🎉 Hakuna kinachosubiri hatua yako.' : 'No contracts here.'}<br><small>Mkataba unaanzishwa kutoka <b>Setup Payment → Postpaid</b> kwenye oda.</small></div>`;
            return;
        }

        $('fcList').innerHTML = `
            <table class="fc-table">
                <thead>
                    <tr>
                        <th>Contract</th>
                        <th>Customer</th>
                        <th>Order</th>
                        <th>Credit / Terms</th>
                        <th>Status</th>
                        <th>Updated</th>
                        <th>Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.map(c => {
                        const o = (c.orders || [])[0];
                        const withWho = (STATUS[c.status] || [])[2];
                        const btns = [];

                        if (c.status === 'approved' && !c.isExpired && o && o.status === 'ready-for-finance') btns.push(`<button class="fc-btn go" onclick="fcProceed(${c.id},'${e(o.orderId)}')">▶ Release to Sales</button>`);
                        if (['changes-requested', 'rejected'].includes(c.status)) btns.push(`<button class="fc-btn warn" onclick="fcEdit(${c.id})">🖋️ Edit &amp; resubmit</button>`);
                        if (c.status === 'pending-review') btns.push(`<button class="fc-btn pri" onclick="fcEdit(${c.id})">🖋️ Edit</button>`);
                        if (['pending-review', 'changes-requested', 'rejected'].includes(c.status)) btns.push(`<button class="fc-btn red" onclick="fcCancel(${c.id})">Cancel</button>`);
                        btns.push(`<button class="fc-btn line" onclick="fcView(${c.id})">👁 View</button>`);

                        return `
                            <tr>
                                <td>
                                    <b>${e(c.contractId)}</b>
                                    ${c.revision > 1 ? ` <span class="fc-pill">Rev ${c.revision}</span>` : ''}
                                    <div class="fc-muted">${e(c.type)}</div>
                                </td>
                                <td>${e(c.party)}</td>
                                <td>
                                    ${o ? `<b>${e(o.orderId)}</b><br><span class="fc-muted">${money(o.totalAmount)}</span>` : '—'}
                                </td>
                                <td>
                                    <b>${money(c.creditLimit)}</b><br>
                                    <span class="fc-muted">${c.paymentTermsDays ? c.paymentTermsDays + ' days' : '—'}</span>
                                </td>
                                <td>
                                    ${c.isExpired ? '<span class="fc-pill gray">Expired</span>' : pill(c.status)}
                                    ${withWho && withWho !== '—' ? `<br><span class="fc-muted">Ball with: ${e(withWho)}</span>` : ''}
                                    ${['changes-requested', 'rejected'].includes(c.status) && c.returnReason ? `<div class="fc-note">${e(c.returnReason)}</div>` : ''}
                                </td>
                                <td>${dt(c.updatedAt)}</td>
                                <td>${btns.join('')}</td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>`;
    }

    // ------------------------------------------------------------
    // 3) CREATE / EDIT / RESUBMIT / CANCEL / VIEW / PROCEED
    // ------------------------------------------------------------
    function setMsg(t, ok) { const m = $('fcFormMsg'); m.style.color = ok ? '#15803d' : '#b91c1c'; m.textContent = t; }

    function fillForm(v) {
        $('fcType').value = v.type || 'Post-paid Supply Agreement';
        $('fcParty').value = v.party || ''; $('fcPhone').value = v.customerPhone || ''; $('fcEmail').value = v.customerEmail || '';
        $('fcValue').value = v.value ? Number(v.value) : ''; $('fcCredit').value = v.creditLimit ? Number(v.creditLimit) : '';
        $('fcTerms').value = v.paymentTermsDays || '';
        $('fcStart').value = v.startDate ? String(v.startDate).slice(0, 10) : ''; $('fcEnd').value = v.endDate ? String(v.endDate).slice(0, 10) : '';
        $('fcDetails').value = v.details || '';
    }

    async function edit(id) {
        try {
            const c = await API.get(`/contracts/${id}`);
            FC.editing = c; FC.orderId = (c.orders || [])[0]?.orderId || null; FC.files = [];
            const returned = ['changes-requested', 'rejected'].includes(c.status);
            $('fcFiles').value = ''; $('fcFormMsg').textContent = '';
            $('fcFileList').innerHTML = (c.attachments || []).map(a => `<span class="fc-file">📎 ${e(a.name)}</span>`).join('');
            $('fcFormTitle').textContent = `🖋️ Edit ${c.contractId}${c.revision > 1 ? ' (Rev ' + c.revision + ')' : ''}`;
            const o = (c.orders || [])[0];
            $('fcOrderBox').innerHTML = o ? `<b>Order ${e(o.orderId)}</b> · ${e(o.customerName || '—')} · ${money(o.totalAmount)}` : '—';
            $('fcReturnAlert').innerHTML = returned && c.returnReason
                ? `<div class="fc-alert">${c.status === 'rejected' ? '❌ Rejected' : '↩️ Changes requested'} by <b>${e(c.returnedBy || '—')}</b>:<br>${e(c.returnReason)}</div>` : '';
            $('fcResubmitBox').style.display = returned ? 'block' : 'none'; $('fcResubmitNote').value = '';
            $('fcSaveBtn').style.display = ''; $('fcSendBtn').style.display = returned ? '' : 'none';
            $('fcSendBtn').textContent = '🔁 Save & resubmit';
            fillForm(c);
            $('fcFormModal').classList.add('show');
        } catch (err) { toast('Failed', err.message, 'error'); }
    }

    function pickFiles(ev) {
        const files = [...ev.target.files]; FC.files = []; $('fcFileList').innerHTML = '';
        if (files.length > 5) { toast('Limit', 'Maximum 5 files', 'warning'); ev.target.value = ''; return; }
        files.forEach(f => {
            if (f.size > 5 * 1024 * 1024) { toast('Too large', `${f.name} is larger than 5 MB`, 'warning'); return; }
            const r = new FileReader();
            r.onload = (x) => {
                FC.files.push({ name: f.name, type: f.type, size: f.size, data: x.target.result });
                $('fcFileList').innerHTML += `<span class="fc-file">📎 ${e(f.name)}</span>`;
            };
            r.readAsDataURL(f);
        });
    }

    async function save(send) {
        const n = (id) => $(id).value === '' ? null : $(id).value;
        const d = {
            type: $('fcType').value, category: 'postpaid', party: $('fcParty').value.trim(),
            customerPhone: $('fcPhone').value.trim(), customerEmail: $('fcEmail').value.trim(),
            value: n('fcValue'), creditLimit: n('fcCredit'), paymentTermsDays: n('fcTerms'),
            startDate: $('fcStart').value || null, endDate: $('fcEnd').value || null, details: $('fcDetails').value.trim()
        };
        if (!d.party || !d.creditLimit || !d.paymentTermsDays) return setMsg('⚠ Fill required fields');
        const returned = FC.editing && ['changes-requested', 'rejected'].includes(FC.editing.status);
        const note = $('fcResubmitNote').value.trim();
        if (send && returned && note.length < 5) return setMsg('⚠ Eleza ulichobadilisha');
        if (FC.files.length) d.attachments = FC.files;

        try {
            await API.put(`/contracts/${FC.editing.id}`, d);
            if (send && returned) await API.put(`/contracts/${FC.editing.id}/resubmit`, { note });
            toast('✅ Saved', 'Contract updated.');
            closeModal('fcFormModal');
            await load();
        } catch (err) { setMsg('⚠ ' + err.message); }
    }

    async function cancel(id) {
        if (!(await confirmAsk('Cancel this contract request?', 'Cancel contract'))) return;
        try { await API.put(`/contracts/${id}/cancel`, {}); toast('Cancelled', 'Contract cancelled.', 'info'); await load(); }
        catch (err) { toast('Failed', err.message, 'error'); }
    }

    async function view(id) {
        try {
            const c = await API.get(`/contracts/${id}`);
            const r = (l, v) => `<div class="fc-row"><span>${l}</span><span>${v}</span></div>`;
            const o = (c.orders || [])[0];
            $('fcViewTitle').innerHTML = `📑 ${e(c.contractId)} ${pill(c.isExpired ? 'cancelled' : c.status)}`;
            $('fcViewBody').innerHTML = `
                ${r('Customer', e(c.party))}${r('Type', e(c.type))}
                ${r('Order', o ? `${e(o.orderId)} · ${money(o.totalAmount)}` : '—')}
                ${r('Credit limit', money(c.creditLimit))}
                ${r('Payment terms', c.paymentTermsDays ? c.paymentTermsDays + ' days after delivery' : '—')}
                ${r('Validity', dt(c.startDate) + ' → ' + dt(c.endDate))}
                <div class="fc-title">Documents</div>
                ${(c.attachments || []).length ? c.attachments.map(a => `📎 ${e(a.name)}`).join('') : '<span class="fc-muted">None</span>'}
                <div class="fc-title">History</div>
                <div class="fc-tl">
                    ${(c.events || []).map(x => `
                        <div>
                            <b>${e(ACTION_TEXT[x.action] || x.action)}</b>
                            <small>${e(x.actorName || '—')} · ${dt(x.createdAt)}</small>
                            ${x.note ? `<div class="fc-note">${e(x.note)}</div>` : ''}
                        </div>`).join('')}
                </div>`;
            $('fcViewModal').classList.add('show');
        } catch (err) { toast('Failed', err.message, 'error'); }
    }

    async function proceed(contractId, orderId) {
        const ok = await confirmAsk(`Mkataba umeidhinishwa. Achilia oda ${orderId} irudi kwa Sales ili wajipange kwa delivery?`, 'Release Order to Sales');
        if (!ok) return false;
        try {
            await API.put('/orders/' + encodeURIComponent(orderId) + '/release-postpaid', {});
            try { sessionStorage.removeItem(`order_cache_${orderId}`); } catch (_) { }
            toast('✅ Released to Sales', `Oda ${orderId} imetumwa Sales kwa ajili ya delivery na iko kwenye Post-paid Follow-up.`);
            if (typeof loadFinanceDashboard === 'function') loadFinanceDashboard();
            await load();
            return true;
        } catch (err) { toast('Failed', err.message, 'error'); return false; }
    }

    // ------------------------------------------------------------
    // 4) SETUP PAYMENT DIALOG
    // ------------------------------------------------------------
    const SETUP = { state: null, info: null, files: [], orderId: null };
    const IN_PROGRESS = ['pending-review', 'in-review', 'pending-manager', 'pending-ceo'];

    function setSaveLabel(html) {
        const btn = document.querySelector('#setupPaymentModal [onclick*="confirmSetupPayment"]');
        if (!btn) return;
        if (!btn.dataset.orig) btn.dataset.orig = btn.innerHTML;
        btn.innerHTML = html || btn.dataset.orig;
    }

    function formHtml(order, existing, expired) {
        return `
            <h4>📑 Mkataba wa Post-paid</h4>
            <div class="fcs-sub">${expired ? 'Mkataba wa awali umeisha muda — pakia mpya. ' : ''}Pakia mkataba na maelezo yake kwenda kwa Legal → Manager → CEO.</div>
            ${existing ? `
                <div class="fcs-card use">
                    ✔ ${e(order.customerName)} tayari ana mkataba ulioidhinishwa ${e(existing.contractId)}.
                    <button class="fc-btn go" type="button" onclick="fcsUseExisting(${existing.id})">Tumia mkataba huu</button>
                </div>` : ''}
            <label>Aina ya mkataba *</label>
            <select id="fcsType">
                <option>Post-paid Supply Agreement</option>
                <option>Customer Supply Contract</option>
                <option>Service Agreement</option>
                <option>Distribution / Agency Agreement</option>
            </select>
            <div class="fc-g2">
                <div><label>Credit limit (TSh) *</label><input type="number" id="fcsCredit"></div>
                <div><label>Siku za kulipa baada ya delivery *</label><input type="number" id="fcsTerms"></div>
            </div>
            <div class="fc-g2">
                <div><label>Mwanzo</label><input type="date" id="fcsStart"></div>
                <div><label>Mwisho</label><input type="date" id="fcsEnd"></div>
            </div>
            <label>Masharti / maelezo</label><textarea id="fcsDetails"></textarea>
            <label>Pakia mkataba * (PDF, Word au picha)</label>
            <div class="fcs-drop">
                <input type="file" id="fcsFiles" accept=".pdf,.doc,.docx,image/*" multiple onchange="fcsPick(event)">
                <div id="fcsFileList" style="margin-top:6px;"></div>
            </div>`;
    }

    async function loadSetupBox() {
        const box = $('fcSetupBox'); if (!box) return;
        const type = $('setupPaymentType')?.value;
        if (type !== 'postpaid') { box.style.display = 'none'; box.innerHTML = ''; SETUP.state = null; setSaveLabel(null); return; }
        
        const orderId = (typeof currentSetupOrderId !== 'undefined') ? currentSetupOrderId : null;
        if (!orderId) return;

        SETUP.orderId = orderId; SETUP.files = []; SETUP.state = null;
        box.style.display = 'block'; box.innerHTML = '⏳ Inakagua mkataba…';

        try {
            const info = await API.get('/contracts/by-order/' + encodeURIComponent(orderId));
            if ($('setupPaymentType').value !== 'postpaid') return;
            SETUP.info = info;
            const c = info.contract;

            if (info.canProceed) {
                SETUP.state = 'approved';
                box.innerHTML = `<div class="fcs-card ok">✅ <b>Mkataba ${e(c.contractId)} umeidhinishwa na CEO.</b><br>Bonyeza <b>Release to Sales</b> ili oda iende kwa Sales kwa ajili ya delivery.</div>`;
                setSaveLabel('✅ Release to Sales'); return;
            }

            if (c && !c.isExpired && IN_PROGRESS.includes(c.status)) {
                SETUP.state = 'progress';
                box.innerHTML = `<div class="fcs-card wait">⏳ <b>Mkataba ${e(c.contractId)}</b> uko kwa <b>${e((STATUS[c.status] || [c.status])[2])}</b>. Subiri kuidhinishwa.</div>`;
                setSaveLabel('OK'); return;
            }

            if (c && ['changes-requested', 'rejected'].includes(c.status)) {
                SETUP.state = 'returned';
                box.innerHTML = `<div class="fcs-card bad">↩️ <b>Mkataba unahitaji marekebisho</b> (${e(c.contractId)}): ${e(c.returnReason || '—')}</div>`;
                setSaveLabel('🖋️ Edit & resubmit'); return;
            }

            SETUP.state = 'form';
            const cust = (info.order.customerName || '').trim();
            let existing = null;
            if (cust) {
                const usable = (await API.get('/contracts/usable?party=' + encodeURIComponent(cust))) || [];
                existing = usable.find(u => u.party.trim().toLowerCase() === cust.toLowerCase()) || null;
            }
            box.innerHTML = formHtml(info.order, existing, !!(c && c.isExpired));
            setSaveLabel('📤 Send contract to Legal');
        } catch (err) { SETUP.state = null; SETUP.lastError = err.message; box.innerHTML = `<div class="fcs-info err">⚠ ${e(err.message)}<br><small>Bonyeza kitufe tena kujaribu upya.</small></div>`; setSaveLabel('🔄 Jaribu tena'); }
    }

    function setupPick(ev) {
        const files = [...ev.target.files]; SETUP.files = []; $('fcsFileList').innerHTML = '';
        files.forEach(f => {
            if (f.size > 5 * 1024 * 1024) return toast('Too large', `${f.name} > 5MB`, 'warning');
            const r = new FileReader();
            r.onload = (x) => {
                SETUP.files.push({ name: f.name, type: f.type, size: f.size, data: x.target.result });
                $('fcsFileList').innerHTML += `<span class="fc-file">📎 ${e(f.name)}</span>`;
            };
            r.readAsDataURL(f);
        });
    }

    function showSetupErr(msg) {
        const box = $('fcSetupBox'); if (!box) return;
        let el = $('fcsErr');
        if (!el) { el = document.createElement('div'); el.id = 'fcsErr'; el.className = 'fcs-card bad'; el.style.marginTop = '10px'; box.appendChild(el); }
        el.textContent = '⚠ ' + msg;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    async function submitSetupContract() {
        $('fcsErr')?.remove();
        const fail = (title, msg) => { toast(title, msg, 'warning'); showSetupErr(msg); };
        if (!SETUP.info || !SETUP.info.order) return fail('Error', 'Taarifa za oda hazijapakiwa. Funga na ufungue Setup tena.');
        const o = SETUP.info.order;
        const credit = $('fcsCredit').value, terms = $('fcsTerms').value, s = $('fcsStart').value, en = $('fcsEnd').value;
        if (!credit || Number(credit) < Number(o.totalAmount)) return fail('Invalid', 'Credit limit iwe ≥ jumla ya oda.');
        if (!terms || Number(terms) <= 0) return fail('Required', 'Weka siku za kulipa.');
        if (!SETUP.files.length) return fail('Required', 'Pakia faili la mkataba.');

        const btn = document.querySelector('#setupPaymentModal [onclick*="confirmSetupPayment"]');
        const origHtml = btn ? btn.innerHTML : '';
        if (btn) {
            if (btn.disabled) return;
            btn.disabled = true;
            btn.innerHTML = '⏳ Inatuma kwa Mwanasheria...';
        }

        try {
            await API.post('/contracts', {
                orderId: SETUP.orderId, type: $('fcsType').value, category: 'postpaid',
                party: o.customerName, value: o.totalAmount, creditLimit: credit, paymentTermsDays: terms,
                startDate: s || null, endDate: en || null, details: $('fcsDetails').value.trim(), attachments: SETUP.files
            });
            try { sessionStorage.removeItem(`order_cache_${SETUP.orderId}`); } catch (_) {}
            closeModal('setupPaymentModal');
            toast('✅ Mkataba umetumwa', 'Umeenda kwa Legal. Oda sasa iko kwenye Post-paid Contracts.');
            await load();
            if (typeof loadFinanceDashboard === 'function') await loadFinanceDashboard();
        } catch (err) {
            toast('Failed', err.message, 'error');
            showSetupErr(err.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }
    }

    async function useExisting(contractId) {
        try {
            await API.put(`/contracts/${contractId}/attach-order`, { orderId: SETUP.orderId });
            toast('✅ Imeunganishwa', 'Mkataba uliopo umeunganishwa.');
            await loadSetupBox();
        } catch (err) { toast('Failed', err.message, 'error'); }
    }

    function hook() {
        if (typeof window.switchTab === 'function' && !window.switchTab.__fc) {
            const orig = window.switchTab;
            window.switchTab = function (tabId, ev) {
                const r = orig.apply(this, arguments);
                if (tabId === 'tab-contracts' || tabId === 'tab-postpaid-followup') load();
                return r;
            };
            window.switchTab.__fc = true;
        }

        if (typeof window.togglePaymentFields === 'function' && !window.togglePaymentFields.__fc) {
            const orig = window.togglePaymentFields;
            window.togglePaymentFields = function () {
                const r = orig.apply(this, arguments);
                loadSetupBox();
                return r;
            };
            window.togglePaymentFields.__fc = true;
        }

        const prevConfirm = window.confirmSetupPayment;
        if (!prevConfirm || !prevConfirm.__fc) {
            window.confirmSetupPayment = async function () {
                const payType = $('setupPaymentType')?.value || 'prepaid';

                // 1. POSTPAID -> Tuma mkataba kwa Mwanasheria
                if (payType === 'postpaid') {
                    if (!SETUP.state || SETUP.orderId !== ((typeof currentSetupOrderId !== 'undefined') ? currentSetupOrderId : SETUP.orderId)) await loadSetupBox();
                    const c = SETUP.info?.contract;
                    switch (SETUP.state) {
                        case 'approved': {
                            const done = await proceed(c.id, SETUP.orderId);
                            if (done) closeModal('setupPaymentModal');
                            break;
                        }
                        case 'form':
                            await submitSetupContract();
                            break;
                        case 'progress':
                            closeModal('setupPaymentModal');
                            if (typeof switchTab === 'function') switchTab('tab-contracts');
                            break;
                        case 'returned':
                            closeModal('setupPaymentModal');
                            edit(c.id);
                            break;
                        default:
                            toast('Imeshindwa kupakia mkataba', SETUP.lastError || 'Jaribu tena baada ya sekunde chache.', 'error');
                    }
                    return;
                }

                // 2. PREPAID -> Hifadhi Setup Payment (Cash / Bank / Mobile)
                const paymentMethod = $('setupPaymentMethod')?.value || '';
                const paymentAccountId = $('setupPaymentAccount')?.value || '';
                const paymentInstructions = $('setupPaymentInstructions')?.value.trim() || null;
                const paymentDeadline = $('setupPaymentDeadline')?.value || null;
                const orderId = (typeof currentSetupOrderId !== 'undefined') ? currentSetupOrderId : SETUP.orderId;

                if (!orderId) return toast('Error', 'Order ID haikupatikana.', 'error');
                if (!paymentMethod) return toast('Required', 'Chagua njia ya malipo (Cash, Bank Transfer, au Mobile Money).', 'warning');
                if (paymentMethod !== 'cash' && !paymentAccountId) {
                    return toast('Required', 'Chagua Collection Account.', 'warning');
                }

                const btn = document.querySelector('#setupPaymentModal [onclick*="confirmSetupPayment"]');
                const origHtml = btn ? btn.innerHTML : '';
                if (btn) {
                    if (btn.disabled) return;
                    btn.disabled = true;
                    btn.innerHTML = '⏳ Inahifadhi...';
                }

                const isCash = paymentMethod === 'cash';
                try {
                    await API.setupPayment(orderId, {
                        paymentType: 'prepaid',
                        paymentMethod,
                        paymentAccountId: (!isCash && paymentAccountId) ? parseInt(paymentAccountId, 10) : null,
                        paymentInstructions: isCash ? null : paymentInstructions,
                        paymentDeadline: isCash ? null : paymentDeadline
                    });

                    closeModal('setupPaymentModal');
                    try { sessionStorage.removeItem(`order_cache_${orderId}`); } catch (_) {}
                    if (typeof loadFinanceDashboard === 'function') await loadFinanceDashboard();

                    if (isCash) {
                        toast('💵 Cash Payment', 'Thibitisha malipo ya Cash na upakie risiti.', 'info');
                        if (typeof openVerifyPaymentModal === 'function') openVerifyPaymentModal(orderId);
                    } else {
                        toast('✅ Setup Complete', 'Maelezo ya malipo yametumwa kwa mteja.', 'success');
                    }
                } catch (err) {
                    toast('Failed', err.message, 'error');
                } finally {
                    if (btn) {
                        btn.disabled = false;
                        btn.innerHTML = origHtml;
                    }
                }
            };
            window.confirmSetupPayment.__fc = true;
        }
    }

    window.fcLoad = () => load();
    window.fcFilter = (k) => { FC.filter = k; render(); };
    window.fcDebtFilter = (k) => { FC.debtFilter = k; renderDebtFollowup(); };
    window.fcView = view; window.fcEdit = edit; window.fcCancel = cancel; window.fcSave = save;
    window.fcPickFiles = pickFiles; window.fcProceed = (id, oid) => proceed(id, oid);
    window.fcsPick = setupPick; window.fcsUseExisting = useExisting;

    function start() {
        inject();
        hook();
        // Hakikisha hook inabaki hai hata kama finance.js ilipakiwa baadaye
        setTimeout(hook, 500);
        setInterval(hook, 3000); // hook ni idempotent — inarudisha ikiwa script nyingine imeibatilisha
        load(true);
        setInterval(() => load(true), 120000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();