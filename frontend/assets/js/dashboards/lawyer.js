// ================================================================
// MAK DC INVESTMENT — LAWYER DASHBOARD (API-Based)
// ================================================================

let currentUser = null;
let currentProfilePic = null;
let legalContracts = [];
let resubmittingContractId = null;
  
document.addEventListener('DOMContentLoaded', async function() {
    if (!protectPage('Lawyer', 'Sales', 'SuperAdmin', 'CEO', 'Manager')) return;
    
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
    setText('sidebarUserRole', `⚖️ ${user.role}`);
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

async function loadLawyerDashboard() {
    const role = currentUser?.role;
    const sales = role === 'Sales';
    const intakePanel = document.getElementById('contractIntakePanel');
    if (intakePanel) intakePanel.hidden = !['Sales', 'SuperAdmin'].includes(role);
    const shortcut = document.getElementById('newContractShortcut');
    if (shortcut) shortcut.style.display = sales || role === 'SuperAdmin' ? '' : 'none';
    const salesLink = document.getElementById('salesDashboardLink');
    if (salesLink) salesLink.style.display = sales ? '' : 'none';
    setText('legalWelcomeTitle', sales ? 'Mikataba na malipo ya postpaid' : `Karibu, ${currentUser?.fullName || 'Legal Workspace'}`);
    setText('legalWelcomeText', sales
        ? 'Wasilisha mkataba wa mteja kwa ukaguzi. Baada ya idhini ya CEO, mkataba utaonekana kwenye fomu ya order ya postpaid.'
        : 'Kagua mikataba, toa maoni ya kisheria na fuatilia mnyororo wa idhini wa Manager na CEO.');
    const title = document.getElementById('contractFormTitle');
    if (title && sales) title.textContent = '📝 Wasilisha mkataba kwa ukaguzi';
    try {
        legalContracts = await API.getContracts();
        renderContractOverview();
    } catch (err) {
        setText('statTotalContracts', '—');
        setText('statPendingReview', '—');
        setText('statApproved', '—');
        setText('statSigned', '—');
        const container = document.getElementById('contractsContainer');
        if (container) container.innerHTML = `<div class="contract-empty">Imeshindikana kupakia mikataba: ${esc(err.message)}</div>`;
        showToast('Imeshindikana kupakia mikataba: ' + err.message, 'error');
    }
}

const contractStatusLabels = {
    'pending-review': 'Inasubiri mwanasheria',
    'manager-review': 'Inasubiri Manager',
    'ceo-review': 'Inasubiri CEO',
    approved: 'Imeidhinishwa na CEO',
    'returned-to-sales': 'Imerudishwa Sales',
    'returned-to-lawyer': 'Imerudishwa kwa mwanasheria',
    'returned-to-manager': 'Imerudishwa kwa Manager'
};

function renderContractOverview() {
    const contracts = Array.isArray(legalContracts) ? legalContracts : [];
    setText('statTotalContracts', contracts.length);
    setText('statPendingReview', contracts.filter(c => c.status === 'pending-review').length);
    setText('statApproved', contracts.filter(c => ['manager-review', 'ceo-review'].includes(c.status)).length);
    setText('statSigned', contracts.filter(c => c.status === 'approved').length);
    setText('navContractsBadge', contracts.length);
    setText('contractsBadge', contracts.length);
    setText('contractListBadge', contracts.length);

    const container = document.getElementById('contractsContainer');
    if (!container) return;
    if (!contracts.length) {
        container.innerHTML = '<div class="contract-empty">Bado hakuna mkataba. Mikataba mipya itaonekana hapa baada ya Sales kuiwasilisha.</div>';
        return;
    }
    container.innerHTML = contracts.map(contract => renderContractCard(contract)).join('');
}

function renderContractCard(contract) {
    const role = currentUser?.role;
    const status = contractStatusLabels[contract.status] || contract.status;
    const reviewStage = role === 'Lawyer' && ['pending-review', 'returned-to-lawyer'].includes(contract.status)
        ? 'legal-review'
        : role === 'Manager' && ['manager-review', 'returned-to-manager'].includes(contract.status)
            ? 'manager-review'
            : role === 'CEO' && contract.status === 'ceo-review' ? 'ceo-review' : null;
    const canReview = reviewStage || role === 'SuperAdmin' && ['pending-review', 'manager-review', 'ceo-review'].includes(contract.status);
    const buttons = canReview ? `
        <div class="contract-actions">
            <button class="contract-action" onclick="submitContractReview('${esc(contract.contractId)}','approve','${reviewStage || reviewStageForStatus(contract.status)}')">Endeleza hatua</button>
            <button class="contract-action return" onclick="submitContractReview('${esc(contract.contractId)}','return','${reviewStage || reviewStageForStatus(contract.status)}')">Rudisha marekebisho</button>
        </div>` : '';
    const resubmit = ['Sales', 'SuperAdmin'].includes(role) && contract.status === 'returned-to-sales'
        ? `<button class="contract-action secondary" onclick="openContractForResubmission('${esc(contract.contractId)}')">Hariri na tuma tena</button>` : '';
    const history = (contract.reviews || []).map(item => {
        const date = new Date(item.createdAt).toLocaleString('sw-TZ');
        return `<div><b>${esc(item.actor?.fullName || item.actorRole)}</b> · ${esc(item.action)} · ${esc(date)}<br>${esc(item.comments)}</div>`;
    }).join('');
    const orders = (contract.orders || []).map(order => esc(order.orderId)).join(', ');
    return `<article class="contract-card">
        <div class="contract-card-head">
            <div><h3>${esc(contract.contractId)} · ${esc(contract.party)}</h3>
                <div class="contract-meta">${esc(contract.type)} · ${contract.value !== null && contract.value !== undefined ? `TSh ${Number(contract.value).toLocaleString()}` : 'Thamani haijawekwa'} · Imetumwa ${esc(new Date(contract.createdAt).toLocaleDateString('sw-TZ'))}</div>
            </div>
            <span class="contract-status">${esc(status)}</span>
        </div>
        <div class="contract-card-details">${esc(contract.details || '')}</div>
        ${contract.hasDocument ? `<div class="contract-actions"><button class="contract-action secondary" onclick="downloadContractDocument('${esc(contract.contractId)}','${esc(contract.documentName || 'contract')}')">⬇ Pakua ${esc(contract.documentName || 'mkataba')}</button>${orders ? `<span class="contract-meta">Orders: ${orders}</span>` : ''}</div>` : ''}
        ${canReview ? `<textarea class="contract-comment" id="contract-comment-${esc(contract.contractId)}" placeholder="Andika maoni ya ukaguzi; yaonekane kwa hatua zinazofuata...">${esc(reviewNotesForRole(contract, role))}</textarea>` : ''}
        ${buttons}${resubmit}
        ${history ? `<div class="contract-history"><b>Historia ya ukaguzi</b>${history}</div>` : ''}
    </article>`;
}

function reviewStageForStatus(status) {
    if (status === 'pending-review' || status === 'returned-to-lawyer') return 'legal-review';
    if (status === 'manager-review' || status === 'returned-to-manager') return 'manager-review';
    return 'ceo-review';
}

function reviewNotesForRole(contract, role) {
    if (role === 'Lawyer') return contract.reviewNotes || '';
    if (role === 'Manager') return contract.managerNotes || '';
    return contract.ceoNotes || '';
}

function focusContractForm() {
    document.getElementById('contractIntakePanel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('contractParty')?.focus({ preventScroll: true });
}

async function submitContract() {
    const file = document.getElementById('contractDocument')?.files?.[0];
    if (!resubmittingContractId && !file) return showToast('Ambatisha faili la mkataba kabla ya kuendelea.', 'error');
    if (file && file.size > 8 * 1024 * 1024) return showToast('Faili limezidi kiwango cha 8 MB.', 'error');
    const button = document.getElementById('submitContractButton');
    if (button) button.disabled = true;
    try {
        const payload = {
            type: document.getElementById('contractType').value,
            party: document.getElementById('contractParty').value.trim(),
            value: document.getElementById('contractValue').value || null,
            startDate: document.getElementById('contractStart').value || null,
            endDate: document.getElementById('contractEnd').value || null,
            details: document.getElementById('contractDetails').value.trim()
        };
        if (file) {
            const documentType = documentTypeFromName(file.name);
            if (!documentType) throw new Error('Tumia faili la PDF, DOC au DOCX pekee.');
            payload.documentData = await readFileAsDataUrl(file);
            payload.documentName = file.name;
            payload.documentData = payload.documentData.replace(/^data:[^;,]*/, `data:${documentType}`);
            payload.documentType = documentType;
        }
        if (resubmittingContractId) await API.resubmitContract(resubmittingContractId, payload);
        else await API.createContract(payload);
        clearContractForm();
        await loadLawyerDashboard();
        showToast('Mkataba umetumwa kwa ukaguzi.', 'success');
    } catch (err) {
        showToast('Imeshindikana kuwasilisha mkataba: ' + err.message, 'error');
    } finally {
        if (button) button.disabled = false;
    }
}

function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Faili halikuweza kusomwa.'));
        reader.readAsDataURL(file);
    });
}

function documentTypeFromName(name) {
    const ext = name.split('.').pop().toLowerCase();
    return ext === 'pdf' ? 'application/pdf'
        : ext === 'doc' ? 'application/msword'
            : ext === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : '';
}

function clearContractForm() {
    resubmittingContractId = null;
    ['contractParty', 'contractValue', 'contractStart', 'contractEnd', 'contractDetails', 'contractDocument'].forEach(id => {
        const field = document.getElementById(id);
        if (field) field.value = '';
    });
    const button = document.getElementById('submitContractButton');
    if (button) button.textContent = '📤 Tuma kwa mwanasheria';
    setText('contractCurrentDocument', '');
}

function openContractForResubmission(contractId) {
    const contract = legalContracts.find(item => item.contractId === contractId);
    if (!contract) return showToast('Mkataba haujapatikana. Pakia upya ukurasa.', 'error');
    resubmittingContractId = contractId;
    setInputValue('contractType', contract.type);
    setInputValue('contractParty', contract.party);
    setInputValue('contractValue', contract.value);
    setInputValue('contractStart', contract.startDate?.slice(0, 10));
    setInputValue('contractEnd', contract.endDate?.slice(0, 10));
    setInputValue('contractDetails', contract.details);
    setText('contractCurrentDocument', `Faili la sasa: ${contract.documentName || 'mkataba'}. Weka faili jipya kama umebadilisha mkataba.`);
    setText('submitContractButton', '📤 Tuma tena kwa mwanasheria');
    focusContractForm();
}

async function submitContractReview(contractId, action, stage) {
    const notes = document.getElementById(`contract-comment-${contractId}`)?.value.trim();
    if (!notes || notes.length < 3) return showToast('Andika maoni ya ukaguzi kabla ya kuendelea.', 'error');
    try {
        await API.reviewContract(contractId, stage, { action, notes });
        await loadLawyerDashboard();
        showToast(action === 'approve' ? 'Mkataba umepelekwa hatua inayofuata.' : 'Mkataba umerejeshwa kwa marekebisho.', 'success');
    } catch (err) {
        showToast('Hatua haijakamilika: ' + err.message, 'error');
    }
}

async function downloadContractDocument(contractId, fileName) {
    try {
        const response = await fetch(`${CONFIG.API_URL}/contracts/${encodeURIComponent(contractId)}/document`, {
            headers: { Authorization: `Bearer ${Auth.getToken()}` }
        });
        if (!response.ok) {
            const data = await response.json().catch(() => null);
            throw new Error(data?.error || `HTTP ${response.status}`);
        }
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.click();
        URL.revokeObjectURL(url);
    } catch (err) {
        showToast('Imeshindikana kupakua mkataba: ' + err.message, 'error');
    }
}

function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    const targetTab = document.getElementById(tabId);
    if (targetTab) targetTab.classList.add('active');
    const targetBtn = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
    if (targetBtn) targetBtn.classList.add('active');
    if (window.innerWidth <= 768) closeSidebar();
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

async function refreshAll() {
    await loadLawyerDashboard();
    showToast('Taarifa za mikataba zimehuishwa.', 'info');
}

function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function showToast(message, type = 'success') {
    if (typeof Toast !== 'undefined' && typeof Toast[type] === 'function') Toast[type](message);
    else console.log(`[${type}] ${message}`);
}