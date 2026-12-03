// ================================================================
// MAK DC INVESTMENT — CONTRACT APPROVALS (Manager + CEO)
// Moduli MOJA kwa dashboards zote mbili. Inajijua yenyewe ni ukurasa gani.
//
//   manager-dashboard.html  →  baada ya manager.js
//   ceo-dashboard.html      →  baada ya ceo.js
//   <script src="assets/js/dashboards/contract-approvals.js"></script>
//
// Inajiweka yenyewe: menu "Contract Approvals" (na badge), tab, na modals.
// Manager: Verify → CEO | Return to Legal | Request changes | Reject
// CEO:     Approve     | Return to Legal | Request changes | Reject
// ================================================================
(function () {
    'use strict';

    const MODE = /ceo/i.test(location.pathname) ? 'ceo' : 'manager';
    const ME = MODE === 'ceo' ? 'pending-ceo' : 'pending-manager';
    const OTHERS = MODE === 'ceo' ? ['pending-review', 'in-review', 'pending-manager'] : ['pending-review', 'in-review', 'pending-ceo'];
    const TAB_ID = 'tab-contract-approvals';
    const CA = { all: [], filter: 'mine', current: null, reasonKind: null };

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
    const E = (v) => (typeof esc === 'function' ? esc(v) : String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])));
    const money = (v) => (v === null || v === undefined || v === '') ? '—' : 'TSh ' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
    const dt = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const days = (d) => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86400000));
    const toast = (m, t) => (typeof showToast === 'function' ? showToast(m, t || 'success') : console.log(m));
    const pill = (map, k, fallback) => { const m = map[k] || [fallback || k || '—', 'gray']; return `<span class="ca-pill ${m[1]}">${E(m[0])}</span>`; };

    // ------------------------------------------------------------ UI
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
    .ca-btn{border:none;border-radius:8px;padding:9px 15px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit;margin:2px}
    .ca-btn.go{background:linear-gradient(135deg,#22c55e,#16a34a);color:#fff}.ca-btn.pri{background:var(--primary,#0f172a);color:#fff}.ca-btn.warn{background:#f59e0b;color:#fff}
    .ca-btn.info{background:#2563eb;color:#fff}.ca-btn.red{background:#ef4444;color:#fff}.ca-btn.line{background:#fff;border:1px solid #cbd5e1;color:#334155}.ca-btn:disabled{opacity:.6;cursor:wait}
    .ca-two{display:grid;grid-template-columns:1fr 1fr;gap:24px}@media(max-width:860px){.ca-two{grid-template-columns:1fr}}
    .ca-row{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:13px}.ca-row span:first-child{color:#64748b}.ca-row span:last-child{font-weight:700;text-align:right}
    .ca-title{font-size:12px;font-weight:800;text-transform:uppercase;color:var(--primary,#0f172a);margin:16px 0 6px}
    .ca-note{background:#f1f5f9;border-radius:8px;padding:9px 12px;font-size:13px;white-space:pre-wrap;margin-top:4px}
    .ca-alert{border-radius:10px;padding:10px 13px;font-size:13px;margin-bottom:12px}.ca-alert.bad{background:#fef2f2;border:1px solid #fca5a5;color:#991b1b}
    .ca-alert.ok{background:#f0fdf4;border:1px solid #86efac;color:#166534}.ca-alert.warn{background:#fff7ed;border:1px solid #fdba74;color:#9a3412}
    .ca-file{display:inline-block;background:#ecfeff;color:#0f766e;border-radius:8px;padding:5px 11px;font-size:12px;font-weight:700;margin:3px 4px 0 0;text-decoration:none}
    .ca-ck{font-size:12.5px;padding:2px 0}.ca-ck.y{color:#15803d}.ca-ck.n{color:#b91c1c}
    .ca-tl{border-left:2px solid #e2e8f0;margin-left:5px;padding-left:14px}.ca-tl div{margin-bottom:11px;font-size:12.5px}.ca-tl small{color:#64748b;display:block}
    .ca-foot{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;margin-top:18px;padding-top:14px;border-top:1px solid #e2e8f0}
    .ca-modal textarea{width:100%;min-height:90px;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:13px;box-sizing:border-box;resize:vertical}`;

    function inject() {
        if ($(TAB_ID)) return;
        const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

        const nav = document.querySelector('.sidebar-nav');
        if (nav) {
            const a = document.createElement('a');
            a.href = '#'; a.setAttribute('data-tooltip', 'Contract Approvals');
            a.setAttribute('onclick', `switchTab('${TAB_ID}'); return false;`);
            a.innerHTML = `<span style="font-size:18px;">📑</span><span class="nav-text">Contract Approvals</span><span class="nav-num"></span>
                <span class="nav-badge" id="caNavBadge" style="display:none;">0</span>`;
            const first = nav.querySelector(':scope > a');
            first ? first.after(a) : nav.prepend(a);
        }

        const anchor = $('tab-overview') || $('tab1') || document.querySelector('.tab-content');
        const host = anchor ? anchor.parentElement : document.body;
        const tab = document.createElement('div');
        tab.className = 'tab-content'; tab.id = TAB_ID;
        tab.innerHTML = `<div class="ca-card">
            <div class="ca-head"><div><h2>📑 Contract Approvals</h2>
                <p>${MODE === 'ceo' ? 'Mikataba ya post-paid iliyopitiwa na Legal na kuhakikiwa na Manager — inasubiri idhini yako ya mwisho.'
                    : 'Mikataba ya post-paid iliyopitiwa na Legal — inasubiri uhakiki wako kabla ya kwenda kwa CEO.'}</p></div>
                <button class="ca-btn line" onclick="caLoad()">🔄 Refresh</button></div>
            <div class="ca-kpis" id="caKpis"></div>
            <div class="ca-toolbar" id="caChips"></div>
            <div id="caList"><div class="ca-empty">⏳ Loading…</div></div></div>`;
        host.appendChild(tab);

        const m = document.createElement('div');
        m.innerHTML = `
        <div class="modal-overlay ca-modal" id="caDetailModal" style="z-index:10001;"><div class="modal-box" style="max-width:1040px;">
            <div class="modal-header"><h3 id="caDetailTitle">Contract</h3><button class="modal-close" onclick="closeModal('caDetailModal')">✕</button></div>
            <div class="modal-body" id="caDetailBody"></div></div></div>
        <div class="modal-overlay ca-modal" id="caReasonModal" style="z-index:10002;"><div class="modal-box" style="max-width:480px;">
            <div class="modal-header"><h3 id="caReasonTitle">Reason</h3><button class="modal-close" onclick="closeModal('caReasonModal')">✕</button></div>
            <div class="modal-body"><p id="caReasonHelp" style="margin:0 0 8px;color:#64748b;"></p>
                <textarea id="caReasonText" placeholder="Andika sababu…"></textarea>
                <div id="caReasonMsg" style="color:#b91c1c;font-size:12px;margin-top:6px;"></div>
                <div class="ca-foot"><button class="ca-btn line" onclick="closeModal('caReasonModal')">Cancel</button>
                    <button class="ca-btn red" id="caReasonBtn" onclick="caConfirmReason()">Confirm</button></div></div></div></div>`;
        document.body.appendChild(m);
    }

    // ------------------------------------------------------------ LIST
    async function load(silent) {
        try {
            CA.all = (await API.get('/contracts')) || [];
            badge();
            if (!silent) render();
        } catch (err) { if (!silent && $('caList')) $('caList').innerHTML = `<div class="ca-empty">⚠ ${E(err.message)}</div>`; }
    }
    function badge() {
        const n = CA.all.filter(c => c.status === ME).length, b = $('caNavBadge');
        if (b) { b.textContent = n; b.style.display = n ? '' : 'none'; }
    }
    function rows() {
        const f = CA.filter;
        if (f === 'mine') return CA.all.filter(c => c.status === ME);
        if (f === 'progress') return CA.all.filter(c => OTHERS.includes(c.status));
        if (f === 'done') return CA.all.filter(c => ['approved', 'rejected', 'changes-requested', 'cancelled'].includes(c.status));
        return CA.all;
    }
    function render() {
        const mine = CA.all.filter(c => c.status === ME);
        const highRisk = mine.filter(c => c.riskLevel === 'high' || c.recommendation === 'not-recommended').length;
        const approved = CA.all.filter(c => c.status === 'approved' && !c.isExpired);
        $('caKpis').innerHTML = `
            <div class="ca-kpi me"><b>${mine.length}</b><span>Awaiting your decision</span></div>
            <div class="ca-kpi ${highRisk ? 'warn' : ''}"><b>${highRisk}</b><span>High risk / not recommended</span></div>
            <div class="ca-kpi"><b>${CA.all.filter(c => OTHERS.includes(c.status)).length}</b><span>Elsewhere in pipeline</span></div>
            <div class="ca-kpi ok"><b>${approved.length}</b><span>Active approved</span></div>`;
        $('caChips').innerHTML = [['mine', `Awaiting me${mine.length ? `<i>${mine.length}</i>` : ''}`], ['progress', 'In pipeline'], ['done', 'Decided'], ['all', 'All']]
            .map(([k, l]) => `<button class="ca-chip ${CA.filter === k ? 'active' : ''}" onclick="caFilter('${k}')">${l}</button>`).join('');
        const list = rows().sort((a, b) => new Date(a.updatedAt) - new Date(b.updatedAt));
        if (!list.length) { $('caList').innerHTML = `<div class="ca-empty">${CA.filter === 'mine' ? '🎉 Hakuna mkataba unaosubiri uamuzi wako.' : 'No contracts here.'}</div>`; return; }
        $('caList').innerHTML = `<div class="ca-wrap"><table class="ca-table"><thead><tr>
            <th>Contract</th><th>Customer / Order</th><th>Credit / Terms</th><th>Legal opinion</th><th>Status</th><th>Waiting</th><th></th></tr></thead><tbody>
            ${list.map(c => {
                const o = (c.orders || [])[0], mineRow = c.status === ME, d = days(c.updatedAt);
                return `<tr class="${mineRow ? 'mine' : ''}">
                    <td><b>${E(c.contractId)}</b>${c.revision > 1 ? ` <span class="ca-pill purple">Rev ${c.revision}</span>` : ''}<br><span class="ca-muted">${E(c.type)}</span></td>
                    <td>${E(c.party)}<br><span class="ca-muted">${o ? E(o.orderId) + ' · ' + money(o.totalAmount) : '—'}</span></td>
                    <td>${money(c.creditLimit)}<br><span class="ca-muted">${c.paymentTermsDays ? c.paymentTermsDays + ' days' : '—'}</span></td>
                    <td>${c.riskLevel ? pill(RISK, c.riskLevel) : '<span class="ca-muted">—</span>'}<br>${c.recommendation ? pill(REC, c.recommendation) : ''}</td>
                    <td>${pill(STATUS, c.isExpired ? 'cancelled' : c.status)}</td>
                    <td class="${mineRow && d >= 3 ? 'ca-late' : ''}">${['approved', 'rejected', 'cancelled'].includes(c.status) ? '—' : d + 'd'}</td>
                    <td style="text-align:right;white-space:nowrap;"><button class="ca-btn ${mineRow ? 'info' : 'line'}" onclick="caOpen(${c.id})">${mineRow ? '⚖️ Decide' : '👁 View'}</button></td></tr>`;
            }).join('')}</tbody></table></div>`;
    }

    // ------------------------------------------------------------ DETAIL
    const row = (l, v) => `<div class="ca-row"><span>${l}</span><span>${v}</span></div>`;

    async function open(id) {
        try {
            const c = await API.get(`/contracts/${id}`);
            CA.current = c;
            const o = (c.orders || [])[0];
            const mine = c.status === ME;
            const bad = c.recommendation === 'not-recommended' || c.riskLevel === 'high';
            const ck = c.checklist ? Object.entries(CHECKLIST).map(([k, l]) => `<div class="ca-ck ${c.checklist[k] ? 'y' : 'n'}">${c.checklist[k] ? '✔' : '✖'} ${E(l)}</div>`).join('') : '';
            const opinion = (c.legalAnalysis || c.riskLevel) ? `
                <div class="ca-title">⚖️ Legal opinion</div>
                ${bad ? `<div class="ca-alert bad">⚠ Legal ${c.recommendation === 'not-recommended' ? '<b>does not recommend</b> approval' : 'rated this contract <b>high risk</b>'}. Soma uchambuzi kabla ya kuamua.</div>` : ''}
                ${row('Risk', c.riskLevel ? pill(RISK, c.riskLevel) : '—')}${row('Recommendation', c.recommendation ? pill(REC, c.recommendation) : '—')}
                ${c.reviewNotes ? `<div class="ca-note"><b>Summary:</b> ${E(c.reviewNotes)}</div>` : ''}
                <div class="ca-note">${E(c.legalAnalysis || '—')}</div>
                ${c.conditions ? `<div class="ca-title">Conditions</div><div class="ca-note">${E(c.conditions)}</div>` : ''}
                ${ck ? `<div class="ca-title">Checklist</div>${ck}` : ''}` : '';
            const mgr = c.managerNotes && c.status !== 'in-review' ? `<div class="ca-title">Manager notes</div><div class="ca-note">${E(c.managerNotes)}</div>` : '';
            const hist = `<div class="ca-tl">${(c.events || []).map(x => `<div><b>${E(ACTION[x.action] || x.action)}</b>
                <small>${E(x.actorName || '—')}${x.actorRole ? ' (' + E(x.actorRole) + ')' : ''} · ${dt(x.createdAt)}</small>
                ${x.note ? `<div class="ca-note">${E(x.note)}</div>` : ''}</div>`).join('')}</div>`;
            const files = (c.attachments || []).length
                ? c.attachments.map(a => `<a class="ca-file" href="${E(a.data)}" download="${E(a.name)}">📎 ${E(a.name)}</a>`).join('') : '<span class="ca-muted">None</span>';

            $('caDetailTitle').innerHTML = `📑 ${E(c.contractId)} — ${E(c.party)} ${pill(STATUS, c.status)}`;
            $('caDetailBody').innerHTML = `<div class="ca-two"><div>
                ${row('Customer', E(c.party))}${row('Type', E(c.type) + (c.revision > 1 ? ' · Rev ' + c.revision : ''))}
                ${row('Order', o ? `${E(o.orderId)} · ${money(o.totalAmount)}` : '—')}
                ${row('Contract value', money(c.value))}${row('Credit limit', money(c.creditLimit))}
                ${row('Payment terms', c.paymentTermsDays ? c.paymentTermsDays + ' days after delivery' : '—')}
                ${row('Validity', dt(c.startDate) + ' → ' + dt(c.endDate))}
                ${row('Prepared by (Finance)', E(c.requestedByName || '—') + ' · ' + dt(c.requestedAt))}
                <div class="ca-title">Terms / details</div><div class="ca-note">${E(c.details || 'No details provided.')}</div>
                <div class="ca-title">Contract documents</div>${files}
                <div class="ca-title">History</div>${hist}</div>
                <div>${opinion}${mgr}${mine ? `
                    <div class="ca-title">Your notes <span class="ca-muted" style="text-transform:none;">(optional)</span></div>
                    <textarea id="caNotes" style="width:100%;min-height:70px;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:13px;box-sizing:border-box;" placeholder="Maoni yako kwa Finance / timu…"></textarea>` : ''}</div></div>
                ${mine ? `<div class="ca-foot">
                    <button class="ca-btn red" onclick="caAsk('reject')">❌ Reject</button>
                    <button class="ca-btn info" onclick="caAsk('changes')">✏️ Request changes (Finance)</button>
                    <button class="ca-btn warn" onclick="caAsk('return')">↩️ Return to Legal</button>
                    <button class="ca-btn go" id="caMainBtn" onclick="caMain()">${MODE === 'ceo' ? '✅ Approve contract' : '✅ Verify & send to CEO'}</button></div>`
                    : `<div class="ca-foot"><button class="ca-btn line" onclick="closeModal('caDetailModal')">Close</button></div>`}`;
            $('caDetailModal').classList.add('show');
        } catch (err) { toast('⚠ ' + err.message, 'error'); }
    }

    // ------------------------------------------------------------ ACTIONS
    async function done(msg) {
        closeModal('caReasonModal'); closeModal('caDetailModal');
        toast(msg, 'success'); await load();
    }

    async function main() {
        const c = CA.current; if (!c) return;
        const notes = ($('caNotes')?.value || '').trim();
        const bad = c.recommendation === 'not-recommended' || c.riskLevel === 'high';
        const verb = MODE === 'ceo' ? 'APPROVE' : 'verify and send to the CEO';
        if (!window.confirm(`${bad ? '⚠ Legal flagged this contract (' + (c.recommendation === 'not-recommended' ? 'not recommended' : 'high risk') + ').\n\n' : ''}Are you sure you want to ${verb} ${c.contractId}?`)) return;
        const btn = $('caMainBtn'); btn.disabled = true;
        try {
            if (MODE === 'ceo') {
                await API.put(`/contracts/${c.id}/ceo-decision`, { decision: 'approve', notes });
                await done('✅ Contract approved — Finance imejulishwa');
            } else {
                await API.put(`/contracts/${c.id}/manager-decision`, { decision: 'verify', notes });
                await done('✅ Verified — imetumwa kwa CEO');
            }
        } catch (err) { toast('⚠ ' + err.message, 'error'); btn.disabled = false; }
    }

    const REASONS = {
        'return':  ['↩️ Return to Legal', 'Legal itahitaji kuchambua tena. Eleza unachotaka kifafanuliwe au kirekebishwe kisheria.', 'Return'],
        'changes': ['✏️ Request changes from Finance', 'Mkataba unarudi kwa Finance ahariri na atume upya (utaanza upya kwa Legal). Eleza nini kibadilishwe.', 'Send back to Finance'],
        'reject':  ['❌ Reject contract', 'Mkataba unakataliwa. Finance anaweza kuhariri na kutuma upya, au kuufuta. Eleza sababu.', 'Reject']
    };
    function ask(kind) {
        CA.reasonKind = kind;
        const r = REASONS[kind];
        $('caReasonTitle').textContent = r[0]; $('caReasonHelp').textContent = r[1]; $('caReasonBtn').textContent = r[2];
        $('caReasonText').value = ''; $('caReasonMsg').textContent = '';
        $('caReasonModal').classList.add('show');
    }
    async function confirmReason() {
        const reason = $('caReasonText').value.trim();
        if (reason.length < 10) { $('caReasonMsg').textContent = '⚠ Andika sababu ya wazi (angalau herufi 10).'; return; }
        const c = CA.current, k = CA.reasonKind, btn = $('caReasonBtn'); btn.disabled = true;
        try {
            if (k === 'return') {
                if (MODE === 'ceo') await API.put(`/contracts/${c.id}/ceo-decision`, { decision: 'return', notes: reason });
                else await API.put(`/contracts/${c.id}/manager-decision`, { decision: 'return', notes: reason });
                await done('↩️ Imerudishwa kwa Legal');
            } else if (k === 'changes') {
                await API.put(`/contracts/${c.id}/request-changes`, { reason });
                await done('✏️ Imerudishwa kwa Finance kwa marekebisho');
            } else {
                await API.put(`/contracts/${c.id}/reject`, { reason });
                await done('❌ Mkataba umekataliwa — Finance amejulishwa');
            }
        } catch (err) { $('caReasonMsg').textContent = '⚠ ' + err.message; }
        finally { btn.disabled = false; }
    }

    // ------------------------------------------------------------ START
    function hook() {
        if (typeof window.switchTab === 'function' && !window.switchTab.__ca) {
            const orig = window.switchTab;
            window.switchTab = function (tabId) { const r = orig.apply(this, arguments); if (tabId === TAB_ID) load(); return r; };
            window.switchTab.__ca = true;
        }
    }
    window.caLoad = () => load();
    window.caFilter = (k) => { CA.filter = k; render(); };
    window.caOpen = open; window.caMain = main; window.caAsk = ask; window.caConfirmReason = confirmReason;

    function start() { inject(); hook(); load(true); setInterval(() => load(true), 120000); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();