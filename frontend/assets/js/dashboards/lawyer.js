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

function showToast(message, type = 'success') {
    if (typeof Toast !== 'undefined' && typeof Toast[type] === 'function') Toast[type](message);
    else console.log(`[${type}] ${message}`);
}
// ================================================================
// ⚖️ CONTRACT WORKFLOW — Lawyer → Manager → CEO → Sales
// ================================================================
const CT = { all: [], overview: null, current: null, files: [], filter: { queue: 'all', approved: 'active' } };

const STATUS_META = {
    'pending-review':    ['New request', 'blue'],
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
    'requested': 'Request submitted for legal review', 'created': 'Contract drafted by Legal',
    'review-started': 'Legal started the review', 'sent-to-manager': 'Sent to Manager with legal opinion',
    'returned-to-sales': 'Returned to Sales for changes', 'resubmitted': 'Resubmitted by Sales',
    'manager-verified': 'Verified by Manager → sent to CEO', 'manager-returned': 'Returned to Legal by Manager',
    'ceo-approved': 'Approved by CEO', 'ceo-returned': 'Returned to Legal by CEO',
    'ceo-rejected': 'Rejected by CEO', 'linked-to-order': 'Attached to a post-paid order'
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
async function loadLawyerDashboard() {
    renderGreeting();
    try {
        const [ov, list] = await Promise.all([API.get('/contracts/overview'), API.get('/contracts')]);
        CT.overview = ov || null;
        CT.all = list || [];
        renderOverview();
        renderAllTabs();
        updateBadges();
    } catch (err) {
        showToast('⚠ ' + err.message, 'error');
        const box = $id('lxKpis');
        if (box) box.innerHTML = `<div class="lx-empty" style="grid-column:1/-1;">⚠ ${esc(err.message)}</div>`;
    }
}

function refreshAll() { loadLawyerDashboard().then(() => showToast('🔄 Refreshed', 'info')); }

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
        ['⏳', 'Awaiting my review', c.awaitingReview, c.newRequests ? `${c.newRequests} new from Sales` : 'Queue is clear', 'blue', "switchTab('tabQueue')"],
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
        ['📥', 'Sales request', c.newRequests, 'Waiting for Legal'],
        ['⚖️', 'Legal review', inReview, 'Being analysed'],
        ['🧾', 'Manager', c.pendingManager, 'Verification'],
        ['✍️', 'CEO', c.pendingCeo, 'Final approval'],
        ['✅', 'Approved', c.approved, 'Ready for post-paid']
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
    const rows = CT.all.filter(c => ['pending-manager', 'pending-ceo', 'changes-requested'].includes(c.status) && matches(c, q));
    $id('approvalContainer').innerHTML = contractTable(rows, 'No contracts are currently in the approval chain.');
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

// ---------------- DETAIL RENDERING ----------------
function infoRow(label, value) { return `<div class="info-row"><span class="label">${label}</span><span class="value">${value}</span></div>`; }

function factsHtml(c) {
    const attach = Array.isArray(c.attachments) && c.attachments.length
        ? c.attachments.map(a => `<a class="lx-file" href="${esc(a.data)}" download="${esc(a.name)}">📎 ${esc(a.name)}</a>`).join('')
        : '<span class="lx-muted">No documents attached</span>';
    const orders = (c.orders || []).length
        ? c.orders.map(o => `<span class="lx-pill blue">${esc(o.orderId)}</span>`).join(' ') : '';
    return `
        <div class="lx-chips">${esc(c.contractId)} ${pill(effStatus(c))} ${riskPill(c.riskLevel)}</div>
        ${c.returnReason && ['lawyer', 'sales'].includes(c.returnedTo || '') || (c.status === 'rejected' && c.returnReason)
            ? `<div class="lx-alert">↩️ <b>${c.status === 'rejected' ? 'Rejected' : 'Returned'} by ${esc(c.returnedBy || '—')}</b> (${fmtDate(c.returnedAt)}):<br>${esc(c.returnReason)}</div>` : ''}
        ${infoRow('Party', esc(c.party))}
        ${infoRow('Contract type', esc(c.type))}
        ${infoRow('Phone / Email', esc(c.customerPhone || '—') + ' · ' + esc(c.customerEmail || '—'))}
        ${infoRow('Contract value', fmtMoney(c.value))}
        ${infoRow('Credit limit', fmtMoney(c.creditLimit))}
        ${infoRow('Payment terms', c.paymentTermsDays ? c.paymentTermsDays + ' days after delivery' : '—')}
        ${infoRow('Validity', fmtDate(c.startDate) + ' → ' + fmtDate(c.endDate))}
        ${infoRow('Requested by', esc(c.requestedByName || '—') + ' · ' + fmtDate(c.requestedAt))}
        ${orders ? infoRow('Used on orders', orders) : ''}
        <div class="lx-block-title">Terms / details</div>
        <div class="lx-text">${esc(c.details || 'No details provided.')}</div>
        <div class="lx-block-title">Documents</div>
        <div class="lx-files">${attach}</div>`;
}

function timelineHtml(events) {
    if (!events || !events.length) return '<div class="lx-muted">No history yet.</div>';
    return `<div class="lx-timeline">${events.map(e => `
        <div class="lx-tl-item"><span class="lx-tl-dot"></span><div>
            <div class="lx-tl-text">${esc(ACTION_TEXT[e.action] || e.action)}</div>
            <div class="lx-tl-meta">${esc(e.actorName || '—')}${e.actorRole ? ' (' + esc(e.actorRole) + ')' : ''} · ${fmtDate(e.createdAt)}</div>
            ${e.note ? `<div class="lx-tl-note">${esc(e.note)}</div>` : ''}
        </div></div>`).join('')}</div>`;
}

// ---------------- VIEW (read-only) ----------------
async function viewContract(id) {
    try {
        const c = await API.get(`/contracts/${id}`);
        const rec = c.recommendation ? `<span class="lx-pill ${c.recommendation === 'not-recommended' ? 'red' : c.recommendation === 'approve' ? 'green' : 'orange'}">${REC_LABEL[c.recommendation]}</span>` : '—';
        const chk = c.checklist ? CHECKLIST.map(([k, l]) => `<div class="lx-check ro ${c.checklist[k] ? 'ok' : ''}">${c.checklist[k] ? '✔' : '✖'} ${esc(l)}</div>`).join('') : '';
        const analysis = (c.legalAnalysis || c.riskLevel) ? `
            <div class="lx-block-title">⚖️ Legal opinion</div>
            ${infoRow('Recommendation', rec)}
            <div class="lx-text">${esc(c.legalAnalysis || '—')}</div>
            ${c.conditions ? `<div class="lx-block-title">Conditions</div><div class="lx-text">${esc(c.conditions)}</div>` : ''}
            ${chk ? `<div class="lx-block-title">Checklist</div>${chk}` : ''}` : '';
        const notes = `${c.managerNotes ? `<div class="lx-block-title">Manager notes</div><div class="lx-text">${esc(c.managerNotes)}</div>` : ''}
                       ${c.ceoNotes ? `<div class="lx-block-title">CEO notes</div><div class="lx-text">${esc(c.ceoNotes)}</div>` : ''}`;
        setText('viewContractTitle', `📋 ${c.contractId} — ${c.party}`);
        $id('viewContractBody').innerHTML = `<div class="lx-two"><div>${factsHtml(c)}</div><div>${analysis}${notes}<div class="lx-block-title">History</div>${timelineHtml(c.events)}</div></div>`;
        $id('viewContractModal').classList.add('show');
    } catch (err) { showToast('⚠ ' + err.message, 'error'); }
}

// ---------------- REVIEW (edit) ----------------
async function openReview(id) {
    try {
        let c = await API.get(`/contracts/${id}`);
        if (c.status === 'pending-review') {
            await API.put(`/contracts/${id}/start-review`, {});
            c = await API.get(`/contracts/${id}`);
        }
        CT.current = c;
        const ck = c.checklist || {};
        setText('reviewModalTitle', `⚖️ Review — ${c.contractId}`);
        $id('contractReviewBody').innerHTML = `
        <div class="lx-two">
            <div>${factsHtml(c)}<div class="lx-block-title">History</div>${timelineHtml(c.events)}</div>
            <div class="lx-analysis">
                <div class="lx-block-title" style="margin-top:0;">1 · Risk assessment</div>
                <div class="lx-seg" id="rvRisk">
                    ${['low', 'medium', 'high'].map(r => `<button type="button" class="${c.riskLevel === r ? 'active ' + r : r}" data-risk="${r}" onclick="pickRisk('${r}')">${RISK_META[r][0]}</button>`).join('')}
                </div>
                <div class="lx-block-title">2 · Legal checklist <span id="rvProgress" class="lx-muted"></span></div>
                ${CHECKLIST.map(([k, l]) => `<label class="lx-check"><input type="checkbox" data-ck="${k}" ${ck[k] ? 'checked' : ''} onchange="updateChecklistProgress()"><span>${esc(l)}</span></label>`).join('')}
                <div class="lx-block-title">3 · Legal analysis <span class="lx-req">required</span></div>
                <textarea id="rvAnalysis" placeholder="Key findings: obligations, risks, missing clauses, enforceability, what the company is exposed to…">${esc(c.legalAnalysis || '')}</textarea>
                <div class="lx-block-title">4 · Recommendation <span class="lx-req">required</span></div>
                <select id="rvRecommendation" onchange="toggleConditions()">
                    <option value="">— Select —</option>
                    ${Object.entries(REC_LABEL).map(([v, l]) => `<option value="${v}" ${c.recommendation === v ? 'selected' : ''}>${l}</option>`).join('')}
                </select>
                <div id="rvConditionsBox" style="display:none;">
                    <label class="lx-lbl">Conditions to be met</label>
                    <textarea id="rvConditions" style="min-height:70px;" placeholder="e.g. Bank guarantee of 20%, max 30 days payment, penalty 2% per month…">${esc(c.conditions || '')}</textarea>
                </div>
                <div class="lx-grid2">
                    <div><label class="lx-lbl">Approved credit limit (TSh)</label><input type="number" id="rvCredit" min="0" value="${c.creditLimit ? Number(c.creditLimit) : ''}"></div>
                    <div><label class="lx-lbl">Payment terms (days)</label><input type="number" id="rvTerms" min="0" value="${c.paymentTermsDays || ''}"></div>
                </div>
                <label class="lx-lbl">Short comment for Manager &amp; CEO</label>
                <input type="text" id="rvNotes" maxlength="250" value="${esc(c.reviewNotes || '')}" placeholder="One-line summary of your opinion">
                <div id="reviewStatus" class="status-msg"></div>
            </div>
        </div>`;
        toggleConditions();
        updateChecklistProgress();
        $id('contractReviewModal').classList.add('show');
    } catch (err) { showToast('⚠ ' + err.message, 'error'); }
}

function pickRisk(r) {
    document.querySelectorAll('#rvRisk button').forEach(b => { b.className = b.dataset.risk === r ? 'active ' + r : b.dataset.risk; });
}
function toggleConditions() {
    const v = $id('rvRecommendation')?.value;
    const box = $id('rvConditionsBox');
    if (box) box.style.display = v === 'approve-with-conditions' ? 'block' : 'none';
}
function updateChecklistProgress() {
    const boxes = document.querySelectorAll('[data-ck]');
    const done = [...boxes].filter(b => b.checked).length;
    setText('rvProgress', `(${done}/${boxes.length})`);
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
        creditLimit: num('rvCredit'), paymentTermsDays: num('rvTerms'),
        checklist
    };
}
function reviewMsg(text, type) {
    const el = $id('reviewStatus');
    if (el) { el.className = 'status-msg ' + (type || ''); el.textContent = text; }
}

async function saveAnalysisDraft(silent) {
    if (!CT.current) return false;
    try {
        await API.put(`/contracts/${CT.current.id}/analysis`, collectAnalysis());
        if (!silent) { reviewMsg('✓ Draft saved', 'success'); showToast('💾 Draft saved', 'success'); }
        return true;
    } catch (err) { reviewMsg('⚠ ' + err.message, 'error'); return false; }
}

async function sendToManagerAction() {
    if (!CT.current) return;
    if (!confirm('Send this contract with your legal opinion to the Manager? You will not be able to edit it afterwards unless it is returned.')) return;
    const btn = $id('rvSendBtn'); btn.disabled = true;
    try {
        if (!(await saveAnalysisDraft(true))) return;
        await API.put(`/contracts/${CT.current.id}/send-to-manager`, {});
        showToast('✅ Sent to Manager', 'success');
        closeModal('contractReviewModal');
        await loadLawyerDashboard();
    } catch (err) { reviewMsg('⚠ ' + err.message, 'error'); }
    finally { btn.disabled = false; }
}

function openReturnModal() {
    $id('returnReason').value = '';
    $id('returnStatus').textContent = '';
    $id('returnContractModal').classList.add('show');
}
async function confirmReturnToSales() {
    const reason = $id('returnReason').value.trim();
    const st = $id('returnStatus');
    if (reason.length < 10) { st.className = 'status-msg error'; st.textContent = '⚠ Give a clear reason (at least 10 characters).'; return; }
    try {
        await API.put(`/contracts/${CT.current.id}/return-to-sales`, { reason });
        showToast('↩️ Returned to Sales', 'success');
        closeModal('returnContractModal'); closeModal('contractReviewModal');
        await loadLawyerDashboard();
    } catch (err) { st.className = 'status-msg error'; st.textContent = '⚠ ' + err.message; }
}

// ---------------- NEW CONTRACT ----------------
function openNewContractModal() {
    CT.files = [];
    ['ncParty', 'ncPhone', 'ncEmail', 'ncValue', 'ncCredit', 'ncTerms', 'ncStart', 'ncEnd', 'ncDetails'].forEach(id => { $id(id).value = ''; });
    $id('ncType').selectedIndex = 0;
    $id('ncFiles').value = '';
    $id('ncFileList').innerHTML = '';
    $id('ncStatus').textContent = '';
    onContractTypeChange();
    $id('newContractModal').classList.add('show');
}
function onContractTypeChange() {
    const opt = $id('ncType').selectedOptions[0];
    $id('ncPostpaidBox').style.display = opt && opt.dataset.cat === 'postpaid' ? 'grid' : 'none';
}
function handleContractFiles(e) {
    const files = [...e.target.files];
    CT.files = [];
    $id('ncFileList').innerHTML = '';
    if (files.length > 5) { showToast('Maximum 5 files', 'error'); e.target.value = ''; return; }
    files.forEach(f => {
        if (f.size > 5 * 1024 * 1024) { showToast(`${f.name} is larger than 5 MB`, 'error'); return; }
        const r = new FileReader();
        r.onload = (ev) => {
            CT.files.push({ name: f.name, type: f.type, size: f.size, data: ev.target.result });
            $id('ncFileList').innerHTML += `<span class="lx-file">📎 ${esc(f.name)} <small>(${Math.round(f.size / 1024)} KB)</small></span>`;
        };
        r.readAsDataURL(f);
    });
}
async function submitNewContract() {
    const st = $id('ncStatus'), btn = $id('ncSubmitBtn');
    const opt = $id('ncType').selectedOptions[0];
    const party = $id('ncParty').value.trim();
    if (!party) { st.className = 'status-msg error'; st.textContent = '⚠ Party / customer name is required'; return; }
    const s = $id('ncStart').value, e = $id('ncEnd').value;
    if (s && e && e < s) { st.className = 'status-msg error'; st.textContent = '⚠ End date must be after start date'; return; }
    btn.disabled = true; st.className = 'status-msg'; st.textContent = '⏳ Saving…';
    try {
        await API.post('/contracts', {
            type: opt.value, category: opt.dataset.cat, party,
            customerPhone: $id('ncPhone').value.trim(), customerEmail: $id('ncEmail').value.trim(),
            value: $id('ncValue').value, creditLimit: $id('ncCredit').value, paymentTermsDays: $id('ncTerms').value,
            startDate: s || null, endDate: e || null, details: $id('ncDetails').value.trim(),
            attachments: CT.files
        });
        showToast('✅ Contract created — ready for your review', 'success');
        closeModal('newContractModal');
        await loadLawyerDashboard();
        switchTab('tabQueue');
    } catch (err) { st.className = 'status-msg error'; st.textContent = '⚠ ' + err.message; }
    finally { btn.disabled = false; }
}

// ---------------- NAVIGATION ----------------
function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.sidebar-nav a[data-tab]').forEach(a => a.classList.toggle('active', a.dataset.tab === tabId));
    const target = $id(tabId);
    if (target) target.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (window.innerWidth <= 768) closeSidebar();
}