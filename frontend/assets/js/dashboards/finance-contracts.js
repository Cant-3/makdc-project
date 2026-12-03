// ================================================================
// MAK DC INVESTMENT — FINANCE: POST-PAID CONTRACTS
// Moduli huru. Pakia BAADA ya finance.js:
//   <script src="assets/js/dashboards/finance.js"></script>
//   <script src="assets/js/dashboards/finance-contracts.js"></script>
// Inajiweka yenyewe: menu "Post-paid Contracts", tab, modals,
// na kwenye Setup Payment → Postpaid inaongeza sehemu ya kupakia mkataba (→ Legal → Manager → CEO).
// ================================================================
(function () {
    'use strict';

    const FC = { all: [], filter: 'action', files: [], editing: null, orderId: null };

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
        ? cpConfirm({ title: title || 'Confirm', message }) : Promise.resolve(window.confirm(message)));

    // ------------------------------------------------------------
    // 1) UI INJECTION
    // ------------------------------------------------------------
    const CSS = `
    .fc-card{background:#fff;border-radius:16px;padding:20px 22px;box-shadow:0 4px 18px rgba(0,0,0,.06)}
    .fc-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:14px}
    .fc-head h2{font-size:20px;margin:0 0 2px} .fc-head p{margin:0;color:#64748b;font-size:13px}
    .fc-steps{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 16px;font-size:11px;font-weight:700;color:#475569}
    .fc-steps span{background:#f1f5f9;border-radius:99px;padding:5px 12px} .fc-steps b{color:#94a3b8;align-self:center}
    .fc-toolbar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
    .fc-chip{border:1px solid #e2e8f0;background:#fff;border-radius:99px;padding:7px 15px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;color:#475569}
    .fc-chip.active{background:#0f766e;color:#fff;border-color:#0f766e} .fc-chip i{font-style:normal;background:#ef4444;color:#fff;border-radius:99px;padding:0 6px;margin-left:5px;font-size:10px}
    .fc-table{width:100%;border-collapse:collapse;font-size:13px} .fc-wrap{overflow-x:auto}
    .fc-table th{text-align:left;font-size:11px;text-transform:uppercase;color:#64748b;padding:10px;border-bottom:2px solid #f1f5f9}
    .fc-table td{padding:11px 10px;border-bottom:1px solid #f1f5f9;vertical-align:top}
    .fc-muted{color:#64748b;font-size:11px} .fc-empty{text-align:center;color:#64748b;padding:34px 10px}
    .fc-pill{display:inline-block;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:800;background:#e5e7eb;color:#4b5563;white-space:nowrap}
    .fc-pill.blue{background:#dbeafe;color:#1d4ed8}.fc-pill.purple{background:#ede9fe;color:#6d28d9}.fc-pill.teal{background:#ccfbf1;color:#0f766e}
    .fc-pill.indigo{background:#e0e7ff;color:#4338ca}.fc-pill.orange{background:#ffedd5;color:#c2410c}.fc-pill.red{background:#fee2e2;color:#b91c1c}.fc-pill.green{background:#dcfce7;color:#15803d}
    .fc-btn{border:none;border-radius:8px;padding:7px 13px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;margin:2px}
    .fc-btn.go{background:linear-gradient(135deg,#22c55e,#16a34a);color:#fff}.fc-btn.pri{background:#0f766e;color:#fff}.fc-btn.warn{background:#f59e0b;color:#fff}
    .fc-btn.line{background:#fff;border:1px solid #cbd5e1;color:#334155}.fc-btn.red{background:#ef4444;color:#fff}.fc-btn:disabled{opacity:.6;cursor:wait}
    .fc-modal .modal-box{max-width:760px}
    .fc-form label{display:block;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:#334155;margin:12px 0 5px}
    .fc-form input,.fc-form select,.fc-form textarea{width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:13px;box-sizing:border-box;background:#fff}
    .fc-form textarea{min-height:90px;resize:vertical}
    .fc-g2{display:grid;grid-template-columns:1fr 1fr;gap:12px}.fc-g3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
    @media(max-width:640px){.fc-g2,.fc-g3{grid-template-columns:1fr}}
    .fc-order{background:rgba(15,118,110,.07);border-left:4px solid #0f766e;border-radius:10px;padding:12px 16px;font-size:13px}
    .fc-alert{background:#fff7ed;border:1px solid #fdba74;color:#9a3412;border-radius:10px;padding:10px 12px;font-size:13px;margin-bottom:12px}
    .fc-note{background:#f1f5f9;border-radius:8px;padding:8px 11px;font-size:12px;margin-top:4px;white-space:pre-wrap}
    .fc-file{display:inline-block;background:#ecfeff;color:#0f766e;border-radius:8px;padding:5px 11px;font-size:12px;font-weight:700;margin:3px 4px 0 0;text-decoration:none}
    .fc-row{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:13px}.fc-row span:first-child{color:#64748b}.fc-row span:last-child{font-weight:700;text-align:right}
    .fc-title{font-size:12px;font-weight:800;text-transform:uppercase;color:#0f766e;margin:16px 0 6px}
    .fc-tl{border-left:2px solid #e2e8f0;margin-left:5px;padding-left:14px}.fc-tl div{margin-bottom:11px;font-size:12.5px}.fc-tl small{color:#64748b;display:block}
    #fcSetupBox{display:none;margin-bottom:16px;border:1.5px solid #c7d2fe;background:#f5f7ff;border-radius:12px;padding:16px}
    #fcSetupBox h4{margin:0 0 4px;font-size:13px;color:#3730a3}
    #fcSetupBox .fcs-sub{font-size:12px;color:#475569;margin-bottom:10px}
    #fcSetupBox label{display:block;font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;color:#334155;margin:10px 0 4px}
    #fcSetupBox input,#fcSetupBox select,#fcSetupBox textarea{width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:13px;box-sizing:border-box;background:#fff}
    #fcSetupBox textarea{min-height:70px;resize:vertical}
    .fcs-info{font-size:13px;color:#334155}.fcs-info.err{color:#b91c1c}
    .fcs-card{border-radius:10px;padding:12px 14px;font-size:13px;margin-bottom:6px}
    .fcs-card.ok{background:#ecfdf5;border:1px solid #86efac;color:#166534}.fcs-card.wait{background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a}
    .fcs-card.bad{background:#fff7ed;border:1px solid #fdba74;color:#9a3412}.fcs-card.use{background:#fff;border:1px dashed #6366f1;color:#3730a3;margin-bottom:12px}
    .fcs-drop{border:2px dashed #94a3b8;border-radius:10px;padding:14px;text-align:center;background:#fff}`;

    function inject() {
        if ($('fcTab')) return;
        const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

        // sidebar (baada ya Dashboard)
        const firstGroup = document.querySelector('.sidebar-nav .sidebar-nav-group');
        if (firstGroup) {
            const g = document.createElement('div');
            g.className = 'sidebar-nav-group';
            g.innerHTML = `<a class="sidebar-nav-parent" onclick="switchTab('tab-contracts', event)" data-tooltip="Post-paid Contracts">
                <span>📑</span><span class="nav-text">Post-paid Contracts</span>
                <span class="sub-count" id="fcNavBadge" style="display:none;margin-left:auto;">0</span></a>`;
            firstGroup.after(g);
        }

        // tab
        const host = $('tab-dashboard')?.parentElement || document.querySelector('.dashboard-content') || document.body;
        const tab = document.createElement('div');
        tab.className = 'tab-content'; tab.id = 'tab-contracts';
        tab.innerHTML = `<div class="fc-card" id="fcTab">
            <div class="fc-head"><div><h2>📑 Post-paid Contracts</h2>
                <p>Order ya post-paid inahitaji mkataba uliopitishwa na Legal, Manager na CEO kabla ya kuendelea.</p></div>
                <button class="fc-btn line" onclick="fcLoad()">🔄 Refresh</button></div>
            <div class="fc-steps"><span>1 · Finance anaandaa</span><b>›</b><span>2 · Lawyer</span><b>›</b><span>3 · Manager</span><b>›</b><span>4 · CEO</span><b>›</b><span>5 · Finance anaendelea</span><b>›</b><span>6 · Sales anajulishwa</span></div>
            <div class="fc-toolbar" id="fcChips"></div>
            <div id="fcList"><div class="fc-empty">⏳ Loading…</div></div></div>`;
        host.appendChild(tab);

        // modals
        const m = document.createElement('div');
        m.innerHTML = `
        <div class="modal-overlay fc-modal" id="fcFormModal" style="z-index:10001;"><div class="modal-box fc-form">
            <div class="modal-header"><h3 id="fcFormTitle">📑 Contract</h3><button class="modal-close" onclick="closeModal('fcFormModal')">✕</button></div>
            <div class="modal-body">
                <div class="fc-order" id="fcOrderBox"></div>
                <div id="fcReturnAlert"></div>
                <div class="fc-g2">
                    <div><label>Contract type *</label><select id="fcType">
                        <option>Post-paid Supply Agreement</option><option>Customer Supply Contract</option>
                        <option>Service Agreement</option><option>Distribution / Agency Agreement</option></select></div>
                    <div><label>Customer / party *</label><input id="fcParty"></div>
                </div>
                <div class="fc-g2"><div><label>Phone</label><input id="fcPhone"></div><div><label>Email</label><input id="fcEmail"></div></div>
                <div class="fc-g3">
                    <div><label>Contract value (TSh)</label><input type="number" id="fcValue" min="0"></div>
                    <div><label>Credit limit (TSh) *</label><input type="number" id="fcCredit" min="0"></div>
                    <div><label>Payment terms (days) *</label><input type="number" id="fcTerms" min="1"></div>
                </div>
                <div class="fc-g2"><div><label>Start date</label><input type="date" id="fcStart"></div><div><label>End date</label><input type="date" id="fcEnd"></div></div>
                <label>Terms / details</label><textarea id="fcDetails" placeholder="Delivery arrangements, penalties for late payment, guarantees…"></textarea>
                <label>Contract documents (PDF, Word, image — max 5 files, 5 MB each)</label>
                <input type="file" id="fcFiles" multiple accept=".pdf,.doc,.docx,image/*" onchange="fcPickFiles(event)">
                <div id="fcFileList"></div>
                <div id="fcResubmitBox" style="display:none;"><label>What did you change? * <span style="text-transform:none;font-weight:500;">(Legal will see this)</span></label>
                    <input id="fcResubmitNote" placeholder="e.g. Added 2% monthly penalty and bank guarantee clause"></div>
                <div id="fcFormMsg" style="font-size:12px;margin-top:10px;"></div>
            </div>
            <div class="modal-footer">
                <button class="fc-btn line" onclick="closeModal('fcFormModal')">Cancel</button>
                <button class="fc-btn pri" id="fcSaveBtn" onclick="fcSave(false)">💾 Save</button>
                <button class="fc-btn go" id="fcSendBtn" onclick="fcSave(true)">📤 Send to Legal</button>
            </div></div></div>

        <div class="modal-overlay fc-modal" id="fcViewModal" style="z-index:10001;"><div class="modal-box">
            <div class="modal-header"><h3 id="fcViewTitle">Contract</h3><button class="modal-close" onclick="closeModal('fcViewModal')">✕</button></div>
            <div class="modal-body" id="fcViewBody"></div>
            <div class="modal-footer"><button class="fc-btn line" onclick="closeModal('fcViewModal')">Close</button></div></div></div>`;
        document.body.appendChild(m);

        // kisanduku cha mkataba ndani ya Setup Payment modal (kinaonekana ukichagua Postpaid)
        const typeSel = $('setupPaymentType');
        if (typeSel && !$('fcSetupBox')) {
            const box = document.createElement('div'); box.id = 'fcSetupBox';
            typeSel.closest('div').after(box);
        }
    }

    // ------------------------------------------------------------
    // 2) LIST
    // ------------------------------------------------------------
    const needsAction = (c) => ['changes-requested', 'rejected'].includes(c.status)
        || (c.status === 'approved' && !c.isExpired && (c.orders || []).some(o => o.status === 'ready-for-finance'));

    async function load(silent) {
        try {
            FC.all = (await API.get('/contracts')) || [];
            updateBadge();
            if (!silent) render();
        } catch (err) { if (!silent) { const l = $('fcList'); if (l) l.innerHTML = `<div class="fc-empty">⚠ ${e(err.message)}</div>`; } }
    }
    function updateBadge() {
        const n = FC.all.filter(needsAction).length, b = $('fcNavBadge');
        if (b) { b.textContent = n; b.style.display = n ? '' : 'none'; }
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
        $('fcChips').innerHTML = [['action', `Action needed${nAct ? `<i>${nAct}</i>` : ''}`], ['progress', 'In approval'], ['approved', 'Approved'], ['all', 'All']]
            .map(([k, l]) => `<button class="fc-chip ${FC.filter === k ? 'active' : ''}" onclick="fcFilter('${k}')">${l}</button>`).join('');
        const rows = filtered();
        if (!rows.length) {
            $('fcList').innerHTML = `<div class="fc-empty">${FC.filter === 'action' ? '🎉 Hakuna kinachosubiri hatua yako.' : 'No contracts here.'}<br><small>Mkataba unaanzishwa kutoka <b>Setup Payment → Postpaid</b> kwenye oda.</small></div>`;
            return;
        }
        $('fcList').innerHTML = `<div class="fc-wrap"><table class="fc-table"><thead><tr>
            <th>Contract</th><th>Customer</th><th>Order</th><th>Credit / Terms</th><th>Status</th><th>Updated</th><th></th></tr></thead><tbody>
            ${rows.map(c => {
                const o = (c.orders || [])[0];
                const st = c.isExpired ? 'cancelled' : c.status;
                const withWho = (STATUS[c.status] || [])[2];
                const btns = [];
                if (c.status === 'approved' && !c.isExpired && o && o.status === 'ready-for-finance') btns.push(`<button class="fc-btn go" onclick="fcProceed(${c.id},'${e(o.orderId)}')">▶ Proceed</button>`);
                if (['changes-requested', 'rejected'].includes(c.status)) btns.push(`<button class="fc-btn warn" onclick="fcEdit(${c.id})">✏️ Edit &amp; resubmit</button>`);
                if (c.status === 'pending-review') btns.push(`<button class="fc-btn pri" onclick="fcEdit(${c.id})">✏️ Edit</button>`);
                if (['pending-review', 'changes-requested', 'rejected'].includes(c.status)) btns.push(`<button class="fc-btn red" onclick="fcCancel(${c.id})">Cancel</button>`);
                btns.push(`<button class="fc-btn line" onclick="fcView(${c.id})">👁 View</button>`);
                return `<tr><td><b>${e(c.contractId)}</b>${c.revision > 1 ? ` <span class="fc-pill purple">Rev ${c.revision}</span>` : ''}<br><span class="fc-muted">${e(c.type)}</span></td>
                    <td>${e(c.party)}</td>
                    <td>${o ? `<b>${e(o.orderId)}</b><br><span class="fc-muted">${money(o.totalAmount)}</span>` : '—'}</td>
                    <td>${money(c.creditLimit)}<br><span class="fc-muted">${c.paymentTermsDays ? c.paymentTermsDays + ' days' : '—'}</span></td>
                    <td>${c.isExpired ? '<span class="fc-pill gray">Expired</span>' : pill(c.status)}${withWho && withWho !== '—' ? `<br><span class="fc-muted">Ball with: ${e(withWho)}</span>` : ''}
                        ${['changes-requested', 'rejected'].includes(c.status) && c.returnReason ? `<div class="fc-note">${e(c.returnReason)}</div>` : ''}</td>
                    <td>${dt(c.updatedAt)}</td><td style="text-align:right;white-space:nowrap;">${btns.join('')}</td></tr>`;
            }).join('')}</tbody></table></div>`;
    }

    // ------------------------------------------------------------
    // 3) CREATE / EDIT / RESUBMIT / CANCEL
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

    async function openRequest(orderId) {
        FC.editing = null; FC.orderId = orderId; FC.files = [];
        $('fcFiles').value = ''; $('fcFileList').innerHTML = ''; $('fcFormMsg').textContent = '';
        $('fcReturnAlert').innerHTML = ''; $('fcResubmitBox').style.display = 'none';
        $('fcFormTitle').textContent = '📑 Prepare post-paid contract';
        $('fcSaveBtn').style.display = 'none'; $('fcSendBtn').style.display = ''; $('fcSendBtn').textContent = '📤 Send to Legal';
        $('fcOrderBox').innerHTML = '⏳ Loading order…';
        $('fcFormModal').classList.add('show');
        try {
            const o = await API.getOrder(orderId);
            $('fcOrderBox').innerHTML = `<b>Order ${e(o.orderId)}</b> · ${e(o.customerName || '—')} · ${e(o.phone || '—')}<br>Total: <b>${money(o.totalAmount)}</b>`;
            fillForm({ party: o.customerName, customerPhone: o.phone, customerEmail: o.email, value: o.totalAmount, creditLimit: o.totalAmount });
        } catch (err) { $('fcOrderBox').textContent = '⚠ ' + err.message; }
    }

    async function edit(id) {
        try {
            const c = await API.get(`/contracts/${id}`);
            FC.editing = c; FC.orderId = (c.orders || [])[0]?.orderId || null; FC.files = [];
            const returned = ['changes-requested', 'rejected'].includes(c.status);
            $('fcFiles').value = ''; $('fcFormMsg').textContent = '';
            $('fcFileList').innerHTML = (c.attachments || []).map(a => `<span class="fc-file">📎 ${e(a.name)}</span>`).join('')
                + ((c.attachments || []).length ? '<div class="fc-muted">Choose new files only if you want to replace these.</div>' : '');
            $('fcFormTitle').textContent = `✏️ Edit ${c.contractId}${c.revision > 1 ? ' (Rev ' + c.revision + ')' : ''}`;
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
            r.onload = (x) => { FC.files.push({ name: f.name, type: f.type, size: f.size, data: x.target.result });
                $('fcFileList').innerHTML += `<span class="fc-file">📎 ${e(f.name)}</span>`; };
            r.readAsDataURL(f);
        });
    }

    function collect() {
        const n = (id) => $(id).value === '' ? null : $(id).value;
        return {
            type: $('fcType').value, category: 'postpaid', party: $('fcParty').value.trim(),
            customerPhone: $('fcPhone').value.trim(), customerEmail: $('fcEmail').value.trim(),
            value: n('fcValue'), creditLimit: n('fcCredit'), paymentTermsDays: n('fcTerms'),
            startDate: $('fcStart').value || null, endDate: $('fcEnd').value || null, details: $('fcDetails').value.trim()
        };
    }

    async function save(send) {
        const d = collect();
        if (!d.party) return setMsg('⚠ Customer name is required');
        if (!d.creditLimit || Number(d.creditLimit) <= 0) return setMsg('⚠ Credit limit is required');
        if (!d.paymentTermsDays) return setMsg('⚠ Payment terms (days) are required');
        if (d.startDate && d.endDate && d.endDate < d.startDate) return setMsg('⚠ End date must be after start date');
        const returned = FC.editing && ['changes-requested', 'rejected'].includes(FC.editing.status);
        const note = $('fcResubmitNote').value.trim();
        if (send && returned && note.length < 5) return setMsg('⚠ Eleza ulichobadilisha (at least 5 characters)');
        if (FC.files.length) d.attachments = FC.files;

        const btns = [$('fcSaveBtn'), $('fcSendBtn')]; btns.forEach(b => b.disabled = true); setMsg('⏳ Saving…', true);
        try {
            if (!FC.editing) {
                d.orderId = FC.orderId;
                await API.post('/contracts', d);
                toast('✅ Sent to Legal', 'Contract imetumwa kwa mwanasheria kwa uchambuzi.');
            } else {
                await API.put(`/contracts/${FC.editing.id}`, d);
                if (send && returned) {
                    await API.put(`/contracts/${FC.editing.id}/resubmit`, { note });
                    toast('🔁 Resubmitted', 'Contract imetumwa upya kwa Legal.');
                } else toast('💾 Saved', 'Changes saved.');
            }
            closeModal('fcFormModal');
            await load(); switchTab('tab-contracts');
        } catch (err) { setMsg('⚠ ' + err.message); }
        finally { btns.forEach(b => b.disabled = false); }
    }

    async function cancel(id) {
        if (!(await confirmAsk('Cancel this contract request? The order will return to normal Setup Payment (you can choose prepaid or prepare a new contract).', 'Cancel contract'))) return;
        try { await API.put(`/contracts/${id}/cancel`, {}); toast('Cancelled', 'Contract request cancelled.', 'info'); await load(); }
        catch (err) { toast('Failed', err.message, 'error'); }
    }

    // ------------------------------------------------------------
    // 4) VIEW
    // ------------------------------------------------------------
    async function view(id) {
        try {
            const c = await API.get(`/contracts/${id}`);
            const row = (l, v) => `<div class="fc-row"><span>${l}</span><span>${v}</span></div>`;
            const o = (c.orders || [])[0];
            const notes = [['⚖️ Legal comment', c.reviewNotes], ['Legal conditions', c.recommendation === 'approve-with-conditions' ? c.conditions : null],
                ['Manager notes', c.managerNotes], ['CEO notes', c.ceoNotes]].filter(x => x[1]);
            $('fcViewTitle').innerHTML = `📑 ${e(c.contractId)} ${pill(c.isExpired ? 'cancelled' : c.status)}`;
            $('fcViewBody').innerHTML = `
                ${['changes-requested', 'rejected'].includes(c.status) && c.returnReason ? `<div class="fc-alert">${c.status === 'rejected' ? '❌ Rejected' : '↩️ Changes requested'} by <b>${e(c.returnedBy || '—')}</b>:<br>${e(c.returnReason)}</div>` : ''}
                ${row('Customer', e(c.party))}${row('Type', e(c.type) + (c.revision > 1 ? ' · Rev ' + c.revision : ''))}
                ${row('Order', o ? `${e(o.orderId)} · ${money(o.totalAmount)}` : '—')}
                ${row('Contract value', money(c.value))}${row('Credit limit', money(c.creditLimit))}
                ${row('Payment terms', c.paymentTermsDays ? c.paymentTermsDays + ' days after delivery' : '—')}
                ${row('Validity', dt(c.startDate) + ' → ' + dt(c.endDate))}
                ${notes.map(n => `<div class="fc-title">${n[0]}</div><div class="fc-note">${e(n[1])}</div>`).join('')}
                <div class="fc-title">Documents</div>
                ${(c.attachments || []).length ? c.attachments.map(a => `<a class="fc-file" href="${e(a.data)}" download="${e(a.name)}">📎 ${e(a.name)}</a>`).join('') : '<span class="fc-muted">None</span>'}
                <div class="fc-title">History</div>
                <div class="fc-tl">${(c.events || []).map(x => `<div><b>${e(ACTION_TEXT[x.action] || x.action)}</b>
                    <small>${e(x.actorName || '—')}${x.actorRole ? ' (' + e(x.actorRole) + ')' : ''} · ${dt(x.createdAt)}</small>
                    ${x.note ? `<div class="fc-note">${e(x.note)}</div>` : ''}</div>`).join('')}</div>`;
            $('fcViewModal').classList.add('show');
        } catch (err) { toast('Failed', err.message, 'error'); }
    }

    // ------------------------------------------------------------
    // 5) PROCEED — kamilisha post-paid setup + mjulishe Sales
    // ------------------------------------------------------------
    async function proceed(contractId, orderId, contractCode, terms) {
        const ok = await confirmAsk(`Mkataba umeidhinishwa. Kamilisha setup ya POST-PAID kwa oda ${orderId} na umjulishe Sales kuwa oda iko tayari?`, 'Proceed with order');
        if (!ok) return false;
        try {
            await API.put('/orders/' + encodeURIComponent(orderId) + '/release-postpaid', {});
            try { sessionStorage.removeItem(`order_cache_${orderId}`); } catch (_) { }
            toast('✅ Order released', `Oda ${orderId} imeendelea. Sales amejulishwa.`);
            if (typeof loadFinanceDashboard === 'function') loadFinanceDashboard();
            await load();
            return true;
        } catch (err) { toast('Failed', err.message, 'error'); return false; }
    }
    async function proceedFromList(contractId, orderId) {
        const c = FC.all.find(x => x.id === contractId);
        return proceed(contractId, orderId, c?.contractId, c?.paymentTermsDays);
    }

    // ------------------------------------------------------------
    // 6) SETUP PAYMENT DIALOG — mkataba unapakiwa hapa hapa ukichagua Postpaid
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
        <div class="fcs-sub">${expired ? 'Mkataba wa awali umeisha muda — pakia mpya. ' : ''}Pakia mkataba na maelezo yake. Ukibonyeza <b>Send contract to Legal</b> utaenda kwa Legal → Manager → CEO, kisha utarudi kwako kuendelea na oda.</div>
        ${existing ? `<div class="fcs-card use">✔ <b>${e(order.customerName)}</b> tayari ana mkataba ulioidhinishwa <b>${e(existing.contractId)}</b> (hadi ${dt(existing.endDate)}, credit ${money(existing.creditLimit)}).
            <div style="margin-top:8px;"><button type="button" class="fc-btn pri" onclick="fcsUseExisting(${existing.id})">Tumia mkataba huu kwa oda hii</button></div></div>` : ''}
        <div class="fc-g2" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <div><label>Aina ya mkataba *</label><select id="fcsType">
                <option>Post-paid Supply Agreement</option><option>Customer Supply Contract</option>
                <option>Service Agreement</option><option>Distribution / Agency Agreement</option></select></div>
            <div><label>Credit limit (TSh) *</label><input type="number" id="fcsCredit" min="0" value="${order.totalAmount ? Number(order.totalAmount) : ''}"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;">
            <div><label>Siku za kulipa baada ya delivery *</label><input type="number" id="fcsTerms" min="1" placeholder="mf. 30"></div>
            <div><label>Mwanzo</label><input type="date" id="fcsStart"></div>
            <div><label>Mwisho</label><input type="date" id="fcsEnd"></div>
        </div>
        <label>Masharti / maelezo</label><textarea id="fcsDetails" placeholder="Adhabu ya kuchelewa kulipa, dhamana, ratiba ya delivery…"></textarea>
        <label>Pakia mkataba * <span style="text-transform:none;font-weight:500;">(PDF, Word au picha — hadi faili 5, kila moja 5 MB)</span></label>
        <div class="fcs-drop"><input type="file" id="fcsFiles" multiple accept=".pdf,.doc,.docx,image/*" onchange="fcsPick(event)"><div id="fcsFileList" style="margin-top:6px;"></div></div>`;
    }

    async function loadSetupBox() {
        const box = $('fcSetupBox'); if (!box) return;
        const type = $('setupPaymentType')?.value;
        if (type !== 'postpaid') { box.style.display = 'none'; box.innerHTML = ''; SETUP.state = null; setSaveLabel(null); return; }
        const orderId = (typeof currentSetupOrderId !== 'undefined') ? currentSetupOrderId : null;
        if (!orderId) return;
        SETUP.orderId = orderId; SETUP.files = []; SETUP.state = null;
        box.style.display = 'block'; box.innerHTML = '<div class="fcs-info">⏳ Inakagua mkataba wa oda hii…</div>';
        try {
            const info = await API.get('/contracts/by-order/' + encodeURIComponent(orderId));
            if ($('setupPaymentType').value !== 'postpaid') return;   // mtumiaji alibadilisha tena
            SETUP.info = info;
            const c = info.contract;
            if (info.canProceed) {
                SETUP.state = 'approved';
                box.innerHTML = `<div class="fcs-card ok">✅ <b>Mkataba ${e(c.contractId)} umeidhinishwa na CEO.</b><br>Credit limit ${money(c.creditLimit)} · siku ${c.paymentTermsDays || '—'} baada ya delivery · hadi ${dt(c.endDate)}.<br>Bonyeza <b>Complete &amp; release order</b> kuachilia oda — Sales atajulishwa.</div>`;
                setSaveLabel('✅ Complete &amp; release order'); return;
            }
            if (c && !c.isExpired && IN_PROGRESS.includes(c.status)) {
                SETUP.state = 'progress';
                box.innerHTML = `<div class="fcs-card wait">⏳ <b>Mkataba ${e(c.contractId)}</b> uko kwa <b>${e((STATUS[c.status] || [c.status])[2])}</b> (${e((STATUS[c.status] || [c.status])[0])}). Subiri kuidhinishwa — utajulishwa.</div>`;
                setSaveLabel('OK'); return;
            }
            if (c && ['changes-requested', 'rejected'].includes(c.status)) {
                SETUP.state = 'returned';
                box.innerHTML = `<div class="fcs-card bad">${c.status === 'rejected' ? '❌ <b>Mkataba umekataliwa</b>' : '↩️ <b>Mkataba unahitaji marekebisho</b>'} (${e(c.contractId)})<br>${e(c.returnedBy || '')}: ${e(c.returnReason || '—')}<br>Bonyeza <b>Edit &amp; resubmit</b> kurekebisha na kutuma upya.</div>`;
                setSaveLabel('✏️ Edit &amp; resubmit'); return;
            }
            // hakuna mkataba (au umeisha / umefutwa) -> fomu
            SETUP.state = 'form';
            const cust = (info.order.customerName || '').trim();
            let existing = null;
            if (cust) {
                const usable = (await API.get('/contracts/usable?party=' + encodeURIComponent(cust))) || [];
                existing = usable.find(u => u.party.trim().toLowerCase() === cust.toLowerCase()) || null;
            }
            if ($('setupPaymentType').value !== 'postpaid') return;
            box.innerHTML = formHtml(info.order, existing, !!(c && c.isExpired));
            setSaveLabel('📤 Send contract to Legal');
        } catch (err) { SETUP.state = null; box.innerHTML = `<div class="fcs-info err">⚠ ${e(err.message)}</div>`; }
    }

    function setupPick(ev) {
        const files = [...ev.target.files]; SETUP.files = []; $('fcsFileList').innerHTML = '';
        if (files.length > 5) { toast('Limit', 'Maximum 5 files', 'warning'); ev.target.value = ''; return; }
        files.forEach(f => {
            if (f.size > 5 * 1024 * 1024) { toast('Too large', `${f.name} is larger than 5 MB`, 'warning'); return; }
            const r = new FileReader();
            r.onload = (x) => { SETUP.files.push({ name: f.name, type: f.type, size: f.size, data: x.target.result });
                $('fcsFileList').innerHTML += `<span class="fc-file">📎 ${e(f.name)}</span>`; };
            r.readAsDataURL(f);
        });
    }

    async function submitSetupContract() {
        const o = SETUP.info.order;
        const credit = $('fcsCredit').value, terms = $('fcsTerms').value, s = $('fcsStart').value, en = $('fcsEnd').value;
        if (!credit || Number(credit) <= 0) return toast('Required', 'Weka credit limit.', 'warning');
        if (Number(credit) < Number(o.totalAmount)) return toast('Invalid', 'Credit limit haiwezi kuwa chini ya jumla ya oda.', 'warning');
        if (!terms || Number(terms) <= 0) return toast('Required', 'Weka siku za kulipa baada ya delivery.', 'warning');
        if (s && en && en < s) return toast('Invalid', 'Tarehe ya mwisho iwe baada ya ya mwanzo.', 'warning');
        if (!SETUP.files.length) return toast('Required', 'Pakia faili la mkataba (PDF, Word au picha).', 'warning');
        const btn = document.querySelector('#setupPaymentModal [onclick*="confirmSetupPayment"]'); if (btn) btn.disabled = true;
        try {
            await API.post('/contracts', {
                orderId: SETUP.orderId, type: $('fcsType').value, category: 'postpaid',
                party: o.customerName, value: o.totalAmount, creditLimit: credit, paymentTermsDays: terms,
                startDate: s || null, endDate: en || null, details: $('fcsDetails').value.trim(), attachments: SETUP.files
            });
            closeModal('setupPaymentModal');
            toast('✅ Mkataba umetumwa', 'Umeenda kwa Legal. Utajulishwa ukiidhinishwa na CEO.');
            await load();
        } catch (err) { toast('Failed', err.message, 'error'); }
        finally { if (btn) btn.disabled = false; }
    }

    async function useExisting(contractId) {
        try {
            await API.put(`/contracts/${contractId}/attach-order`, { orderId: SETUP.orderId });
            toast('✅ Imeunganishwa', 'Mkataba uliopo umeunganishwa na oda hii.');
            await loadSetupBox();
        } catch (err) { toast('Failed', err.message, 'error'); }
    }

    function hook() {
        if (typeof window.switchTab === 'function' && !window.switchTab.__fc) {
            const orig = window.switchTab;
            window.switchTab = function (tabId, ev) { const r = orig.apply(this, arguments); if (tabId === 'tab-contracts') load(); return r; };
            window.switchTab.__fc = true;
        }
        if (typeof window.togglePaymentFields === 'function' && !window.togglePaymentFields.__fc) {
            const orig = window.togglePaymentFields;
            window.togglePaymentFields = function () { const r = orig.apply(this, arguments); loadSetupBox(); return r; };
            window.togglePaymentFields.__fc = true;
        }
        if (typeof window.confirmSetupPayment === 'function' && !window.confirmSetupPayment.__fc) {
            const orig = window.confirmSetupPayment;
            window.confirmSetupPayment = async function () {
                if ($('setupPaymentType')?.value !== 'postpaid') return orig.apply(this, arguments);
                if (!SETUP.state) await loadSetupBox();
                const c = SETUP.info?.contract;
                switch (SETUP.state) {
                    case 'approved': { const done = await proceed(c.id, SETUP.orderId, c.contractId, c.paymentTermsDays); if (done) closeModal('setupPaymentModal'); break; }
                    case 'form': await submitSetupContract(); break;
                    case 'progress': closeModal('setupPaymentModal'); switchTab('tab-contracts'); break;
                    case 'returned': closeModal('setupPaymentModal'); edit(c.id); break;
                    default: toast('Subiri', 'Mfumo unakagua mkataba wa oda hii…', 'warning');
                }
            };
            window.confirmSetupPayment.__fc = true;
        }
    }

    // ------------------------------------------------------------
    // expose + start
    // ------------------------------------------------------------
    window.fcLoad = () => load();
    window.fcFilter = (k) => { FC.filter = k; render(); };
    window.fcView = view; window.fcEdit = edit; window.fcCancel = cancel; window.fcSave = save;
    window.fcPickFiles = pickFiles; window.fcProceed = proceedFromList; window.fcOpenRequest = openRequest;
    window.fcsPick = setupPick; window.fcsUseExisting = useExisting;

    function start() { inject(); hook(); load(true); setInterval(() => load(true), 120000); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();