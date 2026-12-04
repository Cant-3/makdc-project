// ================================================================
// MAK DC INVESTMENT — LAWYER DASHBOARD (API-Based)
// ================================================================

let currentUser = null;
let currentProfilePic = null;
  
document.addEventListener('DOMContentLoaded', async function() {
    if (!protectPage('Lawyer', 'SuperAdmin', 'CEO', 'Manager')) return;
    
    currentUser = Auth.getUser();
    
    renderLawyerProfile();
    initSidebar();
    await loadLawyerDashboard();
});
// ================================================================
// 🆕 CHANGE PASSWORD
// ================================================================
async function changeMyPassword() {
    const currentPassword = document.getElementById('editProfileCurrentPassword').value;
    const newPassword = document.getElementById('editProfileNewPassword').value;
    const confirmPassword = document.getElementById('editProfileConfirmPassword').value;
    const statusDiv = document.getElementById('passwordChangeStatus');
    
    // Validation
    if (!currentPassword || !newPassword || !confirmPassword) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Please fill in all password fields';
        return;
    }
    
    if (newPassword.length < 6) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ New password must be at least 6 characters';
        return;
    }
    
    if (newPassword !== confirmPassword) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ New passwords do not match';
        return;
    }
    
    try {
        statusDiv.className = 'status-msg';
        statusDiv.textContent = '⏳ Changing password...';
        
        const response = await fetch(`${CONFIG.API_URL}/auth/change-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${Auth.getToken()}`
            },
            body: JSON.stringify({ currentPassword, newPassword })
        });
        
        const data = await response.json();
         
        if (!response.ok) {
            throw new Error(data.error || 'Failed to change password');
        }
        
        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Password changed! You will be logged out in 3 seconds...';
        
        // Clear password fields
        document.getElementById('editProfileCurrentPassword').value = '';
        document.getElementById('editProfileNewPassword').value = '';
        document.getElementById('editProfileConfirmPassword').value = '';
        
        // Log out after 3 seconds (for security)
        setTimeout(() => {
            Auth.logout();
        }, 3000);
        
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
    }
}
// ================================================================
// 🆕 OPEN CHANGE PASSWORD MODAL
// ================================================================
function openChangePasswordModal() {
    document.getElementById('cpCurrentPassword').value = '';
    document.getElementById('cpNewPassword').value = '';
    document.getElementById('cpConfirmPassword').value = '';
    document.getElementById('cpStatusMsg').className = 'status-msg';
    document.getElementById('cpStatusMsg').textContent = '';
    document.getElementById('changePasswordModal').classList.add('show');
}

// ================================================================
// 🆕 SUBMIT CHANGE PASSWORD
// ================================================================
async function submitChangePassword() {
    const currentPassword = document.getElementById('cpCurrentPassword').value;
    const newPassword = document.getElementById('cpNewPassword').value;
    const confirmPassword = document.getElementById('cpConfirmPassword').value;
    const statusDiv = document.getElementById('cpStatusMsg');
    const saveBtn = document.getElementById('cpSaveBtn');
    
    // Validation
    if (!currentPassword || !newPassword || !confirmPassword) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Please fill in all password fields';
        return;
    }
    
    if (newPassword.length < 6) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ New password must be at least 6 characters';
        return;
    }
    
    if (newPassword !== confirmPassword) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ New passwords do not match';
        return;
    }
    
    // Disable button
    saveBtn.disabled = true;
    saveBtn.textContent = '⏳ Updating...';
    statusDiv.className = 'status-msg';
    
    try {
        const response = await fetch(`${CONFIG.API_URL}/auth/change-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${Auth.getToken()}`
            },
            body: JSON.stringify({ currentPassword, newPassword })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Failed to change password');
        }
        
        // 🆕 Onyesha Toast nzuri (Success)
        showToast('✅ Password changed successfully!', 'success');
        
        // Funga Modal
        closeModal('changePasswordModal');
        
        // Log out baada ya sekunde 2
        setTimeout(() => {
            Auth.logout();
        }, 2000);
        
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
        saveBtn.disabled = false;
        saveBtn.textContent = 'Update Password';
    }
}
function renderLawyerProfile() {
    if (!currentUser) return;
    const user = currentUser;
    const initials = user.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    
    setText('sidebarUserName', user.fullName);
    setAvatar('sidebarUserAvatar', user.profilePic, initials);
    setText('udName', user.fullName);
    setText('udRole', `⚖️ ${user.role}`);
    setAvatar('udAvatar', user.profilePic, initials);
    setText('udpName', user.fullName);
    setText('udpRole', `⚖️ ${user.role}`);
    setText('udpEmail', user.email || '—');
    setText('udpPhone', user.phone || '—');
    setText('udpDepartment', user.department || '—');
    setText('udpEmployeeId', user.employeeId || '—');
    setAvatar('udpPic', user.profilePic, initials);
}

function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function setAvatar(id, pic, initials) {
    const el = document.getElementById(id);
    if (!el) return;
    if (pic) el.innerHTML = `<img src="${pic}" alt="Profile" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
    else el.innerHTML = `<span>${initials}</span>`;
}



function openEditProfileModal() {
    if (!currentUser) currentUser = Auth.getUser();
    if (!currentUser) return;
    setInputValue('editProfileName', currentUser.fullName);
    setInputValue('editProfileTitle', currentUser.role);
    setInputValue('editProfileEmail', currentUser.email);
    setInputValue('editProfilePhone', currentUser.phone);
    setInputValue('editProfileDepartment', currentUser.department);
    setInputValue('editProfileEmployeeId', currentUser.employeeId);
    
    const preview = document.getElementById('editPicPreview');
    if (preview) {
        const initials = currentUser.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
        if (currentUser.profilePic) preview.innerHTML = `<img src="${currentUser.profilePic}" alt="Profile">`;
        else preview.innerHTML = `<span>${initials}</span>`;
    }
    currentProfilePic = currentUser.profilePic || null;
    document.getElementById('editProfileModal')?.classList.add('show');
}

function setInputValue(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value || '';
}

function handleProfilePicUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { showToast('Image too large', 'error'); return; }
    const reader = new FileReader();
    reader.onload = function(e) {
        currentProfilePic = e.target.result;
        const preview = document.getElementById('editPicPreview');
        if (preview) preview.innerHTML = `<img src="${currentProfilePic}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
    };
    reader.readAsDataURL(file);
}

function removeProfilePic() {
    currentProfilePic = null;
    if (!currentUser) return;
    const initials = currentUser.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    const preview = document.getElementById('editPicPreview');
    if (preview) preview.innerHTML = `<span>${initials}</span>`;
}

async function saveUserProfile() {
    const statusDiv = document.getElementById('editProfileStatus');
    const phone = document.getElementById('editProfilePhone')?.value.trim();
    if (!phone) { statusDiv.className = 'status-msg error'; statusDiv.textContent = '⚠ Phone required'; return; }
    
    try {
        const payload = { phone };
        if (currentProfilePic !== currentUser.profilePic) payload.profilePic = currentProfilePic;
        const response = await API.updateOwnProfile(payload);
        currentUser = { ...currentUser, ...response.user };
        Auth.saveSession(Auth.getToken(), currentUser);
        renderLawyerProfile();
        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Updated!';
        setTimeout(() => closeModal('editProfileModal'), 1000);
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
    }
}

function handleLogoutClick(event) {
    if (event) event.preventDefault();
    document.getElementById('logoutConfirmModal')?.classList.add('show');
    closeUserDropdown();
}

function closeLogoutDialog() {
    document.getElementById('logoutConfirmModal')?.classList.remove('show');
}

function confirmLogout() {
    closeLogoutDialog();
    setTimeout(() => Auth.logout(), 400);
}

function toggleUserDropdown(event) {
    if (event) event.stopPropagation();
    document.getElementById('userDropdownWrap')?.classList.toggle('open');
}

function closeUserDropdown() {
    document.getElementById('userDropdownWrap')?.classList.remove('open');
}

document.addEventListener('click', function(e) {
    const wrap = document.getElementById('userDropdownWrap');
    if (wrap && wrap.classList.contains('open') && !wrap.contains(e.target)) wrap.classList.remove('open');
});

document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        closeUserDropdown();
        document.querySelectorAll('.modal-overlay.show').forEach(m => m.classList.remove('show'));
        document.querySelectorAll('.confirm-overlay.show').forEach(m => m.classList.remove('show'));
    }
});

function closeModal(id) { document.getElementById(id)?.classList.remove('show'); }

document.addEventListener('click', function(e) {
    if (e.target.classList.contains('modal-overlay')) e.target.classList.remove('show');
});

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const isCollapsed = sidebar.classList.toggle('collapsed');
    if (window.innerWidth <= 768) {
        if (!isCollapsed) { backdrop.classList.add('show'); document.body.style.overflow = 'hidden'; }
        else { backdrop.classList.remove('show'); document.body.style.overflow = ''; }
    }
}

function closeSidebar() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (sidebar) sidebar.classList.add('collapsed');
    if (backdrop) backdrop.classList.remove('show');
    document.body.style.overflow = '';
}

function initSidebar() {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    if (window.innerWidth <= 768) sidebar.classList.add('collapsed');
}


function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function showToast(message, type = 'success') { lxToast(message, type); }
// ================================================================
// ⚖️ CONTRACT WORKFLOW — Lawyer → Manager → CEO → Sales
// ================================================================
const CT = { all: [], overview: null, current: null, files: [], blobs: [], mode: 'view', dirty: false, returnTab: 'tabQueue', filter: { queue: 'all', approved: 'active' } };

const STATUS_META = {
    'pending-review':    ['New request', 'blue'],
    'cancelled':         ['Cancelled', 'gray'],
    'in-review':         ['In legal review', 'purple'],
    'changes-requested': ['Changes requested', 'orange'],
    'pending-manager':   ['With Manager', 'teal'],
    'pending-ceo':       ['With CEO', 'indigo'],
    'approved':          ['Approved', 'green'],
    'expired':           ['Expired', 'gray'],
    'rejected':          ['Rejected', 'red']
};
const RISK_META = { low: ['Low risk', 'green'], medium: ['Medium risk', 'orange'], high: ['High risk', 'red'] };
const REC_LABEL = {
    'approve': 'Approve',
    'approve-with-conditions': 'Approve with conditions',
    'not-recommended': 'Not recommended'
};
const CHECKLIST = [
    ['parties',     'Parties and signatories clearly identified (name, registration/TIN, authority)'],
    ['scope',       'Goods/services, quantities and delivery terms are clear'],
    ['payment',     'Payment terms are explicit (days after delivery, due date)'],
    ['late',        'Late-payment interest / penalty clause included'],
    ['credit',      'Credit limit and security / guarantee defined'],
    ['liability',   'Liability, warranty and indemnity are balanced'],
    ['dispute',     'Dispute resolution and governing law (Tanzania) stated'],
    ['termination', 'Termination, renewal and force majeure clauses present']
];
const ACTION_TEXT = {
    'requested': 'Submitted by Finance for legal review', 'edited': 'Edited by Finance',
    'review-started': 'Legal started the review', 'sent-to-manager': 'Sent to Manager with legal opinion',
    'changes-requested': 'Changes requested — back to Finance', 'rejected': 'Rejected',
    'resubmitted': 'Resubmitted by Finance', 'cancelled': 'Cancelled by Finance',
    'manager-verified': 'Verified by Manager → sent to CEO', 'manager-returned': 'Returned to Legal by Manager',
    'ceo-approved': 'Approved by CEO → back to Finance', 'ceo-returned': 'Returned to Legal by CEO',
    'linked-to-order': 'Attached to a post-paid order', 'order-released': 'Order released by Finance — Sales notified'
};

const $id = (id) => document.getElementById(id);
const fmtMoney = (v) => (v === null || v === undefined || v === '') ? '—' : 'TSh ' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
function timeAgo(d) {
    const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 604800) return Math.floor(s / 86400) + ' d ago';
    return fmtDate(d);
}
function pill(status) {
    const m = STATUS_META[status] || [status, 'gray'];
    return `<span class="lx-pill ${m[1]}">${esc(m[0])}</span>`;
}
function riskPill(r) {
    if (!r) return '<span class="lx-pill gray">Not rated</span>';
    const m = RISK_META[r];
    return `<span class="lx-pill ${m[1]}">${m[0]}</span>`;
}
const effStatus = (c) => c.effectiveStatus || c.status;

// ---------------- LOAD ----------------
let LX_LOAD_SEQ = 0;
async function loadLawyerDashboard() {
    renderGreeting();
    const seq = ++LX_LOAD_SEQ;
    try {
        const [ov, list] = await Promise.all([API.get('/contracts/overview'), API.get('/contracts')]);
        if (seq !== LX_LOAD_SEQ) return;   // jibu la zamani — puuza
        CT.overview = ov || null;
        CT.all = list || [];
        window.CT = CT;
        renderOverview();
        renderAllTabs();
        updateBadges();
    } catch (err) {
        showToast('⚠ ' + err.message, 'error');
        const box = $id('lxKpis');
        if (box) box.innerHTML = `<div class="lx-empty" style="grid-column:1/-1;">⚠ ${esc(err.message)}</div>`;
    }
}

function refreshAll() {
            return lxGuard('refresh', async () => {
                await Promise.all([
                    loadLawyerDashboard(),
                    typeof lxLoadLegalExtensions === 'function' ? lxLoadLegalExtensions() : Promise.resolve()
                ]);
                lxToast('Refreshed', 'info');
            });
        }
function renderGreeting() {
    const h = new Date().getHours();
    const greet = h < 12 ? 'Habari za asubuhi' : h < 17 ? 'Habari za mchana' : 'Habari za jioni';
    const first = (currentUser?.fullName || 'Counsel').split(' ')[0];
    setText('lxGreeting', `${greet}, ${first} 👋`);
    setText('lxDate', new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
}

function updateBadges() {
    const n = CT.overview?.counts?.awaitingReview || 0;
    ['navQueueBadge', 'queueBadge'].forEach(id => { const el = $id(id); if (el) { el.textContent = n; el.style.display = n ? '' : 'none'; } });
}

// ---------------- OVERVIEW ----------------
function renderOverview() {
    const o = CT.overview;
    if (!o) return;
    const c = o.counts;
    const inApproval = c.pendingManager + c.pendingCeo;

    setText('lxHeroText', c.awaitingReview
        ? `${c.awaitingReview} contract${c.awaitingReview > 1 ? 's' : ''} need your review${c.returnedToMe ? `, ${c.returnedToMe} returned for rework` : ''}.`
        : 'You are all caught up — no contracts waiting for legal review.');

    $id('lxKpis').innerHTML = [
        ['⏳', 'Awaiting my review', c.awaitingReview, c.newRequests ? `${c.newRequests} new from Finance` : 'Queue is clear', 'blue', "switchTab('tabQueue')"],
        ['↩️', 'Returned to me', c.returnedToMe, 'By Manager or CEO', c.returnedToMe ? 'orange' : 'gray', "switchTab('tabQueue')"],
        ['🏛️', 'In approval', inApproval, `${c.pendingManager} Manager · ${c.pendingCeo} CEO`, 'indigo', "switchTab('tabApproval')"],
        ['✅', 'Active contracts', c.approved, `Worth ${fmtMoney(o.approvedValue)}`, 'green', "switchTab('tabApproved')"],
        ['⏰', 'Expiring in 30 days', c.expiringSoon, c.expired ? `${c.expired} already expired` : 'None expired', c.expiringSoon ? 'red' : 'gray', "setApprovedFilter('expiring')"]
    ].map(k => `
        <div class="lx-kpi ${k[4]}" onclick="${k[5]}">
            <div class="lx-kpi-top"><span class="lx-kpi-ico">${k[0]}</span><span class="lx-kpi-label">${k[1]}</span></div>
            <div class="lx-kpi-num">${k[2]}</div>
            <div class="lx-kpi-sub">${esc(k[3])}</div>
        </div>`).join('');

    const inReview = Math.max(c.awaitingReview - c.newRequests, 0);
    const stages = [
        ['📥', 'Finance request', c.newRequests, 'Waiting for Legal'],
        ['⚖️', 'Legal review', inReview, 'Being analysed'],
        ['🧾', 'Manager', c.pendingManager, 'Verification'],
        ['✍️', 'CEO', c.pendingCeo, 'Final approval'],
        ['✅', 'Approved', c.approved, 'Back to Finance']
    ];
    $id('lxPipeline').innerHTML = stages.map((s, i) => `
        <div class="lx-stage ${s[2] ? 'has' : ''}">
            <div class="lx-stage-ico">${s[0]}</div>
            <div class="lx-stage-num">${s[2]}</div>
            <div class="lx-stage-name">${s[1]}</div>
            <div class="lx-stage-sub">${s[3]}</div>
        </div>${i < stages.length - 1 ? '<div class="lx-stage-arrow">›</div>' : ''}`).join('');

    $id('lxAttention').innerHTML = o.waiting.length ? o.waiting.map(w => `
        <div class="lx-row" onclick="openReview(${w.id})">
            <div class="lx-row-main">
                <div class="lx-row-title">${esc(w.party)} <span class="lx-muted">· ${esc(w.contractId)}</span></div>
                <div class="lx-row-sub">${esc(w.type)} · ${fmtMoney(w.value)}</div>
            </div>
            <div class="lx-row-side">
                ${w.returnedTo === 'lawyer' ? '<span class="lx-pill orange">Returned</span>' : pill(w.status)}
                <small class="${w.waitingDays >= 3 ? 'lx-late' : 'lx-muted'}">${w.waitingDays}d waiting</small>
            </div>
        </div>`).join('') : '<div class="lx-empty">🎉 Nothing waiting for you.</div>';

    $id('lxExpiring').innerHTML = o.expiring.length ? o.expiring.map(w => `
        <div class="lx-row" onclick="viewContract(${w.id})">
            <div class="lx-row-main">
                <div class="lx-row-title">${esc(w.party)} <span class="lx-muted">· ${esc(w.contractId)}</span></div>
                <div class="lx-row-sub">Ends ${fmtDate(w.endDate)}</div>
            </div>
            <div class="lx-row-side"><span class="lx-pill ${w.daysToExpiry <= 7 ? 'red' : 'orange'}">${w.daysToExpiry}d left</span></div>
        </div>`).join('') : '<div class="lx-empty">No approved contract expires in the next 30 days.</div>';

    const rk = o.risk, rt = rk.low + rk.medium + rk.high + rk.unrated;
    const bar = (label, n, col) => `
        <div class="lx-bar"><div class="lx-bar-label"><span>${label}</span><b>${n}</b></div>
        <div class="lx-bar-track"><div class="lx-bar-fill ${col}" style="width:${rt ? Math.round(n / rt * 100) : 0}%"></div></div></div>`;
    $id('lxRisk').innerHTML = rt
        ? bar('High risk', rk.high, 'red') + bar('Medium risk', rk.medium, 'orange') + bar('Low risk', rk.low, 'green') + bar('Not yet rated', rk.unrated, 'gray')
        : '<div class="lx-empty">No contracts under review.</div>';
    setText('lxAvgReview', o.avgReviewDays !== null ? `${o.avgReviewDays} days` : '—');

    $id('lxActivity').innerHTML = o.recentEvents.length ? o.recentEvents.map(e => `
        <div class="lx-tl-item">
            <span class="lx-tl-dot"></span>
            <div>
                <div class="lx-tl-text"><b>${esc(e.party)}</b> · ${esc(ACTION_TEXT[e.action] || e.action)}</div>
                <div class="lx-tl-meta">${esc(e.actorName || '—')}${e.actorRole ? ' (' + esc(e.actorRole) + ')' : ''} · ${timeAgo(e.createdAt)}</div>
                ${e.note ? `<div class="lx-tl-note">${esc(e.note)}</div>` : ''}
            </div>
        </div>`).join('') : '<div class="lx-empty">No activity yet.</div>';
        if (typeof window.lxRenderModernOverview === 'function') window.lxRenderModernOverview();


}

// ---------------- TABLES ----------------
function contractTable(rows, emptyMsg) {
    if (!rows.length) return `<div class="lx-empty">${emptyMsg}</div>`;
    return `<div class="lx-table-wrap"><table class="lx-table">
        <thead><tr><th>Contract</th><th>Party</th><th>Value</th><th>Requested</th><th>Risk</th><th>Status</th><th></th></tr></thead>
        <tbody>${rows.map(c => {
            const st = effStatus(c);
            const reviewable = ['pending-review', 'in-review'].includes(c.status);
            const extra = c.status === 'approved' && c.endDate
                ? `<small class="lx-muted">Ends ${fmtDate(c.endDate)}${c.daysToExpiry !== null && c.daysToExpiry >= 0 && c.daysToExpiry <= 30 ? ' · ' + c.daysToExpiry + 'd left' : ''}</small>` : '';
            return `<tr>
                <td><b>${esc(c.contractId)}</b><br><small class="lx-muted">${esc(c.type)}</small></td>
                <td>${esc(c.party)}${c.attachmentCount ? ` <span title="Attachments">📎${c.attachmentCount}</span>` : ''}</td>
                <td>${fmtMoney(c.value)}${c.creditLimit ? `<br><small class="lx-muted">Credit ${fmtMoney(c.creditLimit)}</small>` : ''}</td>
                <td>${fmtDate(c.requestedAt)}<br><small class="lx-muted">${esc(c.requestedByName || '—')}</small></td>
                <td>${riskPill(c.riskLevel)}</td>
                <td>${c.returnedTo === 'lawyer' && c.status === 'in-review' ? '<span class="lx-pill orange">Returned to Legal</span>' : pill(st)}<br>${extra}</td>
                <td style="text-align:right;white-space:nowrap;">
                    <button class="action-btn ${reviewable ? 'primary' : 'blue'}" style="padding:6px 14px;border-radius:8px;border:none;cursor:pointer;font-weight:600;font-size:12px;"
                        onclick="${reviewable ? 'openReview' : 'viewContract'}(${c.id})">${reviewable ? '⚖️ Review' : '👁 View'}</button>
                </td></tr>`;
        }).join('')}</tbody></table></div>`;
}

const searchVal = (id) => ($id(id)?.value || '').trim().toLowerCase();
const matches = (c, q) => !q || c.party.toLowerCase().includes(q) || c.contractId.toLowerCase().includes(q);

function renderAllTabs() { renderQueue(); renderApproval(); renderApproved(); renderAll(); }

function setChips(group, active) {
    document.querySelectorAll(`[data-chip-group="${group}"]`).forEach(b => b.classList.toggle('active', b.dataset.chip === active));
}

function setQueueFilter(f) { CT.filter.queue = f; setChips('queue', f); renderQueue(); }
function renderQueue() {
    const f = CT.filter.queue, q = searchVal('searchQueue');
    let rows = CT.all.filter(c => ['pending-review', 'in-review'].includes(c.status) && matches(c, q));
    if (f === 'new') rows = rows.filter(c => c.status === 'pending-review');
    if (f === 'progress') rows = rows.filter(c => c.status === 'in-review' && c.returnedTo !== 'lawyer');
    if (f === 'returned') rows = rows.filter(c => c.status === 'in-review' && c.returnedTo === 'lawyer');
    rows.sort((a, b) => new Date(a.requestedAt) - new Date(b.requestedAt));
    $id('queueContainer').innerHTML = contractTable(rows, '🎉 No contracts in this queue.');
}

function renderApproval() {
    const q = searchVal('searchApproval');
    const rows = CT.all.filter(c => ['pending-manager', 'pending-ceo', 'changes-requested', 'rejected'].includes(c.status) && matches(c, q));
    $id('approvalContainer').innerHTML = contractTable(rows, 'No contracts are currently in the approval chain or waiting on Finance.');
}

function setApprovedFilter(f) { CT.filter.approved = f; setChips('approved', f); if (f && $id('tabApproved')) switchTab('tabApproved'); renderApproved(); }
function renderApproved() {
    const f = CT.filter.approved, q = searchVal('searchApproved');
    let rows = CT.all.filter(c => c.status === 'approved' && matches(c, q));
    if (f === 'active') rows = rows.filter(c => !c.isExpired);
    if (f === 'expiring') rows = rows.filter(c => !c.isExpired && c.daysToExpiry !== null && c.daysToExpiry <= 30);
    if (f === 'expired') rows = rows.filter(c => c.isExpired);
    $id('approvedContainer').innerHTML = contractTable(rows, 'No contracts match this filter.');
}

function renderAll() {
    const q = searchVal('searchAll'), st = $id('filterAllStatus')?.value || '';
    const rows = CT.all.filter(c => matches(c, q) && (!st || effStatus(c) === st));
    setText('contractListBadge', rows.length);
    $id('contractsContainer').innerHTML = contractTable(rows, 'No contracts found.');
}

// ================================================================
// 🪟 DIALOGS, TOASTS & DOUBLE-CLICK GUARD  (zinatumika kote kwenye dashboard)
// ================================================================
const LX_ICONS = {
    success: '<svg viewBox="0 0 52 52" class="lxd-check"><circle cx="26" cy="26" r="24" fill="none"/><path fill="none" d="M14 27l8 8 16-17"/></svg>',
    info: '<span class="lxd-glyph">↩</span>', warn: '<span class="lxd-glyph">!</span>',
    danger: '<span class="lxd-glyph">✕</span>', question: '<span class="lxd-glyph">?</span>'
};

// cfg: { title, message, details:[[k,v]], tone, icon, confirmText, cancelText, cancel:bool, input:{placeholder,min,label} }
function lxDialog(cfg) {
    return new Promise((resolve) => {
        const tone = cfg.tone || 'question';
        const ov = document.createElement('div');
        ov.className = 'lxd-overlay';
        ov.innerHTML = `
            <div class="lxd-box ${tone}" role="dialog" aria-modal="true">
                <div class="lxd-icon ${tone}">${LX_ICONS[cfg.icon || tone] || LX_ICONS.question}</div>
                <h3>${esc(cfg.title || '')}</h3>
                ${cfg.message ? `<p>${esc(cfg.message)}</p>` : ''}
                ${(cfg.details || []).length ? `<div class="lxd-details">${cfg.details.map(d => `<div><span>${esc(d[0])}</span><b>${esc(d[1])}</b></div>`).join('')}</div>` : ''}
                ${cfg.input ? `${cfg.input.label ? `<label class="lxd-label">${esc(cfg.input.label)}</label>` : ''}<textarea class="lxd-input" placeholder="${esc(cfg.input.placeholder || '')}"></textarea>` : ''}
                <div class="lxd-err"></div>
                <div class="lxd-actions">
                    ${cfg.cancel ? `<button type="button" class="lxd-btn ghost" data-cancel>${esc(cfg.cancelText || 'Cancel')}</button>` : ''}
                    <button type="button" class="lxd-btn ${tone}" data-ok>${esc(cfg.confirmText || 'OK')}</button>
                </div>
            </div>`;
        document.body.appendChild(ov);
        const ok = ov.querySelector('[data-ok]'), cancel = ov.querySelector('[data-cancel]');
        const ta = ov.querySelector('.lxd-input'), err = ov.querySelector('.lxd-err');
        let settled = false;
        const armedAt = Date.now() + 450;                // click ya pili ya double-click haiwezi kuthibitisha/kufuta dialog
        const finish = (val) => {                       // inalinda dhidi ya double-click
            if (settled) return;
            settled = true;
            ok.disabled = true; if (cancel) cancel.disabled = true;
            document.removeEventListener('keydown', onKey, true);
            ov.classList.add('out');
            setTimeout(() => ov.remove(), 180);
            resolve(val);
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
        // makusudi: kubonyeza nje ya dialog HAIFUNGI dialog (inazuia kufunga kwa bahati mbaya wakati wa double-click)
        requestAnimationFrame(() => { ov.classList.add('in'); (ta || ok).focus(); });
    });
}
const lxConfirm = (cfg) => lxDialog({ ...cfg, cancel: true });
const lxPrompt = (cfg) => lxDialog({ ...cfg, cancel: true, input: cfg.input || { min: 10 } });
const lxSuccess = (cfg) => lxDialog({ tone: 'success', confirmText: 'OK', ...cfg, cancel: false });

function lxToast(message, type = 'success') {
    let box = document.getElementById('lxToasts');
    if (!box) { box = document.createElement('div'); box.id = 'lxToasts'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = `lxt ${type}`;
    t.innerHTML = `<span>${esc(message)}</span>`;
    box.appendChild(t);
    requestAnimationFrame(() => t.classList.add('in'));
    setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 250); }, 3600);
}

// ---- Kinga ya double-click: kitendo kimoja kwa wakati, button inafungwa hadi kimalizike ----
const LX_LOCKS = new Set();
function lxBusy(btn, label) {
    if (!btn) return () => { };
    const html = btn.innerHTML, was = btn.disabled;
    btn.disabled = true; btn.classList.add('is-busy');
    btn.innerHTML = `<span class="lx-spin"></span> ${label || 'Please wait…'}`;
    return () => { btn.innerHTML = html; btn.disabled = was; btn.classList.remove('is-busy'); };
}
async function lxGuard(key, fn, btn, label) {
    if (LX_LOCKS.has(key)) return undefined;            // tayari inaendelea — puuza click ya pili
    LX_LOCKS.add(key);
    const restore = lxBusy(btn, label);
    document.body.classList.add('lx-working');
    try { return await fn(); }
    catch (err) { lxToast('⚠ ' + (err && err.message ? err.message : err), 'error'); }
    finally { LX_LOCKS.delete(key); restore(); if (!LX_LOCKS.size) document.body.classList.remove('lx-working'); }
}

// ================================================================
// 📄 REVIEW PAGE (ukurasa kamili — si dialog)
// ================================================================
function detailRow(label, value) { return `<div class="lxp-row"><span>${label}</span><span>${value}</span></div>`; }

function timelineHtml(events) {
    if (!events || !events.length) return '<div class="lx-muted">No history yet.</div>';
    return `<div class="lx-timeline">${events.map(e => `
        <div class="lx-tl-item"><span class="lx-tl-dot"></span><div>
            <div class="lx-tl-text">${esc(ACTION_TEXT[e.action] || e.action)}</div>
            <div class="lx-tl-meta">${esc(e.actorName || '—')}${e.actorRole ? ' (' + esc(e.actorRole) + ')' : ''} · ${fmtDate(e.createdAt)}</div>
            ${e.note ? `<div class="lx-tl-note">${esc(e.note)}</div>` : ''}
        </div></div>`).join('')}</div>`;
}

function dataUrlToBlobUrl(dataUrl) {
    try {
        const [head, b64] = dataUrl.split(',');
        const mime = (head.match(/:(.*?);/) || [])[1] || 'application/octet-stream';
        const bin = atob(b64), arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([arr], { type: mime }));
        CT.blobs.push(url);
        return { url, mime };
    } catch (_) { return { url: dataUrl, mime: '' }; }
}
function revokeBlobs() { CT.blobs.forEach(u => URL.revokeObjectURL(u)); CT.blobs = []; }

function lxpShowDoc(i) {
    const c = CT.current; if (!c) return;
    const a = (c.attachments || [])[i]; const v = $id('lxpViewer'); if (!a || !v) return;
    document.querySelectorAll('.lxp-file').forEach((b, k) => b.classList.toggle('active', k === i));
    const { url, mime } = dataUrlToBlobUrl(a.data);
    const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(a.name);
    const isImg = mime.startsWith('image/');
    const tools = `<div class="lxp-viewer-tools"><span>${esc(a.name)}</span>
        <a href="${esc(url)}" target="_blank" rel="noopener">↗ Open in new tab</a><a href="${esc(url)}" download="${esc(a.name)}">⬇ Download</a></div>`;
    v.innerHTML = tools + (isPdf ? `<iframe src="${esc(url)}" title="${esc(a.name)}"></iframe>`
        : isImg ? `<div class="lxp-imgwrap"><img src="${esc(url)}" alt="${esc(a.name)}"></div>`
            : `<div class="lxp-nopreview">📄<p>Preview haipatikani kwa aina hii ya faili (Word).</p><a class="lx-btn solid" href="${esc(url)}" download="${esc(a.name)}">⬇ Download to read</a></div>`);
}
function lxpTab(name) {
    document.querySelectorAll('.lxp-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('.lxp-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === name));
}

function analysisFormHtml(c) {
    const ck = c.checklist || {};
    return `
    <div class="lxp-card">
        <div class="lxp-card-title">Readiness <span id="rvProgress" class="lx-muted"></span></div>
        <div id="lxpReady" class="lxp-ready"></div>
    </div>
    <div class="lxp-card" id="boxRisk">
        <div class="lxp-card-title">1 · Risk assessment</div>
        <div class="lx-seg" id="rvRisk">
            ${['low', 'medium', 'high'].map(r => `<button type="button" class="${c.riskLevel === r ? 'active ' + r : r}" data-risk="${r}" onclick="pickRisk('${r}')">${RISK_META[r][0]}</button>`).join('')}
        </div>
    </div>
    <div class="lxp-card">
        <div class="lxp-card-title">2 · Legal checklist</div>
        ${CHECKLIST.map(([k, l]) => `<label class="lx-check"><input type="checkbox" data-ck="${k}" ${ck[k] ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}
    </div>
    <div class="lxp-card" id="boxAnalysis">
        <div class="lxp-card-title">3 · Legal analysis <span class="lx-req">required</span></div>
        <textarea id="rvAnalysis" placeholder="Key findings: obligations, risks, missing clauses, enforceability, what the company is exposed to…">${esc(c.legalAnalysis || '')}</textarea>
        <div class="lxp-count"><span id="rvCount">0</span> characters · minimum 30</div>
    </div>
    <div class="lxp-card" id="boxRec">
        <div class="lxp-card-title">4 · Recommendation <span class="lx-req">required</span></div>
        <select id="rvRecommendation">
            <option value="">— Select —</option>
            ${Object.entries(REC_LABEL).map(([v, l]) => `<option value="${v}" ${c.recommendation === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
        <div id="rvConditionsBox" style="display:none;" class="lxp-cond">
            <label class="lx-lbl">Conditions to be met <span class="lx-req">required</span></label>
            <textarea id="rvConditions" style="min-height:80px;" placeholder="e.g. Bank guarantee of 20%, max 30 days payment, penalty 2% per month…">${esc(c.conditions || '')}</textarea>
        </div>
    </div>
    <div class="lxp-card">
        <div class="lxp-card-title">5 · Terms &amp; comment</div>
        <div class="lx-grid2">
            <div><label class="lx-lbl">Approved credit limit (TSh)</label><input type="number" id="rvCredit" min="0" value="${c.creditLimit ? Number(c.creditLimit) : ''}"></div>
            <div><label class="lx-lbl">Payment terms (days)</label><input type="number" id="rvTerms" min="0" value="${c.paymentTermsDays || ''}"></div>
        </div>
        <label class="lx-lbl">Short comment for Manager &amp; CEO</label>
        <input type="text" id="rvNotes" maxlength="250" value="${esc(c.reviewNotes || '')}" placeholder="One-line summary of your opinion">
    </div>`;
}

function opinionReadonlyHtml(c) {
    const rec = c.recommendation ? `<span class="lx-pill ${c.recommendation === 'not-recommended' ? 'red' : c.recommendation === 'approve' ? 'green' : 'orange'}">${REC_LABEL[c.recommendation]}</span>` : '—';
    const chk = c.checklist ? CHECKLIST.map(([k, l]) => `<div class="lx-check ro ${c.checklist[k] ? 'ok' : ''}">${c.checklist[k] ? '✔' : '✖'} ${esc(l)}</div>`).join('') : '';
    const has = c.legalAnalysis || c.riskLevel;
    return `
    <div class="lxp-card"><div class="lxp-card-title">⚖️ Legal opinion</div>
        ${has ? `${detailRow('Risk', riskPill(c.riskLevel))}${detailRow('Recommendation', rec)}
            ${c.reviewNotes ? `<div class="lxp-note"><b>Summary:</b> ${esc(c.reviewNotes)}</div>` : ''}
            <div class="lxp-note">${esc(c.legalAnalysis || '—')}</div>
            ${c.conditions ? `<div class="lx-block-title">Conditions</div><div class="lxp-note">${esc(c.conditions)}</div>` : ''}` : '<div class="lx-muted">Legal opinion not written yet.</div>'}
    </div>
    ${chk ? `<div class="lxp-card"><div class="lxp-card-title">Checklist</div>${chk}</div>` : ''}
    ${c.managerNotes ? `<div class="lxp-card"><div class="lxp-card-title">Manager notes</div><div class="lxp-note">${esc(c.managerNotes)}</div></div>` : ''}
    ${c.ceoNotes ? `<div class="lxp-card"><div class="lxp-card-title">CEO notes</div><div class="lxp-note">${esc(c.ceoNotes)}</div></div>` : ''}`;
}

function renderReviewPage(c, mode) {
    revokeBlobs();
    CT.current = c; CT.mode = mode; CT.dirty = false;
    window.CT = CT;
    const act = document.querySelector('.tab-content.active');
    CT.returnTab = act && act.id !== 'tabReview' ? act.id : 'tabQueue';

    const o = (c.orders || [])[0];
    const files = c.attachments || [];
    const returned = c.returnReason && ['in-review', 'changes-requested', 'rejected'].includes(c.status);

    $id('reviewPage').innerHTML = `
    <div class="lxp-top">
        <button type="button" class="lxp-back" onclick="closeReview()">← Back</button>
        <div class="lxp-head">
            <div class="lxp-eyebrow">${mode === 'edit' ? '⚖️ Legal review' : '📋 Contract details'} · ${esc(c.contractId)}${c.revision > 1 ? ` · <b>Revision ${c.revision}</b>` : ''}</div>
            <h2>${esc(c.party)}</h2>
            <div class="lxp-pills">${pill(effStatus(c))} ${riskPill(c.riskLevel)} <span class="lx-muted">${esc(c.type)}</span></div>
        </div>
        <button type="button" class="lx-btn ghost-dark" style="margin-left:auto;" onclick="if (typeof lxPrintLegalOpinion === 'function') lxPrintLegalOpinion()">🖨️ Print Opinion</button>
    </div>

    <div class="lxp-stats">
        <div><span>Contract value</span><b>${fmtMoney(c.value)}</b></div>
        <div><span>Credit limit</span><b>${fmtMoney(c.creditLimit)}</b></div>
        <div><span>Payment terms</span><b>${c.paymentTermsDays ? c.paymentTermsDays + ' days' : '—'}</b></div>
        <div><span>Validity</span><b>${fmtDate(c.startDate)} → ${fmtDate(c.endDate)}</b></div>
        <div><span>Post-paid order</span><b>${o ? esc(o.orderId) : '—'}</b><small>${o ? fmtMoney(o.totalAmount) : ''}</small></div>
    </div>

    ${returned ? `<div class="lx-alert">${c.status === 'rejected' ? '❌ <b>Rejected' : '↩️ <b>Returned'} by ${esc(c.returnedBy || '—')}</b> (${fmtDate(c.returnedAt)}):<br>${esc(c.returnReason)}</div>` : ''}
    <div id="lxpPartyHistory"></div>

    <div class="lxp-grid">
        <section class="lxp-left">
            <div class="lxp-tabs">
                <button type="button" class="lxp-tab active" data-tab="doc" onclick="lxpTab('doc')">📄 Document${files.length ? ` (${files.length})` : ''}</button>
                <button type="button" class="lxp-tab" data-tab="details" onclick="lxpTab('details')">📋 Details</button>
                <button type="button" class="lxp-tab" data-tab="history" onclick="lxpTab('history')">🕒 History (${(c.events || []).length})</button>
            </div>
            <div class="lxp-pane active" data-pane="doc">
                ${files.length ? `<div class="lxp-files">${files.map((a, i) => `<button type="button" class="lxp-file ${i === 0 ? 'active' : ''}" onclick="lxpShowDoc(${i})">📎 ${esc(a.name)}</button>`).join('')}</div><div class="lxp-viewer" id="lxpViewer"></div>`
            : '<div class="lxp-nopreview">📭<p>No document was uploaded with this contract.</p></div>'}
            </div>
            <div class="lxp-pane" data-pane="details">
                ${detailRow('Party', esc(c.party))}${detailRow('Contract type', esc(c.type))}
                ${detailRow('Phone / Email', esc(c.customerPhone || '—') + ' · ' + esc(c.customerEmail || '—'))}
                ${detailRow('Prepared by (Finance)', esc(c.requestedByName || '—') + ' · ' + fmtDate(c.requestedAt))}
                ${o ? detailRow('Customer on order', esc(o.customerName || '—')) : ''}
                <div class="lx-block-title">Terms / details</div>
                <div class="lxp-note">${esc(c.details || 'No details provided.')}</div>
            </div>
            <div class="lxp-pane" data-pane="history">${timelineHtml(c.events)}</div>
        </section>
        <aside class="lxp-right">${mode === 'edit' ? analysisFormHtml(c) : opinionReadonlyHtml(c)}</aside>
    </div>

    ${mode === 'edit' ? `
    <div class="lxp-bar">
        <div class="lxp-savestate" id="lxpSaveState">No changes yet</div>
        <div class="lxp-bar-btns">
            <button type="button" data-act class="lx-btn ghost-dark" onclick="lxpSave(this)">💾 Save draft</button>
            <button type="button" data-act class="lx-btn orange" onclick="lxpChanges('changes', this)">↩️ Request changes</button>
            <button type="button" data-act class="lx-btn red" onclick="lxpChanges('reject', this)">✕ Reject</button>
            <button type="button" data-act class="lx-btn green" onclick="lxpSend(this)">📤 Send to Manager</button>
        </div>
    </div>` : ''}`;

    if (mode === 'edit') {
        const page = $id('reviewPage');
        page.oninput = page.onchange = (e) => {
            if (e.target.id === 'rvAnalysis' || e.target.id === 'rvConditions' || e.target.id === 'rvRecommendation') e.target.classList.remove('lx-invalid');
            lxpDirty();
        };
    }
    switchTab('tabReview');
    if (files.length) lxpShowDoc(0);
    toggleConditions();
    lxpReady();
    if (typeof lxCheckPartyHistory === 'function') lxCheckPartyHistory(c.party, 'lxpPartyHistory');
}
function lxpDirty() {
    CT.dirty = true;
    const s = $id('lxpSaveState'); if (s) { s.textContent = '● Unsaved changes'; s.classList.add('dirty'); }
    toggleConditions(); lxpReady();
}

function pickRisk(r) {
    document.querySelectorAll('#rvRisk button').forEach(b => { b.className = b.dataset.risk === r ? 'active ' + r : b.dataset.risk; });
    $id('boxRisk')?.classList.remove('lx-invalid-box');
    lxpDirty();
}
function toggleConditions() {
    const v = $id('rvRecommendation')?.value, box = $id('rvConditionsBox');
    if (box) box.style.display = v === 'approve-with-conditions' ? 'block' : 'none';
}
function collectAnalysis() {
    const checklist = {};
    document.querySelectorAll('[data-ck]').forEach(b => { checklist[b.dataset.ck] = b.checked; });
    const riskBtn = document.querySelector('#rvRisk button.active');
    const num = (id) => { const v = $id(id).value; return v === '' ? null : v; };
    return {
        riskLevel: riskBtn ? riskBtn.dataset.risk : null,
        recommendation: $id('rvRecommendation').value || null,
        legalAnalysis: $id('rvAnalysis').value.trim(),
        conditions: $id('rvConditions')?.value.trim() || '',
        reviewNotes: $id('rvNotes').value.trim(),
        creditLimit: num('rvCredit'), paymentTermsDays: num('rvTerms'), checklist
    };
}
function lxpMissing(a) {
    const m = [];
    if (!a.riskLevel) m.push(['boxRisk', 'Select a risk level']);
    if ((a.legalAnalysis || '').length < 30) m.push(['rvAnalysis', 'Write your legal analysis (at least 30 characters)']);
    if (!a.recommendation) m.push(['rvRecommendation', 'Choose a recommendation']);
    if (a.recommendation === 'approve-with-conditions' && !a.conditions) m.push(['rvConditions', 'List the conditions']);
    return m;
}
function lxpReady() {
    const box = $id('lxpReady'); if (!box || !$id('rvAnalysis')) return;
    const a = collectAnalysis(), miss = lxpMissing(a).map(x => x[1]);
    const items = [['Risk level', !!a.riskLevel], ['Legal analysis (30+ chars)', a.legalAnalysis.length >= 30], ['Recommendation', !!a.recommendation]];
    if (a.recommendation === 'approve-with-conditions') items.push(['Conditions listed', !!a.conditions]);
    box.innerHTML = items.map(([l, ok]) => `<div class="${ok ? 'ok' : ''}">${ok ? '✔' : '○'} ${l}</div>`).join('');
    const done = items.filter(i => i[1]).length;
    setText('rvProgress', `${done}/${items.length}`);
    setText('rvCount', a.legalAnalysis.length);
    const ck = [...document.querySelectorAll('[data-ck]')];
    return miss;
}

// ---------------- OPEN / CLOSE ----------------
async function openReview(id) {
    return lxGuard('open', async () => {
        let c = await API.get(`/contracts/${id}`);
        if (c.status === 'pending-review') {
            await API.put(`/contracts/${id}/start-review`, {});
            c = await API.get(`/contracts/${id}`);
        }
        renderReviewPage(c, c.status === 'in-review' ? 'edit' : 'view');
    });
}
async function viewContract(id) {
    return lxGuard('open', async () => {
        const c = await API.get(`/contracts/${id}`);
        renderReviewPage(c, 'view');
    });
}
async function closeReview(force) {
    if (!force && CT.mode === 'edit' && CT.dirty) {
        const leave = await lxConfirm({
            tone: 'warn', icon: 'warn', title: 'Unsaved changes',
            message: 'You have changes that were not saved as a draft. Leave without saving?',
            confirmText: 'Leave page', cancelText: 'Stay'
        });
        if (!leave) return;
    }
    CT.dirty = false; revokeBlobs();
    const back = CT.returnTab || 'tabQueue';
    CT.current = null;
    switchTab(back);
    loadLawyerDashboard();
}

// ---------------- ACTIONS (zote zimelindwa na lxGuard) ----------------
async function lxSaveDraft() {
    await API.put(`/contracts/${CT.current.id}/analysis`, collectAnalysis());
    CT.dirty = false;
    const s = $id('lxpSaveState');
    if (s) { s.classList.remove('dirty'); s.textContent = '✓ Draft saved ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
}
function lxpSave(btn) {
    return lxGuard('review-action', async () => { await lxSaveDraft(); lxToast('Draft saved', 'success'); }, btn, 'Saving…');
}

function lxpSend(btn) {
    return lxGuard('review-action', async () => {
        const c = CT.current, a = collectAnalysis(), miss = lxpMissing(a);
        if (miss.length) {
            miss.forEach(([id]) => { const el = $id(id); if (el) el.classList.add(el.tagName === 'DIV' ? 'lx-invalid-box' : 'lx-invalid'); });
            const first = $id(miss[0][0]); if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
            lxToast('⚠ ' + miss[0][1] + (miss.length > 1 ? ` (+${miss.length - 1} more)` : ''), 'error');
            return;
        }
        const ok = await lxConfirm({
            tone: 'question', title: 'Send to Manager?',
            message: 'The contract will go to the Manager with your legal opinion. You cannot edit it unless it is returned to you.',
            details: [['Contract', `${c.contractId} — ${c.party}`], ['Risk', RISK_META[a.riskLevel][0]], ['Recommendation', REC_LABEL[a.recommendation]]],
            confirmText: 'Yes, send', cancelText: 'Review again'
        });
        if (!ok) return;
        await lxSaveDraft();
        await API.put(`/contracts/${c.id}/send-to-manager`, {});
        CT.dirty = false; CT.returnTab = 'tabQueue';
        await lxSuccess({
            title: 'Sent to Manager', message: `${c.contractId} — ${c.party} has been sent for verification with your legal opinion.`,
            confirmText: 'Back to review queue'
        });
        closeReview(true);
    }, btn, 'Sending…');
}

function lxpChanges(kind, btn) {
    const reject = kind === 'reject';
    return lxGuard('review-action', async () => {
        const c = CT.current;
        const reason = await lxPrompt({
            tone: reject ? 'danger' : 'warn', icon: reject ? 'danger' : 'info',
            title: reject ? 'Reject this contract?' : 'Request changes from Finance',
            message: reject ? 'Explain why it is legally unacceptable. Finance can still edit and resubmit, or cancel the request.'
                : 'Tell Finance exactly what must be fixed. They will edit and resubmit.',
            input: { min: 10, label: 'Reason', placeholder: reject ? 'Reason for rejection…' : 'Missing clauses, wrong party details, unclear terms…' },
            confirmText: reject ? 'Reject contract' : 'Send back to Finance', cancelText: 'Cancel'
        });
        if (reason === null) return;
        await API.put(`/contracts/${c.id}/${reject ? 'reject' : 'request-changes'}`, { reason });
        CT.dirty = false; CT.returnTab = 'tabQueue';
        await lxSuccess({
            tone: reject ? 'danger' : 'info', icon: reject ? 'danger' : 'info',
            title: reject ? 'Contract rejected' : 'Sent back to Finance',
            message: `${c.contractId} — ${c.party}: Finance has been notified.`, confirmText: 'Back to review queue'
        });
        closeReview(true);
    }, btn, reject ? 'Rejecting…' : 'Sending…');
}

// ---------------- NAVIGATION ----------------
function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    const navTab = tabId === 'tabReview' ? 'tabQueue' : tabId;
    document.querySelectorAll('.sidebar-nav a[data-tab]').forEach(a => a.classList.toggle('active', a.dataset.tab === navTab));
    const target = $id(tabId);
    if (target) target.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (window.innerWidth <= 768) closeSidebar();
}

// onyo kabla ya kufunga ukurasa kama kuna mabadiliko ambayo hayajahifadhiwa
window.addEventListener('beforeunload', (e) => { if (CT.mode === 'edit' && CT.dirty && CT.current) { e.preventDefault(); e.returnValue = ''; } });