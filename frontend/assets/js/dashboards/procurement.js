let currentUser = null;
let currentProfilePic = null;
let currentViewRequest = null;
let lastSeenMessageCount = {};
let unreadMessageCount = 0;

document.addEventListener('DOMContentLoaded', async function() {
    if (!protectPage('Procurement', 'SuperAdmin', 'CEO', 'Manager')) return;
    
    currentUser = Auth.getUser();
    
    renderProcurementProfile();
    initSidebar();
    await Promise.all([loadProcurementDashboard(), loadDashboardOverview()]);
    setTimeout(() => {
        checkNewMessages();
        setInterval(checkNewMessages, 30000);
    }, 1500);
});
function renderProcurementProfile() {
    const user = Auth.getUser();
    if (!user) return;
    
    const initials = (user.fullName || 'PO')
        .split(' ')
        .map(n => n[0])
        .join('')
        .substring(0, 2)
        .toUpperCase();
    
    currentProfilePic = user.profilePic || null;
    
    // Sidebar
    setText('sidebarUserName', user.fullName || 'Procurement Officer');
    setText('sidebarUserRole', '📦 ' + (user.department || 'Procurement & Store'));
    setAvatar('sidebarUserAvatar', user.profilePic, initials);
    
    // Header Dropdown
    setText('udName', user.fullName || 'Procurement Officer');
    setText('udRole', '📦 ' + (user.department || 'Procurement & Store'));
    setAvatar('udAvatar', user.profilePic, initials);
    
    // Dropdown Panel
    setText('udpName', user.fullName || 'Procurement Officer');
    setText('udpRole', '📦 ' + (user.department || 'Procurement & Store'));
    setText('udpEmail', user.email || '—');
    setText('udpPhone', user.phone || '—');
    setText('udpDepartment', user.department || 'Procurement & Store');
    setText('udpEmployeeId', user.employeeId || '—');
    setAvatar('udpPic', user.profilePic, initials);
}
function initSidebar() {
    const firstParent = document.querySelector('.sidebar-nav-parent');
    if (firstParent) {
        const submenu = firstParent.nextElementSibling;
        if (submenu) submenu.classList.add('open');
    }
}
let reportTrendChartInstance = null;
let reportStatusChartInstance = null;
let reportStockChartInstance = null;
let reportAssetChartInstance = null;
let currentMasterReport = null;
function toggleCustomDateRange() {
    const type = document.getElementById('masterPeriodType').value;
    const customDiv = document.getElementById('customDateRange');
    if (type === 'custom') {
        customDiv.style.display = 'flex';
    } else {
        customDiv.style.display = 'none';
    }
}
async function loadMasterReport() {
    const narrativeEl = document.getElementById('reportNarrativeText');
    const kpiGrid = document.getElementById('reportKPIGrid');
    const tableBody = document.getElementById('reportSummaryTable');
    const dateBadge = document.getElementById('reportDateBadge');
    
    if (!kpiGrid) return;

    const periodType = document.getElementById('masterPeriodType').value;
    narrativeEl.innerHTML = '⏳ Inachambua data... Tafadhali subiri.';
    kpiGrid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:20px; color:#64748b;">⏳ Loading metrics...</div>';
    dateBadge.textContent = '📅 Generating...';

    let params = {};
    if (periodType === 'custom') {
        const from = document.getElementById('masterDateFrom').value;
        const to = document.getElementById('masterDateTo').value;
        if (!from || !to) {
            showToast('Chagua tarehe za mwanzo na mwisho.', 'warning');
            return;
        }
        params = { from, to };
    } else {
        params = { period: periodType };
    }

    try {
        // 1. Vuta data zote kutoka API (Procurement, Stock, Assets, Tenders)
        const [procRequests, stockItems, assets, tenders] = await Promise.all([
            API.getProcurementRequests('/all').catch(() => []),
            API.getStockItems().catch(() => []),
            API.getAssets().catch(() => []),
            API.getTenders().catch(() => [])
        ]);

        // 2. Hesabu Takwimu
        let totalProcValue = 0;
        let pendingCount = 0;
        let approvedCount = 0;
        let paidCount = 0;
        
        procRequests.forEach(r => {
            totalProcValue += Number(r.total_amount || 0);
            if (r.status.includes('pending')) pendingCount++;
            else if (r.status === 'approved') approvedCount++;
            else if (r.status === 'paid' || r.status === 'completed') paidCount++;
        });

        let totalStockValue = 0;
        let lowStockCount = 0;
        stockItems.forEach(item => {
            totalStockValue += (Number(item.quantity) * Number(item.unit_price));
            if (Number(item.quantity) <= Number(item.min_stock_level)) lowStockCount++;
        });

        let totalAssetValue = 0;
        assets.forEach(a => totalAssetValue += Number(a.current_value || 0));

        const wonTenders = tenders.filter(t => t.status === 'won').length;

        currentMasterReport = { totalProcValue, pendingCount, stockItems, assets, procRequests };

        // 3. Update Tarehe kwenye Badge
        dateBadge.textContent = '📅 ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

        // 4. Tunga Maelezo (Narrative kwa Kiswahili)
        const narrativeText = `
            Katika kipindi hiki, Idara ya Manunuzi imeshughulikia jumla ya maombi yenye thamani ya <strong>TSh ${totalProcValue.toLocaleString()}</strong>. 
            Kati ya maombi hayo, <strong>${pendingCount}</strong> bado yanasubiri idhini, <strong>${approvedCount}</strong> yameidhinishwa tayari kwa ajili ya ununuzi, na <strong>${paidCount}</strong> yameshalipwa kikamilifu. 
            <br><br>
            Kwa upande wa Ghala (Store), kwa sasa kuna bidhaa zenye thamani ya <strong>TSh ${totalStockValue.toLocaleString()}</strong>. Hata hivyo, kuna <strong>${lowStockCount}</strong> bidhaa ambazo ziko chini ya kiwango cha chini (Low Stock) — hivyo inashauriwa kufanya manunuzi ya haraka ili kuzuia uhaba.
            <br><br>
            Mali za Kampuni (Fixed Assets) zina thamani ya jumla ya <strong>TSh ${totalAssetValue.toLocaleString()}</strong>. Aidha, kati ya zabuni (Tenders) zilizowasilishwa, <strong>${wonTenders}</strong> zimeshinda, jambo linaloonyesha ufanisi wa timu ya manunuzi katika kukamata fursa za kibiashara.
        `;

        narrativeEl.innerHTML = narrativeText;

        // 5. Jaza KPI Cards
        kpiGrid.innerHTML = `
            <div class="report-kpi-card" style="border-left-color: #f59e0b;">
                <span class="report-kpi-icon">📋</span>
                <div class="report-kpi-value">${procRequests.length}</div>
                <div class="report-kpi-label">Total Requests</div>
                <div class="report-kpi-sub">TSh ${totalProcValue.toLocaleString()}</div>
            </div>
            <div class="report-kpi-card" style="border-left-color: #dc2626;">
                <span class="report-kpi-icon">⚠️</span>
                <div class="report-kpi-value">${lowStockCount}</div>
                <div class="report-kpi-label">Low Stock Items</div>
                <div class="report-kpi-sub">Needs immediate re-order</div>
            </div>
            <div class="report-kpi-card" style="border-left-color: #3b82f6;">
                <span class="report-kpi-icon">📦</span>
                <div class="report-kpi-value">TSh ${totalStockValue.toLocaleString()}</div>
                <div class="report-kpi-label">Store Value</div>
                <div class="report-kpi-sub">${stockItems.length} unique items</div>
            </div>
            <div class="report-kpi-card" style="border-left-color: #16a34a;">
                <span class="report-kpi-icon">🏷️</span>
                <div class="report-kpi-value">TSh ${totalAssetValue.toLocaleString()}</div>
                <div class="report-kpi-label">Asset Value</div>
                <div class="report-kpi-sub">${assets.length} registered assets</div>
            </div>
        `;

        // 6. Jenga Jedwali la Muhtasari
        tableBody.innerHTML = `
            <tr>
                <td><strong>Procurement Requests</strong></td>
                <td>${procRequests.length}</td>
                <td>TSh ${totalProcValue.toLocaleString()}</td>
                <td><span style="color:#16a34a; font-weight:700;">${paidCount} Paid</span> • <span style="color:#f59e0b; font-weight:700;">${pendingCount} Pending</span></td>
            </tr>
            <tr>
                <td><strong>Store Inventory</strong></td>
                <td>${stockItems.length}</td>
                <td>TSh ${totalStockValue.toLocaleString()}</td>
                <td><span style="color:#dc2626; font-weight:700;">${lowStockCount} Low Stock Alerts</span></td>
            </tr>
            <tr>
                <td><strong>Fixed Assets</strong></td>
                <td>${assets.length}</td>
                <td>TSh ${totalAssetValue.toLocaleString()}</td>
                <td>${assets.filter(a => a.status === 'In Maintenance').length} in maintenance</td>
            </tr>
            <tr>
                <td><strong>Tenders</strong></td>
                <td>${tenders.length}</td>
                <td>—</td>
                <td><span style="color:#16a34a; font-weight:700;">${wonTenders} Won</span></td>
            </tr>
        `;

        // 7. Chora Grafu (Charts)
        renderReportTrendChart(procRequests);
        renderReportStatusChart(pendingCount, approvedCount, paidCount);
        renderReportStockChart(stockItems, lowStockCount);
        renderReportAssetChart(assets);

    } catch (err) {
        console.error(err);
        narrativeEl.innerHTML = `❌ Imeshindwa kupata taarifa: ${err.message}`;
    }
}

// ================================================================
// CHART RENDERING FUNCTIONS (Kuchora Grafu)
// ================================================================

function renderReportTrendChart(requests) {
    const ctx = document.getElementById('reportTrendChart');
    if (!ctx) return;
    if (reportTrendChartInstance) reportTrendChartInstance.destroy();

    // Panga maombi kwa siku 7 zilizopita
    const last7Days = [...Array(7)].map((_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    });

    const counts = last7Days.map(dateStr => {
        return requests.filter(r => {
            if (!r.created_at) return false;
            const rDate = new Date(r.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
            return rDate === dateStr;
        }).length;
    });

    reportTrendChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: last7Days,
            datasets: [{
                label: 'Requests Created',
                data: counts,
                borderColor: '#01579B',
                backgroundColor: 'rgba(1,87,155,0.1)',
                tension: 0.4,
                fill: true,
                pointBackgroundColor: '#f59e0b',
                pointRadius: 5
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, ticks: { stepSize: 1 }, grid: { color: '#f1f5f9' } },
                x: { grid: { display: false } }
            }
        }
    });
}

function renderReportStatusChart(pending, approved, paid) {
    const ctx = document.getElementById('reportStatusChart');
    if (!ctx) return;
    if (reportStatusChartInstance) reportStatusChartInstance.destroy();

    reportStatusChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Pending', 'Approved', 'Paid'],
            datasets: [{
                data: [pending, approved, paid],
                backgroundColor: ['#f59e0b', '#16a34a', '#3b82f6'],
                borderWidth: 3,
                borderColor: '#ffffff'
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false, cutout: '65%',
            plugins: { legend: { position: 'bottom', labels: { font: { size: 11, weight: '600' }, padding: 10 } } }
        }
    });
}

function renderReportStockChart(stockItems, lowStockCount) {
    const ctx = document.getElementById('reportStockChart');
    if (!ctx) return;
    if (reportStockChartInstance) reportStockChartInstance.destroy();

    const inStock = stockItems.length - lowStockCount;
    const outOfStock = stockItems.filter(i => Number(i.quantity) === 0).length;

    reportStockChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['In Stock', 'Low Stock', 'Out of Stock'],
            datasets: [{
                data: [inStock, lowStockCount, outOfStock],
                backgroundColor: ['#22c55e', '#f59e0b', '#dc2626'],
                borderRadius: 6
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
        }
    });
}

function renderReportAssetChart(assets) {
    const ctx = document.getElementById('reportAssetChart');
    if (!ctx) return;
    if (reportAssetChartInstance) reportAssetChartInstance.destroy();

    const active = assets.filter(a => a.status === 'Active').length;
    const maintenance = assets.filter(a => a.status === 'In Maintenance').length;
    const retired = assets.filter(a => a.status === 'Retired' || a.status === 'Disposed').length;

    reportAssetChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Active', 'In Maintenance', 'Retired'],
            datasets: [{
                data: [active, maintenance, retired],
                backgroundColor: ['#16a34a', '#f59e0b', '#dc2626'],
                borderWidth: 3,
                borderColor: '#ffffff'
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false, cutout: '65%',
            plugins: { legend: { position: 'bottom', labels: { font: { size: 11, weight: '600' }, padding: 10 } } }
        }
    });
}

// ================================================================
// PRINT PDF FUNCTION
// ================================================================
function printMasterReport() {
    if (!currentMasterReport) {
        showToast('Tafadhali tengeneza ripoti kwanza.', 'warning');
        return;
    }

    const d = currentMasterReport;
    const html = `
        <html>
        <head>
            <title>Procurement Executive Report - MAK DC</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 30px; color: #333; }
                .header { text-align: center; border-bottom: 3px solid #01579B; padding-bottom: 15px; margin-bottom: 25px; }
                .header h1 { margin: 0; font-size: 22px; color: #01579B; }
                .header p { margin: 5px 0; font-size: 13px; color: #666; }
                .narrative { background: #f0fdf4; border-left: 4px solid #16a34a; padding: 20px; margin-bottom: 25px; font-size: 14px; line-height: 1.8; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                th, td { border: 1px solid #ddd; padding: 10px; text-align: left; font-size: 12px; }
                th { background: #f1f5f9; color: #01579B; }
                .footer { text-align: center; font-size: 11px; color: #888; margin-top: 30px; border-top: 1px solid #eee; padding-top: 10px; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>MAK DC INVESTMENT COMPANY LTD</h1>
                <p>Procurement & Store Department — Executive Report</p>
                <p>Generated on ${new Date().toLocaleString()} by ${Auth.getUser().fullName}</p>
            </div>
            <div class="narrative" id="printNarrative">${document.getElementById('reportNarrativeText').innerHTML}</div>
            
            <!-- Jedwali la Muhtasari -->
            <h3>Detailed Summary</h3>
            <table>
                <thead>
                    <tr><th>Category</th><th>Total Count</th><th>Total Value (TSh)</th><th>Notes</th></tr>
                </thead>
                <tbody>
                    ${document.getElementById('reportSummaryTable').innerHTML}
                </tbody>
            </table>

            <div class="footer">
                This is a computer-generated document. No signature required.<br>
                MAK DC Investment Company LTD &copy; ${new Date().getFullYear()}
            </div>
        </body>
        </html>
    `;
    const printWindow = window.open('', '_blank', 'width=900,height=700');
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
}
// ================================================================
// CHANGE PASSWORD
// ================================================================
function openChangePasswordModal() {
    document.getElementById('cpCurrentPassword').value = '';
    document.getElementById('cpNewPassword').value = '';
    document.getElementById('cpConfirmPassword').value = '';
    document.getElementById('cpStatusMsg').className = 'status-msg';
    document.getElementById('cpStatusMsg').textContent = '';
    document.getElementById('changePasswordModal').classList.add('show');
}

async function submitChangePassword() {
    const currentPassword = document.getElementById('cpCurrentPassword').value;
    const newPassword = document.getElementById('cpNewPassword').value;
    const confirmPassword = document.getElementById('cpConfirmPassword').value;
    const statusDiv = document.getElementById('cpStatusMsg');
    const saveBtn = document.getElementById('cpSaveBtn');
    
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
        
        if (!response.ok) throw new Error(data.error || 'Failed to change password');
        
        showToast('✅ Password changed successfully!', 'success');
        closeModal('changePasswordModal');
        setTimeout(() => Auth.logout(), 2000);
        
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
        saveBtn.disabled = false;
        saveBtn.textContent = 'Update Password';
    }
}

// ================================================================
// MESSAGES & FOLLOW-UPS
// ================================================================
let currentMsgReqId = null;
let currentFollowUpReqId = null;

function openMessages(reqId, reqTitle) {
  currentMsgReqId = reqId;
  document.getElementById('msgReqLabel').textContent = `${reqTitle} (${reqId})`;
  document.getElementById('messagesModal').style.display = 'flex';
  document.getElementById('msgSubject').value = '';
  document.getElementById('msgBody').value = '';
  loadMessages(reqId);
  
  // 🆕 Reset unread count
  unreadMessageCount = 0;
  updateMessageBadges();
}

function closeMessages() {
    document.getElementById('messagesModal').style.display = 'none';
    currentMsgReqId = null;
}

function loadMessages(reqId) {
    const thread = document.getElementById('msgThread');
    thread.innerHTML = `
        <div style="text-align:center;color:#94a3b8;padding:40px 20px;">
            <div style="font-size:36px;margin-bottom:8px;opacity:0.4;">💬</div>
            <div style="font-size:13px;">Loading messages...</div>
        </div>`;

    API.getRequestMessages(reqId)
    .then(msgs => {
        if (!msgs || msgs.length === 0) {
            thread.innerHTML = `
                <div style="text-align:center;color:#94a3b8;padding:50px 20px;">
                    <div style="font-size:48px;margin-bottom:12px;opacity:0.4;">💬</div>
                    <div style="font-size:14px;font-weight:700;color:#64748b;">No messages yet</div>
                    <div style="font-size:12px;margin-top:6px;">Start the conversation below</div>
                </div>`;
            return;
        }

        const user = Auth.getUser();
        const myId = Number(user?.userId || user?.id);
        let lastDate = null;

        thread.innerHTML = msgs.map(m => {
            const rawSenderId = m.sender_id !== undefined ? m.sender_id : m.senderId;
            const senderId = Number(rawSenderId);
            const mine = senderId === myId;
            
            const initials = (m.sender_name || m.senderName || 'U').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
            
            const msgDate = new Date(m.created_at || m.createdAt);
            const dateKey = msgDate.toDateString();
            let dateSep = '';
            if (dateKey !== lastDate) {
                const today = new Date();
                const yesterday = new Date();
                yesterday.setDate(yesterday.getDate() - 1);
                
                let label = msgDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                if (msgDate.toDateString() === today.toDateString()) label = 'Today';
                else if (msgDate.toDateString() === yesterday.toDateString()) label = 'Yesterday';
                
                dateSep = `<div class="chat-date-sep"><span>${label}</span></div>`;
                lastDate = dateKey;
            }
            
            const time = msgDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
            
            let statusHtml = '';
            if (mine) {
                const isRead = m.is_read === true || m.isRead === true;
                statusHtml = isRead 
                    ? `<span class="msg-status read" title="Read">✓✓</span>` 
                    : `<span class="msg-status sent" title="Sent">✓</span>`;
            }
            
            return `
            ${dateSep}
            <div class="chat-msg-row ${mine ? 'mine' : ''}">
                <div class="chat-avatar ${mine ? 'mine' : 'other'}">${initials}</div>
                <div class="chat-bubble-wrap">
                    <div class="chat-bubble ${mine ? 'mine' : 'other'}">
                        ${m.subject ? `<div class="chat-subject">${esc(m.subject)}</div>` : ''}
                        ${esc(m.body)}
                    </div>
                    <div class="chat-meta">
                        ${mine ? 'You' : `<strong>${esc(m.sender_name || m.senderName || 'Unknown')}</strong>`} • ${time}
                        ${statusHtml}
                    </div>
                </div>
            </div>`;
        }).join('');

        thread.scrollTop = thread.scrollHeight;
        
        if (typeof API.markMessagesAsRead === 'function') {
            API.markMessagesAsRead(reqId).catch(() => {});
        }
    })
    .catch(err => {
        thread.innerHTML = `
            <div style="text-align:center;color:#dc2626;padding:40px 20px;">
                <div style="font-size:40px;margin-bottom:8px;">❌</div>
                <div style="font-size:13px;font-weight:600;">${esc(err.message)}</div>
            </div>`;
    });
}

async function sendMessage() {
    const subject = document.getElementById('msgSubject').value.trim();
    const body = document.getElementById('msgBody').value.trim();
    const sendBtn = document.querySelector('#messagesModal button[onclick="sendMessage()"]');
    
    if (!body) {
        alert('Write a message first.');
        return;
    }

    const originalHtml = sendBtn ? sendBtn.innerHTML : '';
    if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.innerHTML = '⏳ Sending...';
        sendBtn.style.opacity = '0.7';
        sendBtn.style.cursor = 'not-allowed';
    }

    try {
        await API.sendRequestMessage(currentMsgReqId, { subject, body });
        document.getElementById('msgBody').value = '';
        document.getElementById('msgSubject').value = '';
        loadMessages(currentMsgReqId);
    } catch (err) {
        alert('Failed to send: ' + err.message);
    } finally {
        if (sendBtn) {
            sendBtn.disabled = false;
            sendBtn.innerHTML = originalHtml;
            sendBtn.style.opacity = '';
            sendBtn.style.cursor = '';
        }
    }
}

function openFollowUpModal(reqId, reqTitle) {
    currentFollowUpReqId = reqId;
    document.getElementById('followUpReqLabel').textContent = `Request: ${reqTitle} (${reqId})`;
    document.getElementById('followUpNote').value = '';
    document.getElementById('followUpModal').style.display = 'flex';
}

function closeFollowUpModal() {
    document.getElementById('followUpModal').style.display = 'none';
    currentFollowUpReqId = null;
}

async function saveFollowUp() {
    const note = document.getElementById('followUpNote').value.trim();
    const saveBtn = document.querySelector('#followUpModal button[onclick="saveFollowUp()"]');
    
    if (!note) {
        alert('Write a follow-up note.');
        return;
    }

    const originalHtml = saveBtn ? saveBtn.innerHTML : '';
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '⏳ Saving...';
        saveBtn.style.opacity = '0.7';
    }

    try {
        await API.saveRequestFollowUp(currentFollowUpReqId, note);
        closeFollowUpModal();
        showToast('✅ Follow-up saved!', 'success');
        loadAllRequests();
        loadIncomingRequests();
    } catch (err) {
        alert('Failed: ' + err.message);
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = originalHtml;
            saveBtn.style.opacity = '';
        }
    }
}

// ================================================================
// MESSAGE NOTIFICATIONS (POLLING)
// ================================================================
async function checkNewMessages() {
    try {
        const user = Auth.getUser();
        if (!user) return;
        
        // Kama kuna shida ya mtandao, usiandike kosa kwenye console
        const all = await API.getProcurementRequests('/all').catch(() => null);
        if (!all) return; // Ikishindwa kupata, tulia

        const list = Array.isArray(all) ? all : (all?.requests || all?.data || []);
        
        // ... mabaki ya code yako ya checkNewMessages ...
    } catch (err) {
        // Tulia kimya kimya usilete kosa kwenye console
    }
}
function updateMessageBadges() {
    const myReqLink = document.querySelector('a[onclick*="sub-all-requests"]');
    if (myReqLink) {
        let badge = myReqLink.querySelector('.msg-badge');
        if (unreadMessageCount > 0) {
            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'msg-badge';
                myReqLink.style.position = 'relative';
                myReqLink.appendChild(badge);
            }
            badge.textContent = unreadMessageCount > 99 ? '99+' : unreadMessageCount;
        } else if (badge) {
            badge.remove();
        }
    }
}

function showNewMessageToast(msg, count) {
    document.querySelectorAll('.new-msg-toast').forEach(t => t.remove());

    const toast = document.createElement('div');
    toast.className = 'new-msg-toast';
    toast.innerHTML = `
        <div class="nmt-icon">💬</div>
        <div class="nmt-content">
            <div class="nmt-title">${count > 1 ? `${count} new messages` : 'New message'} from ${esc(msg.sender_name)}</div>
            <div class="nmt-text">${esc(msg.body).substring(0, 60)}${msg.body.length > 60 ? '...' : ''}</div>
        </div>
        <button class="nmt-close" onclick="event.stopPropagation();this.parentElement.remove();">×</button>
    `;
    
    toast.onclick = () => {
        openMessages(msg.requestId, msg.requestTitle || msg.requestNumber);
        toast.remove();
        unreadMessageCount = 0;
        updateMessageBadges();
    };
    
    document.body.appendChild(toast);
    setTimeout(() => {
        if (toast.parentElement) {
            toast.style.transform = 'translateX(400px)';
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 400);
        }
    }, 8000);
}

// ================================================================
// SIDEBAR DROPDOWN
// ================================================================
function toggleSidebarDropdown(parentEl, event) {
    if (event) event.stopPropagation();
    const submenu = parentEl.nextElementSibling;
    if (!submenu) return;
    const isOpen = parentEl.classList.contains('open');
    
    document.querySelectorAll('.sidebar-nav-parent.open').forEach(el => {
        if (el !== parentEl) {
            el.classList.remove('open');
            const sub = el.nextElementSibling;
            if (sub) sub.classList.remove('open');
        }
    });
    
    parentEl.classList.toggle('open', !isOpen);
    submenu.classList.toggle('open', !isOpen);
}

// ================================================================
// CREATE REQUEST MODAL
// ================================================================
let requestItemCounter = 0;
let currentAttachments = [];

function openCreateRequestModal() {
    document.getElementById('createDept').value = '';
    document.getElementById('createRequestedBy').value = currentUser?.fullName || '';
    document.getElementById('createUrgency').value = 'normal';
    document.getElementById('createTitle').value = '';
    document.getElementById('createRequiredBy').value = '';
    document.getElementById('createJustification').value = '';
    document.getElementById('requestItemsBody').innerHTML = '';
    document.getElementById('requestTotal').textContent = 'TSh 0';
    document.getElementById('attachmentsList').innerHTML = '';
    document.getElementById('createRequestStatus').className = 'status-msg';
    document.getElementById('createRequestStatus').textContent = '';
    
    currentAttachments = [];
    requestItemCounter = 0;
    addRequestItemRow();
    showModal('createRequestModal');
}

function addRequestItemRow() {
    const tbody = document.getElementById('requestItemsBody');
    const rowId = 'req-item-' + requestItemCounter++;
    
    const row = document.createElement('tr');
    row.id = rowId;
    row.style.borderBottom = '1px solid var(--gray-100)';
    row.innerHTML = `
        <td style="padding:6px;">
            <!-- ORODHA KUBWA YA BIDHAA -->
            <select class="req-item-name" style="width:100%;padding:8px 10px;border:1px solid var(--gray-200);border-radius:6px;font-size:13px;font-family:inherit;background:white;">
                <option value="">-- Chagua Bidhaa --</option>
                
                <optgroup label="⛽ Mafuta (Fuel)">
                    <option value="Petrol">Petrol</option>
                    <option value="Diesel">Diesel</option>
                    <option value="Engine Oil">Engine Oil</option>
                    <option value="Gear Oil">Gear Oil</option>
                    <option value="Brake Fluid">Brake Fluid</option>
                </optgroup>

                <optgroup label="🧱 Vifaa vya Ujenzi (Building Materials)">
                    <option value="Cement">Cement</option>
                    <option value="Sand">Sand (Mchanga)</option>
                    <option value="Gravel">Gravel (Changarawe)</option>
                    <option value="Blocks">Blocks (Matofali)</option>
                    <option value="Bricks">Bricks (Matofali ya Udongo)</option>
                    <option value="Rebar">Rebar (Nondo za Chuma)</option>
                    <option value="Binding Wire">Binding Wire (Wayaya)</option>
                    <option value="Roofing Sheets">Roofing Sheets (Mabati)</option>
                    <option value="Roofing Nails">Roofing Nails (Misumari ya Mabati)</option>
                    <option value="Timber">Timber (Mbao)</option>
                    <option value="Plywood">Plywood</option>
                    <option value="Paint">Paint (Rangi)</option>
                    <option value="Thinner">Thinner</option>
                </optgroup>

                <optgroup label="🔧 Vifaa vya Ufundi (Hardware & Tools)">
                    <option value="PVC Pipes">PVC Pipes</option>
                    <option value="GI Pipes">GI Pipes</option>
                    <option value="Electrical Wires">Electrical Wires</option>
                    <option value="Switches & Sockets">Switches & Sockets</option>
                    <option value="Bulbs">Bulbs (Balbu)</option>
                    <option value="Door Locks">Door Locks</option>
                    <option value="Hinges">Hinges (Bawaba)</option>
                    <option value="Screws & Nails">Screws & Nails (Vifaa vya Kufungia)</option>
                </optgroup>

                <optgroup label="📚 Ofisi (Office Supplies)">
                    <option value="A4 Paper">A4 Paper (Karatasi)</option>
                    <option value="Pens">Pens (Kalamu)</option>
                    <option value="Printing Ink">Printing Ink (Wino wa Printer)</option>
                    <option value="Staples">Staples (Vifaa vya Kufungia Karatasi)</option>
                    <option value="Files">Files (Makasha ya Faili)</option>
                    <option value="Toilet Paper">Toilet Paper</option>
                    <option value="Cleaning Detergents">Cleaning Detergents (Sabuni)</option>
                </optgroup>

                <optgroup label="💻 Elektroniki (Electronics)">
                    <option value="Laptops">Laptops</option>
                    <option value="Desktops">Desktops</option>
                    <option value="Printers">Printers</option>
                    <option value="Phones">Phones</option>
                    <option value="Network Cables">Network Cables</option>
                </optgroup>

                <option value="Other">📦 Nyingine (Other)</option>
            </select>
        </td>
        <td style="padding:6px;">
            <input type="text" class="req-item-spec" placeholder="Mf. 50kg, 6-inch, A4..." style="width:100%;padding:8px 10px;border:1px solid var(--gray-200);border-radius:6px;font-size:13px;font-family:inherit;background:white;">
        </td>
        <td style="padding:6px;">
            <input type="number" class="req-item-qty" placeholder="0" min="1" style="width:100%;padding:8px 10px;border:1px solid var(--gray-200);border-radius:6px;font-size:13px;font-family:inherit;background:white;">
        </td>
        <td style="padding:6px;">
            <!-- VITENGO VINGI (UNITS) -->
            <select class="req-item-unit" style="width:100%;padding:8px 10px;border:1px solid var(--gray-200);border-radius:6px;font-size:13px;font-family:inherit;background:white;">
                <option value="pcs">Pcs (Vipande)</option>
                <option value="litres">Litres (Lita)</option>
                <option value="bags">Bags (Magunia)</option>
                <option value="blocks">Blocks (Matofali)</option>
                <option value="tons">Tons (Tani)</option>
                <option value="kg">Kg (Kilo)</option>
                <option value="meters">Meters (Mita)</option>
                <option value="rolls">Rolls (Maroli)</option>
                <option value="reams">Reams (Mabonge ya Karatasi)</option>
                <option value="boxes">Boxes (Masanduku)</option>
                <option value="pairs">Pairs (Jozi)</option>
                <option value="trip">Trip (Mzigo/Safari)</option>
            </select>
        </td>
        <td style="padding:6px;">
            <input type="number" class="req-item-price" placeholder="0" min="0" step="1000" style="width:100%;padding:8px 10px;border:1px solid var(--gray-200);border-radius:6px;font-size:13px;font-family:inherit;background:white;">
        </td>
        <td style="padding:6px;text-align:right;">
            <span class="req-item-subtotal" style="font-weight:700;color:var(--primary);font-family:'Courier New',monospace;">TSh 0</span>
        </td>
        <td style="padding:6px;text-align:center;">
            <button type="button" onclick="removeRequestItem('${rowId}')" style="background:var(--red);color:white;border:none;border-radius:6px;padding:6px 10px;cursor:pointer;font-size:12px;font-weight:700;">✕</button>
        </td>
    `;
    tbody.appendChild(row);
    
    // Hakikisha unachukua thamani ya select sasa
    row.querySelector('.req-item-name').addEventListener('change', calculateRequestTotal); 
    row.querySelector('.req-item-qty').addEventListener('input', calculateRequestTotal);
    row.querySelector('.req-item-price').addEventListener('input', calculateRequestTotal);
}
function removeRequestItem(rowId) {
    const row = document.getElementById(rowId);
    if (row) { row.remove(); calculateRequestTotal(); }
}

function calculateRequestTotal() {
    const rows = document.querySelectorAll('#requestItemsBody tr');
    let total = 0;
    
    rows.forEach(row => {
        const qty = parseFloat(row.querySelector('.req-item-qty')?.value) || 0;
        const price = parseFloat(row.querySelector('.req-item-price')?.value) || 0;
        const subtotal = qty * price;
        
        const subtotalEl = row.querySelector('.req-item-subtotal');
        if (subtotalEl) subtotalEl.textContent = 'TSh ' + subtotal.toLocaleString();
        
        total += subtotal;
    });
    
    document.getElementById('requestTotal').textContent = 'TSh ' + total.toLocaleString();
}

function handleRequestAttachments(event) {
    const files = Array.from(event.target.files);
    const list = document.getElementById('attachmentsList');
    
    files.forEach(file => {
        if (file.size > 5 * 1024 * 1024) {
            showToast(`${file.name} is too large (max 5MB)`, 'error');
            return;
        }
        
        const reader = new FileReader();
        reader.onload = function(e) {
            currentAttachments.push({ name: file.name, type: file.type, data: e.target.result });
            list.innerHTML += `
                <div style="padding:6px 12px;background:white;border:1px solid var(--gray-200);border-radius:6px;font-size:11px;font-weight:700;color:var(--gray-700);display:flex;align-items:center;gap:6px;">
                    📎 ${file.name}
                </div>
            `;
        };
        reader.readAsDataURL(file);
    });
}

// ================================================================
// SUBMIT → PREVIEW
// ================================================================
let pendingRequestData = null;

function submitCreateRequest() {
    const statusDiv = document.getElementById('createRequestStatus');
    const status = (msg, type = 'error') => {
        statusDiv.className = 'status-msg ' + type;
        statusDiv.textContent = msg;
    };
    
    const dept = document.getElementById('createDept').value;
    const requestedBy = document.getElementById('createRequestedBy').value.trim();
    const title = document.getElementById('createTitle').value.trim();
    const justification = document.getElementById('createJustification').value.trim();
    
    if (!dept) return status('⚠ Please select a department');
    if (!requestedBy) return status('⚠ Requested by is required');
    if (!title) return status('⚠ Request title is required');
    if (!justification) return status('⚠ Justification is required');
    
    const rows = document.querySelectorAll('#requestItemsBody tr');
    const items = [];
    
    rows.forEach(row => {
        const name = row.querySelector('.req-item-name')?.value.trim();
        const spec = row.querySelector('.req-item-spec')?.value.trim();
        const qty = parseFloat(row.querySelector('.req-item-qty')?.value) || 0;
        const unit = row.querySelector('.req-item-unit')?.value || 'pcs';
        const price = parseFloat(row.querySelector('.req-item-price')?.value) || 0;
        
        if (name && qty > 0) {
            items.push({
                itemName: name,
                specification: spec || null,
                quantity: qty,
                unit: unit,
                estimatedPrice: price
            });
        }
    });
    
    if (items.length === 0) return status('⚠ Add at least one item');
    
    pendingRequestData = {
        department: dept,
        requestedBy: requestedBy,
        urgency: document.getElementById('createUrgency').value,
        requiredBy: document.getElementById('createRequiredBy').value || null,
        title: title,
        notes: justification,
        items: items,
        attachments: currentAttachments
    };
    
    showPreviewModal(pendingRequestData);
    closeModal('createRequestModal');
}

function showPreviewModal(data) {
    document.getElementById('previewDept').textContent = data.department;
    document.getElementById('previewRequestedBy').textContent = data.requestedBy;
    document.getElementById('previewUrgency').textContent = 
        data.urgency === 'urgent' ? '🔴 Urgent' : 
        data.urgency === 'high' ? '🟡 High' : '🟢 Normal';
    document.getElementById('previewRequiredBy').textContent = data.requiredBy || '—';
    document.getElementById('previewTitle').textContent = data.title;
    document.getElementById('previewJustification').textContent = data.notes;
    
    const itemsBody = document.getElementById('previewItemsBody');
    let total = 0;
    
    itemsBody.innerHTML = data.items.map(item => {
        const subtotal = (item.estimatedPrice || 0) * item.quantity;
        total += subtotal;
        return `
            <tr style="border-bottom:1px solid var(--gray-200);">
                <td style="padding:6px;font-weight:600;">${esc(item.itemName)}</td>
                <td style="padding:6px;color:var(--gray-500);font-size:11px;">${esc(item.specification || '—')}</td>
                <td style="padding:6px;">${item.quantity} ${item.unit}</td>
                <td style="padding:6px;text-align:right;font-weight:700;color:var(--primary);">TSh ${subtotal.toLocaleString()}</td>
            </tr>
        `;
    }).join('');
    
    document.getElementById('previewTotal').textContent = 'TSh ' + total.toLocaleString();
    
    const btn = document.getElementById('previewConfirmBtn');
    btn.disabled = false;
    btn.textContent = '✅ Confirm & Send to Manager';
    
    showModal('previewRequestModal');
}

async function confirmAndSubmitRequest() {
    if (!pendingRequestData) return;
    
    const btn = document.getElementById('previewConfirmBtn');
    btn.disabled = true;
    btn.innerHTML = '⏳ Sending... Please wait';
    
    try {
        await API.createProcurementRequest(pendingRequestData);
        
        btn.innerHTML = '✅ Sent Successfully!';
        btn.style.background = 'linear-gradient(135deg, #22c55e, #16a34a)';
        
        showToast('✅ Request sent successfully!', 'success');
        
        setTimeout(() => {
            closeModal('previewRequestModal');
            pendingRequestData = null;
            loadProcurementDashboard();
            loadAllRequests();
        }, 1500);
        
    } catch (err) {
        btn.disabled = false;
        btn.textContent = '✅ Confirm & Send to Manager';
        showToast('❌ Failed: ' + err.message, 'error');
    }
}
// ================================================================
// 1. ADD STOCK MODAL
// ================================================================
function openStockEntryModal() {
  document.getElementById('stockItemName').value = '';
  document.getElementById('stockCategory').value = 'Building Materials';
  document.getElementById('stockSpecification').value = '';
  document.getElementById('stockQty').value = '';
  document.getElementById('stockUnit').value = 'pcs';
  document.getElementById('stockPrice').value = '';
  document.getElementById('stockMinLevel').value = '10';
  document.getElementById('stockLocation').value = '';
  document.getElementById('stockNotes').value = '';
  document.getElementById('stockEntryStatus').className = 'status-msg';
  document.getElementById('stockEntryStatus').textContent = '';
  showModal('stockEntryModal');
}

async function submitStockEntry() {
  const statusDiv = document.getElementById('stockEntryStatus');
  const itemName = document.getElementById('stockItemName').value.trim();
  const quantity = parseFloat(document.getElementById('stockQty').value) || 0;
  
  if (!itemName) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ Item name ni lazima.';
    return;
  }
  if (quantity < 0) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ Quantity haiwezi kuwa hasi.';
    return;
  }

  const submitBtn = document.querySelector('#stockEntryModal button[onclick="submitStockEntry()"]');
  const originalHtml = submitBtn.innerHTML;
  submitBtn.disabled = true;
  submitBtn.innerHTML = '⏳ Saving...';

  try {
    await API.addStockItem({
      itemName,
      category: document.getElementById('stockCategory').value,
      specification: document.getElementById('stockSpecification').value.trim() || null,
      quantity,
      unit: document.getElementById('stockUnit').value,
      unitPrice: parseFloat(document.getElementById('stockPrice').value) || 0,
      minStockLevel: parseFloat(document.getElementById('stockMinLevel').value) || 10,
      location: document.getElementById('stockLocation').value.trim() || null,
      notes: document.getElementById('stockNotes').value.trim() || null
    });
    
    showToast('✅ Stock imeongezwa!', 'success');
    closeModal('stockEntryModal');
    loadStockItems();
  } catch (err) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ ' + err.message;
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalHtml;
  }
}

// ================================================================
// 2. ISSUE STOCK MODAL
// ================================================================
function openStockIssueModal(stockItemId, itemName, availableQty) {
  document.getElementById('issueStockItemId').value = stockItemId;
  document.getElementById('issueStockItemName').textContent = itemName || '—';
  document.getElementById('issueStockItemAvailable').textContent = 
    `Available: ${availableQty !== undefined ? availableQty : '—'}`;
  document.getElementById('issueStockQty').value = '';
  document.getElementById('issueStockDepartment').value = '';
  document.getElementById('issueStockIssuedTo').value = '';
  document.getElementById('issueStockNotes').value = '';
  document.getElementById('stockIssueStatus').className = 'status-msg';
  document.getElementById('stockIssueStatus').textContent = '';
  showModal('stockIssueModal');
}

async function submitStockIssue() {
  const statusDiv = document.getElementById('stockIssueStatus');
  const stockItemId = parseInt(document.getElementById('issueStockItemId').value);
  const quantity = parseFloat(document.getElementById('issueStockQty').value) || 0;
  const department = document.getElementById('issueStockDepartment').value;
  const issuedTo = document.getElementById('issueStockIssuedTo').value.trim();
  const notes = document.getElementById('issueStockNotes').value.trim();

  if (!quantity || quantity <= 0) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ Quantity lazima iwe zaidi ya 0.';
    return;
  }
  if (!department) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ Chagua department.';
    return;
  }

  const submitBtn = document.querySelector('#stockIssueModal button[onclick="submitStockIssue()"]');
  const originalHtml = submitBtn.innerHTML;
  submitBtn.disabled = true;
  submitBtn.innerHTML = '⏳ Issuing...';

  try {
    await API.stockOut({
      stockItemId,
      quantity,
      department,
      issuedTo: issuedTo || null,
      notes
    });
    
    showToast('✅ Stock imetolewa!', 'success');
    closeModal('stockIssueModal');
    loadStockItems();
  } catch (err) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ ' + err.message;
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalHtml;
  }
}

// ================================================================
// 3. ADJUST STOCK MODAL
// ================================================================
function openStockAdjustModal(stockItemId, itemName, currentQty) {
  document.getElementById('adjustStockItemId').value = stockItemId;
  document.getElementById('adjustStockItemName').textContent = itemName || '—';
  document.getElementById('adjustCurrentQty').value = currentQty;
  document.getElementById('adjustNewQty').value = currentQty;
  document.getElementById('adjustReason').value = '';
  document.getElementById('adjustNotes').value = '';
  document.getElementById('stockAdjustStatus').className = 'status-msg';
  document.getElementById('stockAdjustStatus').textContent = '';
  document.getElementById('adjustDiffBox').style.display = 'none';

  // Listener for diff
  const newQtyInput = document.getElementById('adjustNewQty');
  newQtyInput.oninput = function() {
    const current = parseFloat(document.getElementById('adjustCurrentQty').value) || 0;
    const newQty = parseFloat(this.value) || 0;
    const diff = newQty - current;
    
    const diffBox = document.getElementById('adjustDiffBox');
    const diffValue = document.getElementById('adjustDiffValue');
    
    if (diff !== 0) {
      diffBox.style.display = 'block';
      diffValue.textContent = (diff > 0 ? '+' : '') + diff + ` (${diff > 0 ? 'increase' : 'decrease'})`;
      diffValue.style.color = diff > 0 ? 'var(--green)' : 'var(--red)';
    } else {
      diffBox.style.display = 'none';
    }
  };
  
  showModal('stockAdjustModal');
}

async function submitStockAdjust() {
  const statusDiv = document.getElementById('stockAdjustStatus');
  const stockItemId = parseInt(document.getElementById('adjustStockItemId').value);
  const newQuantity = parseFloat(document.getElementById('adjustNewQty').value);
  const reason = document.getElementById('adjustReason').value;
  const notes = document.getElementById('adjustNotes').value.trim();

  if (isNaN(newQuantity) || newQuantity < 0) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ New quantity lazima iwe namba >= 0.';
    return;
  }
  if (!reason) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ Chagua reason.';
    return;
  }

  const submitBtn = document.querySelector('#stockAdjustModal button[onclick="submitStockAdjust()"]');
  const originalHtml = submitBtn.innerHTML;
  submitBtn.disabled = true;
  submitBtn.innerHTML = '⏳ Adjusting...';

  try {
    const result = await API.adjustStockItem({
      stockItemId,
      newQuantity,
      reason,
      notes
    });
    
    showToast('✅ Adjustment imefanyika!', 'success');
    closeModal('stockAdjustModal');
    loadStockItems();
  } catch (err) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ ' + err.message;
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalHtml;
  }
}
// ================================================================
// SWITCH SIDEBAR TAB
// ================================================================
function switchSidebarTab(targetId, event) {
    if (!targetId) return;
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.querySelectorAll('.sidebar-nav a, .sidebar-submenu a').forEach(link => link.classList.remove('active'));
    const mainTarget = document.getElementById(targetId);
    if (mainTarget) mainTarget.classList.add('active');
    if (event && event.target) {
        const link = event.target.closest('a');
        if (link) link.classList.add('active');
    }
    if (targetId === 'tab-mail-center') {
        switchMailBox('inbox');
        loadMailBadges();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (window.innerWidth <= 768) closeSidebar();
        return;
    }
    if (targetId === 'tab-my-kpis') loadProcurementKpis();
    else if (targetId === 'tab-my-budget') loadMyBudget();
    else if (targetId === 'tab-all-my-budgets') loadAllBudgetsPage();
    else if (targetId === 'tab-dashboard') loadDashboardOverview();
    else if (targetId === 'sub-fuel-management') loadFuelDashboard();
    else if (targetId === 'sub-all-requests') loadAllRequests();
    else if (targetId === 'sub-incoming') loadIncomingRequests();
    else if (targetId === 'sub-remedial') loadRemedialRequests();
    else if (targetId === 'sub-pending') loadPendingRequests('');
    else if (targetId === 'sub-approved') loadApprovedRequests();
    else if (targetId === 'sub-paid') loadPaidProcurements();
    else if (targetId === 'sub-all-stock') {
        loadStockItems();
        loadSuppliers();
        loadPurchaseOrders();
    }
    else if (targetId === 'sub-add-stock') openStockEntryModal();
    else if (targetId === 'sub-stock-trans') loadStockTransactions();
    else if (targetId === 'sub-stock-out') {
        loadRecentStockOuts();
        loadStockItems();
    }
    else if (targetId === 'sub-stock-receive') loadPendingReceives();
    else if (targetId === 'sub-all-assets') loadAssets();
    else if (targetId === 'sub-maintenance') loadMaintenanceLog();
    else if (targetId === 'sub-all-tenders') loadTenders();
    else if (targetId === 'sub-report-annual') loadMasterReport();
    else if (targetId === 'tab-my-submitted-reports') loadMySubmittedReports();

    // 6. Funga sidebar kwenye mobile
    if (window.innerWidth <= 768) closeSidebar();
}
// ================================================================
// 🆕 PROCUREMENT REPORT
// ================================================================
async function loadProcurementReport() {
    const statsGrid = document.getElementById('reportStatsGrid');
    const recentContainer = document.getElementById('reportRecentTable');
    if (!statsGrid) return;

    const period = document.getElementById('reportPeriodFilter').value;

    statsGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;">⏳ Loading...</p>';
    recentContainer.innerHTML = '';

    try {
        const data = await API.getProcurementSummary({ period });
        const s = data.summary;

        statsGrid.innerHTML = `
            <div class="stat-card" style="border-left:4px solid var(--blue);">
                <div class="stat-icon">📋</div>
                <div class="stat-number">${s.total_requests || 0}</div>
                <div class="stat-label">Total Requests</div>
            </div>
            <div class="stat-card" style="border-left:4px solid var(--green);">
                <div class="stat-icon">💰</div>
                <div class="stat-number" style="color:var(--green); font-size:20px;">TSh ${Number(s.paid_value || 0).toLocaleString()}</div>
                <div class="stat-label">Paid Amount</div>
            </div>
            <div class="stat-card" style="border-left:4px solid var(--orange);">
                <div class="stat-icon">⏳</div>
                <div class="stat-number" style="color:var(--orange); font-size:20px;">TSh ${Number(s.pending_value || 0).toLocaleString()}</div>
                <div class="stat-label">Pending Amount</div>
            </div>
            <div class="stat-card" style="border-left:4px solid var(--red);">
                <div class="stat-icon">⚠️</div>
                <div class="stat-number" style="color:var(--red);">${s.pending_manager || 0}</div>
                <div class="stat-label">Waiting Manager</div>
            </div>
        `;

        if (!data.recentRequests || data.recentRequests.length === 0) {
            recentContainer.innerHTML = '<p style="text-align:center;color:var(--gray-400);padding:20px;">Hakuna requests katika kipindi hiki.</p>';
            return;
        }

        recentContainer.innerHTML = `
            <table class="data-table">
                <thead>
                    <tr><th>Request #</th><th>Title</th><th>Amount</th><th>Status</th><th>Date</th></tr>
                </thead>
                <tbody>
                    ${data.recentRequests.map(r => `
                        <tr>
                            <td><strong style="font-family:monospace;">${esc(r.request_number)}</strong></td>
                            <td>${esc(r.title || '—')}</td>
                            <td>TSh ${Number(r.total_amount).toLocaleString()}</td>
                            <td><span class="status-badge ${getStatusClass(r.status)}">${(r.status || '').toUpperCase()}</span></td>
                            <td>${new Date(r.created_at).toLocaleDateString()}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (err) {
        statsGrid.innerHTML = `<p style="grid-column:1/-1;color:red;">❌ ${err.message}</p>`;
    }
}
async function loadProcurementDashboard() {
    try {
        // ============================================================
        // 1. Vuta data za Procurement (hizi ni muhimu)
        // ============================================================
        const results = await Promise.allSettled([
            API.getProcurementRequests('/all'),
            API.getProcurementRequests('/pending'),
            API.getProcurementRequests('/approved'),
            API.getProcurementRequests('/paid')
        ]);

        const all      = results[0].status === 'fulfilled' ? results[0].value : [];
        const pending  = results[1].status === 'fulfilled' ? results[1].value : [];
        const approved = results[2].status === 'fulfilled' ? results[2].value : [];
        const paid     = results[3].status === 'fulfilled' ? results[3].value : [];

        setText('statTotalProcurements',    (all || []).length);
        setText('statPendingProcurements',  (pending || []).length);
        setText('statApprovedProcurements', (approved || []).length);
        setText('statPaidProcurements',     (paid || []).length);

        // ============================================================
        // 2. Vuta Stock Summary kwa nyuma (background)
        // ============================================================
        API.getStockSummary().then(stockSummary => {
            if (stockSummary) {
                renderStockSummary(stockSummary?.summary || {});
            }
        }).catch(() => {
            // Tulia kimya kimya kama inashindwa
        });

        // ============================================================
        // 3. 🆕 Vuta Mail Badges (Inbox + Pending + Minutes)
        // ============================================================
        loadMailBadges().catch(() => {
            // Tulia kimya kimya kama inashindwa
        });

    } catch (err) {
        console.error('Dashboard error:', err);
    }
}
function printMasterReport() {
    if (!currentMasterReport) {
        showToast('Load the report first.', 'warning');
        return;
    }

    const d = currentMasterReport;
    const html = `
        <html>
        <head>
            <title>Executive Summary Report - MAK DC</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 30px; color: #333; }
                .header { text-align: center; border-bottom: 3px solid #01579B; padding-bottom: 15px; margin-bottom: 25px; }
                .header h1 { margin: 0; font-size: 22px; color: #01579B; }
                .header p { margin: 5px 0; font-size: 13px; color: #666; }
                .narrative { background: #f0fdf4; border-left: 4px solid #16a34a; padding: 20px; margin-bottom: 25px; font-size: 14px; line-height: 1.8; }
                .stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin-bottom: 25px; }
                .card { border: 1px solid #ddd; padding: 15px; border-radius: 8px; }
                .card-label { font-size: 11px; color: #666; text-transform: uppercase; }
                .card-value { font-size: 20px; font-weight: 900; color: #01579B; }
                .footer { text-align: center; font-size: 11px; color: #888; margin-top: 30px; border-top: 1px solid #eee; padding-top: 10px; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>MAK DC INVESTMENT COMPANY LTD</h1>
                <p>Executive Summary Report — ${d.period.toUpperCase()}</p>
                <p>Generated on ${new Date().toLocaleString()} by ${Auth.getUser().fullName}</p>
            </div>
            <div class="narrative">${d.narrative}</div>
            <div class="footer">
                This is a computer-generated document. No signature required.<br>
                MAK DC Investment Company LTD &copy; ${new Date().getFullYear()}
            </div>
        </body>
        </html>
    `;
    const printWindow = window.open('', '_blank', 'width=900,height=700');
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
}
// ================================================================
// LOAD ALL REQUESTS
// ================================================================
async function loadAllRequests() {
    const tbody = document.getElementById('allRequestsTableBody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--gray-400);">⏳ Loading...</td></tr>`;
    
    try {
        const requests = await API.getProcurementRequests('/all');
        document.getElementById('allRequestsCount').textContent = requests.length;
        renderRequestsTable(tbody, requests);
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--red);">❌ ${err.message}</td></tr>`;
    }
}

async function loadIncomingRequests() {
    const tbody = document.getElementById('incomingRequestsTableBody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--gray-400);">⏳ Loading...</td></tr>`;
    
    try {
        const requests = await API.getProcurementRequests('/incoming');
        document.getElementById('incomingRequestsCount').textContent = requests.length;
        renderRequestsTable(tbody, requests, true);
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--red);">❌ ${err.message}</td></tr>`;
    }
}

async function loadRemedialRequests() {
    const tbody = document.getElementById('remedialRequestsTableBody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:30px;color:var(--gray-400);">⏳ Loading...</td></tr>`;
    
    try {
        const requests = await API.getProcurementRequests('/remedial');
        document.getElementById('remedialRequestsCount').textContent = requests.length;
        if (requests.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:30px;color:var(--gray-400);">📭 No remedial requests.</td></tr>`;
            return;
        }
        tbody.innerHTML = requests.map(r => `
            <tr>
                <td><strong>${esc(r.request_number)}</strong></td>
                <td>${esc(r.department)}</td>
                <td>${esc(r.requested_by)}</td>
                <td>${r.item_count || 0} items</td>
                <td>TSh ${Number(r.total_amount || 0).toLocaleString()}</td>
                <td><span class="status-badge ${r.status === 'rejected' ? 'rejected' : 'pending'}">${(r.status || '').toUpperCase()}</span></td>
                <td style="font-size:12px;color:var(--red);">${esc(r.rejection_reason || '—')}</td>
                <td><button class="action-btn blue" onclick="viewRequestDetail(${r.id})">📋 View</button></td>
            </tr>
        `).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:30px;color:var(--red);">❌ ${err.message}</td></tr>`;
    }
}

async function loadPendingRequests(stage = '') {
    const tbody = document.getElementById('pendingRequestsTableBody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--gray-400);">⏳ Loading...</td></tr>`;
    
    try {
        const url = stage ? `/pending?stage=${stage}` : '/pending';
        const requests = await API.getProcurementRequests(url);
        document.getElementById('pendingRequestsCount').textContent = requests.length;
        renderRequestsTable(tbody, requests);
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--red);">❌ ${err.message}</td></tr>`;
    }
}

function filterPendingByStage(stage) {
    loadPendingRequests(stage);
}

async function loadApprovedRequests() {
    const tbody = document.getElementById('approvedRequestsTableBody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--gray-400);">⏳ Loading...</td></tr>`;
    
    try {
        const requests = await API.getProcurementRequests('/approved');
        document.getElementById('approvedRequestsCount').textContent = requests.length;
        renderRequestsTable(tbody, requests, true);
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--red);">❌ ${err.message}</td></tr>`;
    }
}
async function loadPaidProcurements() {
    const tbody = document.getElementById('paidProcurementsTableBody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--gray-400);">⏳ Loading...</td></tr>`;
    
    try {
        // 🆕 Vuta zote, kisha chuja zenye status 'paid' au 'completed'
        const requests = await API.getProcurementRequests('/all');
        
        // Chuja kulingana na status mbalimbali zinazoweza kuashiria malipo kukamilika
        const paidRequests = requests.filter(r => 
            r.status === 'paid' || 
            r.status === 'completed' || 
            r.status === 'payment-approved'
        );

        // Update idadi kwenye badge
        document.getElementById('paidProcurementsCount').textContent = paidRequests.length;

        if (paidRequests.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--gray-400);">📭 No paid procurements found.</td></tr>`;
            return;
        }

        // Onyesha jedwali
        renderRequestsTable(tbody, paidRequests, true); 
        
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--red);">❌ ${err.message}</td></tr>`;
    }
}

function renderRequestsTable(tbody, requests, showActions = true, showPurchase = false) {
    if (!requests || requests.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--gray-400);">📭 No requests found.</td></tr>`;
        return;
    }
    
    tbody.innerHTML = requests.map(r => {
        let dropdownItems = `<button onclick="viewRequestDetail(${r.id})">👁️ View Details</button>`;

        if (showActions) {
            if (r.status === 'pending' || r.status === 'pending-procurement') {
                dropdownItems += `<button onclick="forwardToManager(${r.id})">📤 Forward to Manager</button>`;
                dropdownItems += `<button class="text-red" onclick="rejectRequest(${r.id})">❌ Reject Request</button>`;
            } else if (r.status === 'pending-purchaser-details') {
                dropdownItems += `<button onclick="openPurchaserDetailsModal(${r.id})">📝 Fill Purchaser Details</button>`;
            } else if (r.status === 'paid') {
                // 🆕 Hapa tunaweka masharti mawili: Status iwe paid, NA haijapokelewa kwenye stock bado
                if (!r.received_as_stock && !r.received_as_asset) {
                    dropdownItems += `
                        <button onclick="receiveStock(${r.id})" style="color: #16a34a; font-weight: 800; background: rgba(34,197,94,0.1);">
                            📦 Receive Stock / Bidhaa
                        </button>`;
                } else {
                     dropdownItems += `<button disabled style="opacity: 0.5; cursor: not-allowed;">✅ Stock Already Received</button>`;
                }
            }

            // Chat button
            let badgeHtml = '';
            if (typeof unreadMessageCount !== 'undefined' && unreadMessageCount > 0) {
                badgeHtml = `<span style="background:#dc2626;color:white;font-size:9px;font-weight:900;padding:1px 5px;border-radius:10px;margin-left:auto;">${unreadMessageCount}</span>`;
            }
            dropdownItems += `<button onclick="openMessages(${r.id}, '${esc(r.request_number)}')" style="justify-content:space-between;">💬 Chat ${badgeHtml}</button>`;
        }

        const statusClass = getStatusClass(r.status);
        
        return `
            <tr>
                <td><strong style="font-family:monospace;">${esc(r.request_number)}</strong></td>
                <td>${esc(r.department)}</td>
                <td>${esc(r.requested_by)}</td>
                <td>${r.item_count || 0} items</td>
                <td>TSh ${Number(r.total_amount || 0).toLocaleString()}</td>
                <td><span class="status-badge ${statusClass}">${(r.status || '').toUpperCase().replace(/-/g, ' ')}</span></td>
                <td style="text-align:center;">
                    <div class="action-dropdown" id="dropdown-${r.id}">
                        <button class="action-dropdown-btn" onclick="toggleActionDropdown(event, ${r.id})">⋯</button>
                        <div class="action-dropdown-content">
                            ${dropdownItems}
                        </div>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function toggleActionDropdown(event, id) {
    if (event && typeof event.stopPropagation === 'function') {
        event.stopPropagation();
    }

    const targetId = `dropdown-${id}`;
    document.querySelectorAll('.action-dropdown').forEach(d => {
        if (d.id !== targetId) d.classList.remove('open');
    });

    const currentDropdown = document.getElementById(targetId);
    if (!currentDropdown) return;

    const isOpen = currentDropdown.classList.contains('open');
    if (isOpen) {
        currentDropdown.classList.remove('open');
        return;
    }

    const btn = currentDropdown.querySelector('.action-dropdown-btn');
    const content = currentDropdown.querySelector('.action-dropdown-content');
    if (!btn || !content) return;

    const rect = btn.getBoundingClientRect();
    content.style.top = `${rect.bottom + 5}px`;
    content.style.left = `${rect.right - 160}px`;
    currentDropdown.classList.add('open');
}

window.toggleActionDropdown = toggleActionDropdown;

document.addEventListener('click', function(e) {
    if (!e.target.closest('.action-dropdown')) {
        document.querySelectorAll('.action-dropdown').forEach(d => d.classList.remove('open'));
    }
});

function getStatusClass(status) {
    const map = {
        'pending': 'pending',
        'pending-procurement': 'pending-approval',
        'pending-manager': 'pending-approval',
        'pending-ceo': 'pending-approval',
        'pending-purchaser-details': 'in-progress',
        'pending-finance': 'in-progress',
        'pending-payment-approval': 'pending-approval',
        'payment-approved': 'approved',
        'approved': 'approved',
        'purchasing': 'in-progress',
        'paid': 'completed',
        'completed': 'completed',
        'rejected': 'rejected',
        'returned': 'rejected'
    };
    return map[status] || 'pending';
}

// ================================================================
// VIEW REQUEST DETAILS
// ================================================================
async function viewRequestDetail(id) {
    try {
        const request = await API.getProcurementRequestById(id);
        currentViewRequest = request;
        
        document.getElementById('viewProcTitle').textContent = request.request_number;
        document.getElementById('viewProcSubtitle').textContent = 
            `${request.department} • ${request.requested_by}`;
        
        const statusBar = document.getElementById('viewProcStatusBar');
        const statusClass = getStatusClass(request.status);
        statusBar.innerHTML = `
            <span class="status-badge ${statusClass}" style="font-size:12px;padding:6px 14px;">
                ${(request.status || '').toUpperCase()}
            </span>
            <span style="font-size:12px;color:rgba(255,255,255,0.7);">
                📅 ${new Date(request.created_at).toLocaleDateString('en-GB', {day:'2-digit', month:'short', year:'numeric'})}
            </span>
        `;
        
        const body = document.getElementById('viewProcBody');
        const itemsHtml = (request.items || []).map(item => `
            <div style="background:white;padding:12px 16px;border-radius:8px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;border:1px solid var(--gray-200);">
                <div>
                    <div style="font-weight:700;">${esc(item.item_name)}</div>
                    <div style="font-size:11px;color:var(--gray-500);">
                        ${item.specification ? esc(item.specification) + ' • ' : ''}
                        ${item.quantity} ${item.unit} × TSh ${Number(item.estimated_price || 0).toLocaleString()}
                    </div>
                </div>
                <div style="font-weight:700;color:var(--primary);">
                    TSh ${Number((item.estimated_price || 0) * item.quantity).toLocaleString()}
                </div>
            </div>
        `).join('');
        
        body.innerHTML = `
            <div style="background:white;padding:18px;border-radius:12px;margin-bottom:16px;border:1px solid var(--gray-200);">
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                    <div>
                        <div style="font-size:10px;font-weight:800;color:var(--gray-400);text-transform:uppercase;">Department</div>
                        <div style="font-weight:700;">${esc(request.department)}</div>
                    </div>
                    <div>
                        <div style="font-size:10px;font-weight:800;color:var(--gray-400);text-transform:uppercase;">Urgency</div>
                        <div style="font-weight:700;">${request.urgency === 'urgent' ? '🔴 Urgent' : request.urgency === 'high' ? '🟡 High' : '🟢 Normal'}</div>
                    </div>
                    <div>
                        <div style="font-size:10px;font-weight:800;color:var(--gray-400);text-transform:uppercase;">Title</div>
                        <div style="font-weight:600;">${esc(request.title || '—')}</div>
                    </div>
                    <div>
                        <div style="font-size:10px;font-weight:800;color:var(--gray-400);text-transform:uppercase;">Required By</div>
                        <div style="font-weight:600;">${request.required_by ? new Date(request.required_by).toLocaleDateString('en-GB') : '—'}</div>
                    </div>
                </div>
                <div style="margin-top:12px;">
                    <div style="font-size:10px;font-weight:800;color:var(--gray-400);text-transform:uppercase;margin-bottom:4px;">Justification</div>
                    <div style="font-size:13px;color:var(--gray-700);">${esc(request.notes || '—')}</div>
                </div>
            </div>
            
            <div style="font-size:11px;font-weight:800;color:var(--gray-500);text-transform:uppercase;margin-bottom:8px;">🛒 Items (${(request.items || []).length})</div>
            ${itemsHtml}
            
            <div style="background:linear-gradient(135deg,var(--primary) 0%,var(--primary-mid) 100%);color:white;padding:18px;border-radius:12px;margin-top:16px;display:flex;justify-content:space-between;align-items:center;">
                <span style="font-weight:700;text-transform:uppercase;letter-spacing:1px;">Total Amount</span>
                <span style="font-size:24px;font-weight:900;color:var(--gold);font-family:'Courier New',monospace;">TSh ${Number(request.total_amount || 0).toLocaleString()}</span>
            </div>
            
            ${request.rejection_reason ? `
                <div style="background:rgba(239,68,68,0.05);border-left:4px solid var(--red);padding:14px;border-radius:8px;margin-top:16px;">
                    <div style="font-size:10px;font-weight:800;color:#b91c1c;text-transform:uppercase;margin-bottom:4px;">❌ Reason</div>
                    <div style="font-size:13px;color:#7f1d1d;">${esc(request.rejection_reason)}</div>
                </div>
            ` : ''}
        `;
        
       // ================================================================
        // DYNAMIC ACTIONS (by status)
        // ================================================================
        const actionsEl = document.getElementById('viewProcActions');
        let actionsHtml = '';

        if (request.status === 'pending' || request.status === 'pending-procurement') {
            actionsHtml = `
                <button class="action-btn gold" onclick="forwardToManager(${request.id})">📤 Forward to Manager</button>
                <button class="action-btn red" onclick="rejectRequest(${request.id})">❌ Reject</button>
            `;}
        else if (request.status === 'pending-manager') {
            actionsHtml = `<span style="font-size:12px;color:#d97706;padding:10px 14px;background:rgba(245,158,11,0.1);border-radius:8px;font-weight:700;">⏳ Waiting for Manager Approval</span>`;}
        else if (request.status === 'pending-ceo') {
            actionsHtml = `<span style="font-size:12px;color:#6d28d9;padding:10px 14px;background:rgba(139,92,246,0.1);border-radius:8px;font-weight:700;">⏳ Waiting for CEO Approval</span>`;}
        else if (request.status === 'pending-purchaser-details') {
            actionsHtml = `<button class="action-btn gold" onclick="openPurchaserDetailsModal(${request.id})">📝 Fill Purchaser Details</button>`;}
        else if (request.status === 'pending-finance') {
            actionsHtml = `<span style="font-size:12px;color:#0f766e;padding:10px 14px;background:rgba(20,184,166,0.1);border-radius:8px;font-weight:700;">⏳ Waiting for Finance Verification</span>`;}
        else if (request.status === 'pending-payment-approval') {
            actionsHtml = `<span style="font-size:12px;color:#c2410c;padding:10px 14px;background:rgba(234,88,12,0.1);border-radius:8px;font-weight:700;">⏳ Payment Pending Approval</span>`;}
        else if (request.status === 'payment-approved') {
            actionsHtml = `<span style="font-size:12px;color:#16a34a;padding:10px 14px;background:rgba(34,197,94,0.1);border-radius:8px;font-weight:700;">✅ Payment Approved — Waiting for Finance to Pay</span>`;}
        else if (request.status === 'paid') {
            actionsHtml = `<button class="action-btn green" onclick="receiveStock(${request.id})">📦 Receive Stock</button>`;}
        else if (request.status === 'completed') {
            actionsHtml = `<span style="font-size:12px;color:#16a34a;padding:10px 14px;background:rgba(34,197,94,0.1);border-radius:8px;font-weight:700;">✅ Completed</span>`;}
        else if (request.status === 'returned' || request.status === 'rejected') {
            actionsHtml = `<span style="font-size:12px;color:#dc2626;padding:10px 14px;background:rgba(239,68,68,0.1);border-radius:8px;font-weight:700;">❌ Rejected ${request.rejection_stage ? 'by ' + request.rejection_stage.charAt(0).toUpperCase() + request.rejection_stage.slice(1) : ''}</span>`;}
        actionsEl.innerHTML = actionsHtml;
        showModal('viewProcurementModal');
        
    } catch (err) {
        showToast('Failed to load request: ' + err.message, 'error');
    }
}

// ================================================================
// MODERN CONFIRM + TOAST (kama hazipo)
// ================================================================
let modernConfirmCallback = null;
let modernConfirmNeedsReason = false;

function modernConfirm(opts = {}) {
    return new Promise((resolve) => {
        const {
            title = 'Confirm?', message = 'Are you sure?', detail = null,
            type = 'primary', okText = 'Confirm', cancelText = 'Cancel',
            needsReason = false, reasonLabel = 'Reason'
        } = opts;

        // Kama modal haipo kwenye HTML, tengeneza kwa dynamic
        if (!document.getElementById('modernConfirmOverlay')) {
            document.body.insertAdjacentHTML('beforeend', `
                <div class="modern-confirm-overlay" id="modernConfirmOverlay">
                    <div class="modern-confirm-box">
                        <div class="modern-confirm-banner" id="modernConfirmBanner"></div>
                        <div class="modern-confirm-icon-wrap">
                            <div class="modern-confirm-icon" id="modernConfirmIcon">
                                <span id="modernConfirmIconEmoji">?</span>
                                <span class="modal-icon-pulse"></span>
                            </div>
                        </div>
                        <div class="modern-confirm-content">
                            <h3 class="modern-confirm-title" id="modernConfirmTitle">Confirm?</h3>
                            <p class="modern-confirm-msg" id="modernConfirmMsg">Are you sure?</p>
                            <div id="modernConfirmDetail"></div>
                            <div id="modernConfirmForm"></div>
                        </div>
                        <div class="modern-confirm-actions">
                            <button class="btn-confirm-cancel" id="modernConfirmCancelBtn" onclick="modernConfirmCancel()">Cancel</button>
                            <button class="btn-confirm-primary" id="modernConfirmOkBtn" onclick="modernConfirmOk()">Confirm</button>
                        </div>
                    </div>
                </div>
            `);
        }

        document.getElementById('modernConfirmTitle').textContent = title;
        document.getElementById('modernConfirmMsg').textContent = message;

        const iconEl = document.getElementById('modernConfirmIcon');
        const emojiEl = document.getElementById('modernConfirmIconEmoji');
        const banners = { primary: '📋', danger: '⚠️', success: '✅', warning: '⏳', info: 'ℹ️' };
        const iconTypes = { primary: 'primary', danger: 'danger', success: 'success', warning: 'warning', info: 'info' };
        iconEl.className = 'modern-confirm-icon ' + (iconTypes[type] || 'primary');
        emojiEl.textContent = banners[type] || '📋';

        const bannerEl = document.getElementById('modernConfirmBanner');
        bannerEl.className = 'modern-confirm-banner ' + (type === 'primary' ? '' : type);

        const detailEl = document.getElementById('modernConfirmDetail');
        if (detail) {
            detailEl.innerHTML = `<div class="modern-confirm-detail"><span class="cd-label">${detail.label || 'Details'}</span><span class="cd-value">${detail.value || ''}</span></div>`;
        } else { detailEl.innerHTML = ''; }

        const formEl = document.getElementById('modernConfirmForm');
        if (needsReason) {
            formEl.innerHTML = `<div class="modern-confirm-form"><label>${reasonLabel} <span style="color:#dc2626;">*</span></label><textarea id="modernConfirmReasonInput" placeholder="Explain why..."></textarea></div>`;
            modernConfirmNeedsReason = true;
        } else {
            formEl.innerHTML = '';
            modernConfirmNeedsReason = false;
        }

        const okBtn = document.getElementById('modernConfirmOkBtn');
        const cancelBtn = document.getElementById('modernConfirmCancelBtn');
        okBtn.textContent = okText;
        cancelBtn.textContent = cancelText;
        const btnClass = { primary: 'btn-confirm-primary', danger: 'btn-confirm-danger', success: 'btn-confirm-success', warning: 'btn-confirm-primary', info: 'btn-confirm-primary' };
        okBtn.className = btnClass[type] || 'btn-confirm-primary';

        modernConfirmCallback = resolve;
        document.getElementById('modernConfirmOverlay').classList.add('show');
        setTimeout(() => {
            const r = document.getElementById('modernConfirmReasonInput');
            if (r) r.focus();
        }, 300);
    });
}

function modernConfirmOk() {
    let reason = null;
    if (modernConfirmNeedsReason) {
        const input = document.getElementById('modernConfirmReasonInput');
        reason = (input?.value || '').trim();
        if (!reason) {
            input.style.borderColor = '#dc2626';
            input.style.boxShadow = '0 0 0 3px rgba(220,38,38,0.15)';
            input.focus();
            return;
        }
    }
    document.getElementById('modernConfirmOverlay').classList.remove('show');
    const cb = modernConfirmCallback;
    modernConfirmCallback = null;
    modernConfirmNeedsReason = false;
    if (cb) cb({ confirmed: true, reason });
}

function modernConfirmCancel() {
    document.getElementById('modernConfirmOverlay').classList.remove('show');
    const cb = modernConfirmCallback;
    modernConfirmCallback = null;
    modernConfirmNeedsReason = false;
    if (cb) cb({ confirmed: false, reason: null });
}

function modernToast(title, message, type = 'success', duration = 4000) {
    if (!document.getElementById('modernToastContainer')) {
        document.body.insertAdjacentHTML('beforeend', '<div class="modern-toast-container" id="modernToastContainer"></div>');
    }
    const container = document.getElementById('modernToastContainer');
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const el = document.createElement('div');
    el.className = `modern-toast ${type}`;
    el.innerHTML = `
        <div class="modern-toast-icon">${icons[type] || '✅'}</div>
        <div class="modern-toast-content">
            <div class="modern-toast-title">${title}</div>
            <div class="modern-toast-msg">${message}</div>
        </div>
        <button class="modern-toast-close" onclick="this.closest('.modern-toast').remove()">✕</button>
        <div class="modern-toast-progress"></div>
    `;
    container.appendChild(el);
    setTimeout(() => el.classList.add('show'), 10);
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 400); }, duration);
}
// 1. Forward to Manager
async function forwardToManager(id) {
    const res = await modernConfirm({
        title: '📤 Forward to Manager?',
        message: 'This request will be sent to the Manager for approval.',
        type: 'success',
        okText: '📤 Forward',
        cancelText: 'Cancel'
    });
    if (!res.confirmed) return;

    try {
        await API.forwardRequestToManager(id);
        modernToast('✅ Forwarded', 'Request sent to Manager.', 'success');
        closeModal('viewProcurementModal');
        loadAllRequests();
        loadProcurementDashboard();
    } catch (err) {
        modernToast('Failed', err.message, 'error');
    }
}
// 2. Open Purchaser Details Modal (After CEO Approval)
async function openPurchaserDetailsModal(reqId) {
  let r = currentViewRequest;
  if (!r || r.id != reqId) {
    try {
      r = await API.getProcurementRequestById(reqId);
    } catch (e) {
      showToast('Request not found', 'error');
      return;
    }
  }

  document.getElementById('pd_request_id').value = reqId;
  document.getElementById('pd_total').value = r.total_amount || 0;
  
  const fileInput = document.getElementById('pd_imprest_file');
  fileInput.value = '';
  document.getElementById('pd_file_status').style.display = 'none';
  document.getElementById('pd_error').style.display = 'none';

  document.getElementById('purchaserDetailsModal').classList.add('show');

  autoFetchAndAttachPdf(reqId);
}
// 3. Submit Purchaser Details
async function submitPurchaserDetails() {
    const id = document.getElementById('pd_request_id').value;
    const supplierName = document.getElementById('pd_supplier').value.trim();
    const supplierContact = document.getElementById('pd_contact').value.trim();
    const invoiceNumber = document.getElementById('pd_invoice').value.trim();
    const invoiceDate = document.getElementById('pd_invoice_date').value;
    const actualTotal = document.getElementById('pd_total').value;
    const paymentTerms = document.getElementById('pd_terms').value.trim();
    const fileInput = document.getElementById('pd_imprest_file');
    const errorDiv = document.getElementById('pd_error');

    if(!supplierName || !invoiceNumber || !fileInput.files[0]) {
        errorDiv.textContent = "⚠️ Please fill Supplier Name, Invoice Number, and Attach PDF.";
        errorDiv.style.display = 'block';
        return;
    }

    const file = fileInput.files[0];
    const reader = new FileReader();
    
    const submitBtn = document.querySelector('#purchaserDetailsModal button[onclick="submitPurchaserDetails()"]');
    const origText = submitBtn.innerHTML;
    submitBtn.innerHTML = '⏳ Submitting...';
    submitBtn.disabled = true;

    reader.onload = async function(e) {
        const base64File = e.target.result;

        try {
            await API.submitPurchaserDetails(id, {
                supplierName, 
                supplierContact, 
                invoiceNumber, 
                invoiceDate, 
                actualTotal: parseFloat(actualTotal), 
                paymentTerms,
                imprestAttachment: base64File
            });
            showToast('✅ Details sent to Finance successfully!', 'success');
            closeModal('purchaserDetailsModal');
            loadAllRequests(); 
            closeModal('viewProcurementModal');
        } catch(err) {
            errorDiv.textContent = "Error: " + err.message;
            errorDiv.style.display = 'block';
        } finally {
            submitBtn.innerHTML = origText;
            submitBtn.disabled = false;
        }
    };
    reader.readAsDataURL(file);
}

// Legacy functions (kept for old statuses)
async function sendToFinance(id) {
    if (!confirm('Send this request to Finance for payment?')) return;
    try {
        await API.updateProcurementStatus(id, { status: 'pending-finance' });
        showToast('✅ Sent to Finance!', 'success');
        closeModal('viewProcurementModal');
        loadAllRequests();
        loadProcurementDashboard();
    } catch (err) {
        showToast('❌ Failed: ' + err.message, 'error');
    }
}

async function rejectRequest(id) {
    const res = await modernConfirm({
        title: '❌ Reject Request?',
        message: 'Provide a reason for rejecting this request.',
        type: 'danger',
        okText: '❌ Reject',
        cancelText: 'Cancel',
        needsReason: true,
        reasonLabel: 'Rejection Reason'
    });
    if (!res.confirmed) return;

    try {
        await API.updateProcurementStatus(id, { status: 'rejected', notes: res.reason });
        modernToast('❌ Rejected', 'Request has been rejected.', 'warning');
        closeModal('viewProcurementModal');
        loadAllRequests();
        loadProcurementDashboard();
    } catch (err) {
        modernToast('Failed', err.message, 'error');
    }
}

async function receiveStock(id) {
    // 1. Uliza uthibitisho kwa mtumiaji
    const res = await modernConfirm({
        title: '📦 Pokea Bidhaa (Stock)',
        message: 'Je, una uhakika bidhaa hizi zimefika na unataka kuziingiza kwenye Ghala (Stock)?',
        type: 'success',
        okText: 'Ndio, Pokea',
        cancelText: 'Ghairi'
    });
    
    if (!res.confirmed) return;
    
    try {
        // 2. Tuma ombi kwa API (Hakikisha API.receiveStock ipo kwenye api.js)
        await API.receiveStock(id); 
        
        // 3. Onyesha ujumbe wa mafanikio
        showToast('✅ Stock received successfully!', 'success');
        
        // 4. Refresh data zote ili mabadiliko yaonekane papo hapo
        closeModal('viewProcurementModal'); // Funga modal kama ilikuwa wazi
        loadAllRequests();                  // Refresh orodha ya maombi yote
        loadProcurementDashboard();         // Refresh takwimu za juu
        loadIncomingRequests();             // Refresh maombi mapya
        loadStockItems();                   // 🆕 Refresh orodha ya bidhaa zilizopo ghalani
        loadPaidProcurements();             // 🆕 Refresh orodha ya "Paid Procurements"
        
    } catch (err) {
        // 5. Kama kuna kosa, lionyeshe
        showToast('❌ Failed: ' + err.message, 'error');
    }
}
// ================================================================
// UTILITY: Toast — wraps modernToast for backward compatibility
// ================================================================
function showToast(message, type = 'success') {
  const titles = {
    success: '✅ Succesfully',
    error: '❌ There is some issue to handle',
    warning: '⚠️ Precaution',
    info: 'ℹ️ Information'
  };

  // Kama modernToast ipo (kwenye procurement.js), itumike
  if (typeof modernToast === 'function') {
    modernToast(titles[type] || 'Taarifa', message, type);
  } else {
    // Fallback (kama modernToast haipo)
    console.log(`[${type.toUpperCase()}] ${message}`);
  }
}
// ================================================================
// IMPREST PDF: DOWNLOAD & AUTO-ATTACH
// ================================================================

async function downloadAndAttachImprest() {
    const reqId = document.getElementById('pd_request_id').value;
    if (!reqId) return;
    
    // Tunaita function ile ya auto-fetch
    await autoFetchAndAttachPdf(reqId);
}
async function downloadImprestManually() {
    const reqId = document.getElementById('pd_request_id').value;
    if (!reqId) return;

    try {
        const response = await fetch(API.getImprestPdfUrl(reqId), {
            headers: {
                'Authorization': `Bearer ${Auth.getToken()}`
            }
        });

        if (!response.ok) {
            throw new Error("Imeshindikana kupata PDF. Hakikisha CEO ameidhinisha.");
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        
        // Fungua kwenye tab mpya
        window.open(url, '_blank');
        
        // Safisha memory
        setTimeout(() => window.URL.revokeObjectURL(url), 10000);

    } catch (error) {
        showToast('❌ ' + error.message, 'error');
    }
}
function openPurchaserDetailsModal(reqId) {
    const r = currentViewRequest || (typeof allRequests !== 'undefined' ? allRequests.find(x => x.id == reqId) : null);
    if(!r) { showToast('Request not found', 'error'); return; }

    document.getElementById('pd_request_id').value = reqId;
    document.getElementById('pd_total').value = r.total_amount || 0;
    
    // Futa file ya zamani na status
    const fileInput = document.getElementById('pd_imprest_file');
    fileInput.value = '';
    document.getElementById('pd_file_status').style.display = 'none';
    document.getElementById('pd_error').style.display = 'none';

    document.getElementById('purchaserDetailsModal').classList.add('show');

    // 🆕 AUTO-FETCH: Pakua na uweke kwenye input mara moja!
    autoFetchAndAttachPdf(reqId);
}

// Function mpya ya kupakua kimyakimya (background)
async function autoFetchAndAttachPdf(reqId) {
    const btn = document.getElementById('btnAutoAttachPdf');
    const statusTxt = document.getElementById('pd_file_status');
    const fileInput = document.getElementById('pd_imprest_file');
    
    if (!reqId) return;

    if (btn) {
        btn.innerHTML = '⏳ Inapakua PDF...';
        btn.disabled = true;
    }

    try {
        const response = await fetch(API.getImprestPdfUrl(reqId), {
            headers: {
                'Authorization': `Bearer ${Auth.getToken()}`
            }
        });

        if (!response.ok) {
            throw new Error("Imeshindikana kupakua PDF. Hakikisha CEO ameidhinisha.");
        }

        const blob = await response.blob();
        const fileName = `Imprest_${reqId}.pdf`;
        const file = new File([blob], fileName, { type: 'application/pdf' });

        // Weka kwenye input type="file"
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        fileInput.files = dataTransfer.files;

        // Onyesha ujumbe
        if (statusTxt) statusTxt.style.display = 'block';
        if (btn) btn.innerHTML = '✅ PDF Imeattach';

    } catch (error) {
        showToast('❌ ' + error.message, 'error');
        if (btn) btn.innerHTML = '📥 Download & Auto-Attach PDF';
        if (btn) btn.disabled = false;
    }
}
function renderLowStockList(items = []) {
    const container = document.getElementById('lowStockListContainer');
    if (!container) return;

    if (!items || items.length === 0) {
        container.innerHTML = '<p style="text-align:center;color:var(--gray-400);padding:12px 0;">✅ No low stock alerts.</p>';
        return;
    }

    container.innerHTML = items.map(item => `
        <div style="padding:10px 12px;border:1px solid rgba(245,158,11,0.25);background:rgba(245,158,11,0.04);border-radius:10px;margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                <strong style="font-size:13px;">${esc(item.item_name)}</strong>
                <span style="font-size:11px;padding:4px 7px;border-radius:999px;background:rgba(245,158,11,0.12);color:var(--orange);font-weight:800;">${Number(item.quantity || 0)} / ${Number(item.min_stock_level || 0)}</span>
            </div>
            <div style="font-size:11px;color:var(--gray-500);margin-top:4px;">${esc(item.category || 'General')} • ${esc(item.location || 'Store')}</div>
        </div>
    `).join('');
}

function renderStockSummary(summary = {}) {
    const grid = document.getElementById('stockSummaryGrid');
    if (!grid) return;

    const data = summary || {};
    const cards = [
        { label: 'Total Items', value: data.total_items ?? 0, icon: '📦' },
        { label: 'Total Qty', value: data.total_quantity ?? 0, icon: '🔢' },
        { label: 'Low Stock', value: data.low_stock_count ?? 0, icon: '⚠️' },
        { label: 'Out of Stock', value: data.out_of_stock_count ?? 0, icon: '❌' },
        { label: 'In Stock', value: data.in_stock_count ?? 0, icon: '✅' }
    ];

    grid.innerHTML = cards.map(card => `
        <div style="background:linear-gradient(135deg,#ffffff,#f8fafc);border:1px solid var(--gray-200);border-radius:14px;padding:16px;box-shadow:0 8px 20px rgba(15,23,42,0.04);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <span style="font-size:18px;">${card.icon}</span>
                <span style="font-size:10px;color:var(--gray-500);text-transform:uppercase;letter-spacing:0.08em;">${card.label}</span>
            </div>
            <div style="font-size:24px;font-weight:900;color:var(--primary);">${card.value}</div>
        </div>
    `).join('');

    const countWrap = document.getElementById('stockSummaryCount');
    if (countWrap) countWrap.textContent = data.total_items ?? 0;
}

async function loadStockSummary() {
    const grid = document.getElementById('stockSummaryGrid');
    if (!grid) return;

    try {
        const payload = await API.getStockSummary();
        renderStockSummary(payload?.summary || {});
        renderLowStockList(payload?.lowStockItems || []);
    } catch (err) {
        grid.innerHTML = `<div style="grid-column:1/-1; background:rgba(239,68,68,0.05); border:1px solid rgba(239,68,68,0.15); color:var(--red); border-radius:12px; padding:16px;">❌ ${esc(err.message)}</div>`;
    }
}
// ================================================================
// STOCK — MODERN TABLE & DASHBOARD
// ================================================================
let stockSearchTimeout = null;

// 1. LOAD STOCK ITEMS (Inajaza Table Mpya)
async function loadStockItems() {
  const tbody = document.getElementById('stockTableBody');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--gray-400);">⏳ Loading data...</td></tr>`;

  const category = document.getElementById('stockFilterCategory')?.value || '';
  const status = document.getElementById('stockFilterStatus')?.value || '';
  const search = document.getElementById('stockSearchInput')?.value || '';

  try {
    const [items, summaryData] = await Promise.all([
      API.getStockItems({ category, search }),
      API.getStockSummary().catch(() => null)
    ]);

    // Render summary (Hii inajaza kadi za juu)
    if (summaryData) {
      renderStockSummary(summaryData.summary || {});
    }

    // Hifadhi items kwa ajili ya dropdown ya Stock Out
    window._allStockItems = items;
    populateStockOutDropdown(items);

    if (!items || items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--gray-400);">📭 No stock items found. Click "➕ Add Stock" to get started.</td></tr>`;
      return;
    }

    // Filter by stock status (Frontend filtering)
    let filteredItems = items;
    if (status === 'in-stock') {
      filteredItems = items.filter(i => Number(i.quantity) > Number(i.min_stock_level));
    } else if (status === 'low-stock') {
      filteredItems = items.filter(i => Number(i.quantity) > 0 && Number(i.quantity) <= Number(i.min_stock_level));
    } else if (status === 'out-of-stock') {
      filteredItems = items.filter(i => Number(i.quantity) === 0);
    }

    // Render Table Rows
    tbody.innerHTML = filteredItems.map(item => {
      const qty = Number(item.quantity || 0);
      const min = Number(item.min_stock_level || 10);
      
      let badge = '<span style="background:rgba(34,197,94,0.1);color:#16a34a;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">✅ In Stock</span>';
      if (qty === 0) {
        badge = '<span style="background:rgba(239,68,68,0.1);color:#dc2626;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">❌ Out of Stock</span>';
      } else if (qty <= min) {
        badge = '<span style="background:rgba(245,158,11,0.1);color:#d97706;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">⚠️ Low Stock</span>';
      }

      return `
        <tr style="border-bottom:1px solid var(--gray-100); transition:background 0.2s;" onmouseover="this.style.background='var(--gray-50)'" onmouseout="this.style.background='white'">
          <td style="padding:14px;">
            <div style="font-weight:800; color:var(--primary); font-size:14px;">${esc(item.item_name)}</div>
            <div style="font-size:11px; color:var(--gray-500); font-family:monospace;">${esc(item.item_code || 'No Code')} • ${esc(item.specification || 'No Spec')}</div>
          </td>
          <td style="padding:14px; font-size:12px; font-weight:600; color:var(--gray-700);">${esc(item.category || 'General')}</td>
          <td style="padding:14px; font-size:12px; color:var(--gray-600);">${esc(item.location || '—')}</td>
          <td style="padding:14px; text-align:center;">
            <div style="font-size:16px; font-weight:900; color:${qty === 0 ? 'var(--red)' : (qty <= min ? 'var(--orange)' : 'var(--primary)')};">${qty}</div>
            <div style="font-size:10px; color:var(--gray-500); text-transform:uppercase;">${esc(item.unit || 'pcs')}</div>
          </td>
          <td style="padding:14px; text-align:right; font-weight:700; font-size:13px; color:var(--gray-800);">
            TSh ${Number(item.unit_price || 0).toLocaleString()}
          </td>
          <td style="padding:14px; text-align:center;">${badge}</td>
          <td style="padding:14px; text-align:center;">
            <div style="display:flex; gap:6px; justify-content:center;">
                <button onclick="openStockAdjustModal(${item.id}, '${esc(item.item_name).replace(/'/g, "\\'")}', ${qty})" style="padding:6px 12px; background:var(--gray-200); color:var(--gray-800); border:none; border-radius:6px; font-weight:700; font-size:11px; cursor:pointer;" title="Adjust Stock">
                    🔧 Adjust
                </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--red);">❌ ${esc(err.message)}</td></tr>`;
  }
}

// 2. RENDER STOCK SUMMARY
function renderStockSummary(summary) {
  const grid = document.getElementById('stockSummaryGrid');
  if (!grid) return;

  const data = summary || {};
  const cards = [
    { label: 'Total Items', value: data.total_items ?? 0, icon: '📦' },
    { label: 'Total Quantity', value: Number(data.total_quantity ?? 0).toFixed(0), icon: '🔢' },
    { label: 'Low Stock', value: data.low_stock_count ?? 0, icon: '⚠️' },
    { label: 'Out of Stock', value: data.out_of_stock_count ?? 0, icon: '❌' }
  ];

  grid.innerHTML = cards.map(card => `
    <div style="background:linear-gradient(135deg,#ffffff,#f8fafc);border:1px solid var(--gray-200);border-radius:14px;padding:16px;box-shadow:0 4px 12px rgba(15,23,42,0.04);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span style="font-size:20px;">${card.icon}</span>
        <span style="font-size:10px;color:var(--gray-500);text-transform:uppercase;letter-spacing:0.08em;font-weight:800;">${card.label}</span>
      </div>
      <div style="font-size:24px;font-weight:900;color:var(--primary);">${card.value}</div>
    </div>
  `).join('');

  const countWrap = document.getElementById('stockSummaryCount');
  if (countWrap) countWrap.textContent = data.total_items ?? 0;
}

// 3. DEBOUNCE SEARCH
function debounceLoadStock() {
  clearTimeout(stockSearchTimeout);
  stockSearchTimeout = setTimeout(loadStockItems, 250);
}

// ================================================================
// STOCK OUT (Form ya Kutoa Stock)
// ================================================================
function populateStockOutDropdown(items) {
  const select = document.getElementById('so_stockItemId');
  if (!select) return;

  select.innerHTML = '<option value="">-- Chagua Bidhaa --</option>';
  items.filter(i => i.quantity > 0).forEach(item => {
    select.innerHTML += `<option value="${item.id}">${esc(item.item_name)} (Iliyopo: ${item.quantity} ${item.unit})</option>`;
  });
}

async function submitStockOutForm() {
  const statusDiv = document.getElementById('so_status');
  const stockItemId = document.getElementById('so_stockItemId').value;
  const quantity = parseFloat(document.getElementById('so_quantity').value) || 0;
  const department = document.getElementById('so_department').value;
  const issuedTo = document.getElementById('so_issuedTo').value.trim();
  const notes = document.getElementById('so_notes').value.trim();

  if (!stockItemId || quantity <= 0 || !department || !issuedTo) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ Chagua bidhaa, weka idadi, chagua idara, na weka jina la mpokeaji.';
    return;
  }

  const btn = document.querySelector('#sub-stock-out button[onclick="submitStockOutForm()"]');
  btn.disabled = true;
  btn.innerHTML = '⏳ Issuing...';

  try {
    const res = await API.stockOut({ stockItemId, quantity, department, issuedTo, notes });
    showToast('✅ Stock imetolewa!', 'success');
   
    openVoucherModal(res.movement); 
    // Safisha form
    document.getElementById('so_stockItemId').value = '';
    document.getElementById('so_quantity').value = '';
    document.getElementById('so_issuedTo').value = '';
    document.getElementById('so_notes').value = '';
    statusDiv.className = 'status-msg';

    loadStockItems(); 
    loadStockTransactions(); 

  } catch (err) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ ' + err.message;
  } finally {
    btn.disabled = false;
    btn.innerHTML = '📤 Issue Item Now';
  }
}

// Function ya ku-print Voucher
function printIssueVoucher(movement) {
    const printWindow = window.open('', '_blank', 'width=800,height=600');
    printWindow.document.write(`
        <html>
        <head>
            <title>Issue Voucher - ${movement.reference}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 40px; }
                .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 20px; margin-bottom: 20px; }
                .header h1 { margin: 0; font-size: 24px; }
                .header p { margin: 5px 0; font-size: 14px; color: #555; }
                .details { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
                .details th, .details td { border: 1px solid #ccc; padding: 10px; text-align: left; }
                .details th { background: #f9f9f9; width: 30%; }
                .signatures { display: flex; justify-content: space-between; margin-top: 50px; }
                .sig-box { width: 45%; border-top: 1px solid #000; padding-top: 10px; text-align: center; font-size: 14px; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>MAK DC INVESTMENT COMPANY LTD</h1>
                <p>Procurement & Store Department</p>
                <h2 style="margin-top: 20px; text-decoration: underline;">STOCK ISSUE VOUCHER</h2>
            </div>
            
            <table class="details">
                <tr><th>Voucher No.</th><td><strong>${movement.reference}</strong></td></tr>
                <tr><th>Date Issued</th><td>${new Date(movement.created_at).toLocaleString()}</td></tr>
                <tr><th>Item Issued</th><td>${movement.item_name}</td></tr>
                <tr><th>Quantity</th><td><strong>${movement.quantity} ${movement.item_unit}</strong></td></tr>
                <tr><th>Department</th><td>${movement.department}</td></tr>
                <tr><th>Issued To (Receiver)</th><td><strong>${movement.issued_to}</strong></td></tr>
                <tr><th>Issued By (Store)</th><td>${movement.performed_by}</td></tr>
                <tr><th>Notes</th><td>${movement.reason || '-'}</td></tr>
            </table>

            <div class="signatures">
                <div class="sig-box">
                    <br><br>
                    <strong>Store Officer Signature</strong>
                </div>
                <div class="sig-box">
                    <br><br>
                    <strong>Receiver Signature</strong>
                </div>
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); }, 500);
}
// ================================================================
// STOCK MOVEMENTS (Transactions History)
// ================================================================
async function loadStockTransactions() {
  const tbody = document.getElementById('stockTransTableBody');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:30px;color:var(--gray-400);">⏳ Loading...</td></tr>`;

  try {
    const filters = {
      type: document.getElementById('movementFilterType')?.value || '',
      startDate: document.getElementById('movementStartDate')?.value || '',
      endDate: document.getElementById('movementEndDate')?.value || ''
    };

    const movements = await API.getStockMovements(filters);

    if (!movements || movements.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:30px;color:var(--gray-400);">📭 No movements found.</td></tr>`;
      return;
    }

    const typeIcons = {
      'in': '📥', 'out': '📤', 'adjustment': '🔧', 'damage': '❌',
      'return': '↩️', 'transfer': '🚚', 'production-in': '🏭', 
      'production-out': '🏭', 'asset-convert': '🏷️', 'sale': '💰'
    };

    tbody.innerHTML = movements.map(m => {
      const typeIcon = typeIcons[m.transaction_type] || '📋';
      const typeClass = ['in', 'return', 'production-in'].includes(m.transaction_type) ? 'approved' :
                        ['out', 'damage', 'production-out', 'sale'].includes(m.transaction_type) ? 'pending' : 'in-progress';
      
      return `
        <tr>
          <td style="font-size:11px;">${new Date(m.created_at).toLocaleDateString('en-GB')}</td>
          <td><strong style="font-family:monospace;font-size:11px;">${esc(m.movement_number || '—')}</strong></td>
          <td>
            <strong>${esc(m.item_name || '—')}</strong>
            ${m.item_code ? `<div style="font-size:10px;color:var(--gray-500);font-family:monospace;">${esc(m.item_code)}</div>` : ''}
          </td>
          <td><span class="status-badge ${typeClass}" style="font-size:10px;">${typeIcon} ${(m.transaction_type || '').toUpperCase()}</span></td>
          <td><strong>${Number(m.quantity || 0)}</strong> ${esc(m.item_unit || '')}</td>
          <td style="font-size:11px;color:var(--gray-600);">
            ${m.balance_before !== null ? `${Number(m.balance_before)} → ${Number(m.balance_after)}` : '—'}
          </td>
          <td style="font-size:11px;">${esc(m.department || '—')}</td>
          <td style="font-size:11px;color:var(--gray-600);">${esc(m.reference || m.reference_id || '—')}</td>
          <td style="font-size:11px;">${esc(m.performed_by || '—')}</td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:30px;color:var(--red);">❌ ${esc(err.message)}</td></tr>`;
  }
}
// ================================================================
// MODAL: ADD STOCK
// ================================================================
function openStockEntryModal() {
  document.getElementById('stockItemName').value = '';
  document.getElementById('stockCategory').value = 'Building Materials';
  document.getElementById('stockSpecification').value = '';
  document.getElementById('stockQty').value = '';
  document.getElementById('stockUnit').value = 'pcs';
  document.getElementById('stockPrice').value = '';
  document.getElementById('stockMinLevel').value = '10';
  document.getElementById('stockLocation').value = '';
  document.getElementById('stockNotes').value = '';
  document.getElementById('stockEntryStatus').className = 'status-msg';
  document.getElementById('stockEntryStatus').textContent = '';
  showModal('stockEntryModal');
}

async function submitStockEntry() {
  const statusDiv = document.getElementById('stockEntryStatus');
  const itemName = document.getElementById('stockItemName').value.trim();
  const quantity = parseFloat(document.getElementById('stockQty').value) || 0;
  
  if (!itemName) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ Item name ni lazima.';
    return;
  }
  if (quantity < 0) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ Quantity haiwezi kuwa hasi.';
    return;
  }

  const submitBtn = document.querySelector('#stockEntryModal button[onclick="submitStockEntry()"]');
  const originalHtml = submitBtn.innerHTML;
  submitBtn.disabled = true;
  submitBtn.innerHTML = '⏳ Saving...';

  try {
    await API.addStockItem({
      itemName,
      category: document.getElementById('stockCategory').value,
      specification: document.getElementById('stockSpecification').value.trim() || null,
      quantity,
      unit: document.getElementById('stockUnit').value,
      unitPrice: parseFloat(document.getElementById('stockPrice').value) || 0,
      minStockLevel: parseFloat(document.getElementById('stockMinLevel').value) || 10,
      location: document.getElementById('stockLocation').value.trim() || null,
      notes: document.getElementById('stockNotes').value.trim() || null
    });
    
    showToast('✅ Stock imeongezwa!', 'success');
    closeModal('stockEntryModal');
    loadStockItems();
  } catch (err) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ ' + err.message;
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalHtml;
  }
}

// ================================================================
// MODAL: ISSUE STOCK
// ================================================================
function openStockIssueModal(stockItemId, itemName, availableQty) {
  document.getElementById('issueStockItemId').value = stockItemId;
  document.getElementById('issueStockItemName').textContent = itemName || '—';
  document.getElementById('issueStockItemAvailable').textContent = 
    `Available: ${availableQty !== undefined ? availableQty : '—'}`;
  document.getElementById('issueStockQty').value = '';
  document.getElementById('issueStockDepartment').value = '';
  document.getElementById('issueStockIssuedTo').value = '';
  document.getElementById('issueStockNotes').value = '';
  document.getElementById('stockIssueStatus').className = 'status-msg';
  document.getElementById('stockIssueStatus').textContent = '';
  showModal('stockIssueModal');
}

async function submitStockIssue() {
  const statusDiv = document.getElementById('stockIssueStatus');
  const stockItemId = parseInt(document.getElementById('issueStockItemId').value);
  const quantity = parseFloat(document.getElementById('issueStockQty').value) || 0;
  const department = document.getElementById('issueStockDepartment').value;
  const issuedTo = document.getElementById('issueStockIssuedTo').value.trim();
  const notes = document.getElementById('issueStockNotes').value.trim();

  if (!quantity || quantity <= 0) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ Quantity lazima iwe zaidi ya 0.';
    return;
  }
  if (!department) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ Chagua department.';
    return;
  }

  const submitBtn = document.querySelector('#stockIssueModal button[onclick="submitStockIssue()"]');
  const originalHtml = submitBtn.innerHTML;
  submitBtn.disabled = true;
  submitBtn.innerHTML = '⏳ Issuing...';

  try {
    await API.stockOut({
      stockItemId,
      quantity,
      department,
      issuedTo: issuedTo || null,
      notes
    });
    
    showToast('✅ Stock imetolewa!', 'success');
    closeModal('stockIssueModal');
    loadStockItems();
  } catch (err) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ ' + err.message;
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalHtml;
  }
}

// ================================================================
// MODAL: ADJUST STOCK
// ================================================================
function openStockAdjustModal(stockItemId, itemName, currentQty) {
  document.getElementById('adjustStockItemId').value = stockItemId;
  document.getElementById('adjustStockItemName').textContent = itemName || '—';
  document.getElementById('adjustCurrentQty').value = currentQty;
  document.getElementById('adjustNewQty').value = currentQty;
  document.getElementById('adjustReason').value = '';
  document.getElementById('adjustNotes').value = '';
  document.getElementById('stockAdjustStatus').className = 'status-msg';
  document.getElementById('stockAdjustStatus').textContent = '';
  document.getElementById('adjustDiffBox').style.display = 'none';

  // Listener for diff
  const newQtyInput = document.getElementById('adjustNewQty');
  newQtyInput.oninput = function() {
    const current = parseFloat(document.getElementById('adjustCurrentQty').value) || 0;
    const newQty = parseFloat(this.value) || 0;
    const diff = newQty - current;
    
    const diffBox = document.getElementById('adjustDiffBox');
    const diffValue = document.getElementById('adjustDiffValue');
    
    if (diff !== 0) {
      diffBox.style.display = 'block';
      diffValue.textContent = (diff > 0 ? '+' : '') + diff + ` (${diff > 0 ? 'increase' : 'decrease'})`;
      diffValue.style.color = diff > 0 ? 'var(--green)' : 'var(--red)';
    } else {
      diffBox.style.display = 'none';
    }
  };
  
  showModal('stockAdjustModal');
}

async function submitStockAdjust() {
  const statusDiv = document.getElementById('stockAdjustStatus');
  const stockItemId = parseInt(document.getElementById('adjustStockItemId').value);
  const newQuantity = parseFloat(document.getElementById('adjustNewQty').value);
  const reason = document.getElementById('adjustReason').value;
  const notes = document.getElementById('adjustNotes').value.trim();

  if (isNaN(newQuantity) || newQuantity < 0) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ New quantity lazima iwe namba >= 0.';
    return;
  }
  if (!reason) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ Chagua reason.';
    return;
  }

  const submitBtn = document.querySelector('#stockAdjustModal button[onclick="submitStockAdjust()"]');
  const originalHtml = submitBtn.innerHTML;
  submitBtn.disabled = true;
  submitBtn.innerHTML = '⏳ Adjusting...';

  try {
    const result = await API.adjustStockItem({
      stockItemId,
      newQuantity,
      reason,
      notes
    });
    
    showToast('✅ Adjustment imefanyika!', 'success');
    closeModal('stockAdjustModal');
    loadStockItems();
  } catch (err) {
    statusDiv.className = 'status-msg error';
    statusDiv.textContent = '⚠ ' + err.message;
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalHtml;
  }
}
async function loadPendingReceives() {
    const tbody = document.getElementById('receiveTableBody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;">⏳ Loading...</td></tr>`;

    try {
        const data = await API.getPendingReceives();
        if (data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;">✅ No pending stock to receive.</td></tr>`;
            return;
        }
        tbody.innerHTML = data.map(m => `
            <tr>
                <td>${new Date(m.created_at).toLocaleDateString()}</td>
                <td><strong>${m.reference}</strong></td>
                <td>${m.item_name}</td>
                <td>${m.quantity} ${m.item_unit}</td>
                <td>${m.performed_by}</td>
                <td><span class="status-badge pending">Pending Receive</span></td>
                <td><button class="action-btn green" onclick="confirmReceiveItem(${m.id})">✅ Confirm Receive</button></td>
            </tr>
        `).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:red;">❌ ${err.message}</td></tr>`;
    }
}

async function confirmReceiveItem(id) {
    const res = await modernConfirm({
        title: '📥 Confirm Receive?',
        message: 'Je, una uhakika umepokea bidhaa hizi kikamilifu?',
        type: 'success',
        okText: '✅ Ndiyo, Nimepokea',
        cancelText: 'Cancel'
    });

    if (!res.confirmed) return;

    try {
        // Onyesha kitufe kimebonyezwa
        const btn = document.querySelector(`button[onclick="confirmReceiveItem(${id})"]`);
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '⏳ Receiving...';
        }

        await API.confirmReceive(id);
        showToast('✅ Bidhaa zimepokelewa kikamilifu!', 'success');
        
        // Refresh table
        loadPendingReceives();
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
        
        // Rudisha kitufe kama kilikuwa
        const btn = document.querySelector(`button[onclick="confirmReceiveItem(${id})"]`);
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '✅ Confirm Receive';
        }
    }
}
// ================================================================
// 1. RENDER TABLE (Badala ya Kadi)
// ================================================================
// Futa renderStockCard na uweke hii badala yake (iite kwenye loadStockItems)
function renderStockTableRows(filteredItems) {
    const tbody = document.getElementById('stockTableBody');
    if (filteredItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--gray-400);">📭 No items found.</td></tr>`;
        return;
    }

    tbody.innerHTML = filteredItems.map(item => {
        const qty = Number(item.quantity || 0);
        const min = Number(item.min_stock_level || 10);
        
        let badge = '<span style="background:rgba(34,197,94,0.1);color:#16a34a;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">✅ In Stock</span>';
        if (qty === 0) {
            badge = '<span style="background:rgba(239,68,68,0.1);color:#dc2626;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">❌ Out of Stock</span>';
        } else if (qty <= min) {
            badge = '<span style="background:rgba(245,158,11,0.1);color:#d97706;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">⚠️ Low Stock</span>';
        }

        return `
            <tr style="border-bottom:1px solid var(--gray-100);">
                <td style="padding:14px;">
                    <div style="font-weight:800; color:var(--primary); font-size:14px;">${esc(item.item_name)}</div>
                    <div style="font-size:11px; color:var(--gray-500); font-family:monospace;">${esc(item.item_code || 'No Code')} • ${esc(item.specification || 'No Spec')}</div>
                </td>
                <td style="padding:14px; font-size:12px; font-weight:600; color:var(--gray-700);">${esc(item.category || 'General')}</td>
                <td style="padding:14px; text-align:center;">
                    <div style="font-size:16px; font-weight:900; color:${qty === 0 ? 'var(--red)' : (qty <= min ? 'var(--orange)' : 'var(--primary)')};">${qty}</div>
                    <div style="font-size:10px; color:var(--gray-500); text-transform:uppercase;">${esc(item.unit || 'pcs')}</div>
                </td>
                <td style="padding:14px; text-align:right; font-weight:700; font-size:13px; color:var(--gray-800);">TSh ${Number(item.unit_price || 0).toLocaleString()}</td>
                <td style="padding:14px; text-align:center;">${badge}</td>
                <td style="padding:14px; text-align:center;">
                <div class="action-dropdown" id="dropdown-stock-${item.id}">
                    <button class="action-dropdown-btn" onclick="toggleActionDropdown(event, 'stock-${item.id}')">⋯</button>
                    <div class="action-dropdown-content">
                        <button onclick="openStockIssueModal(${item.id}, '${esc(item.item_name)}', ${qty})">📤 Issue to Dept</button>
                        <button onclick="openStockAdjustModal(${item.id}, '${esc(item.item_name)}', ${qty})">🔧 Adjust Stock</button>
                        <button onclick="openItemHistory(${item.id}, '${esc(item.item_name)}')">👁️ View Vouchers / History</button>
                    </div>
                </div>
            </td>
            </tr>
        `;
    }).join('');
}

// ================================================================
// 2. FOMU YA STOCK OUT NA HISTORY YAKE
// ================================================================
// Futa submitStockOutForm ya awali na uweke hii:
async function submitStockOutForm() {
    const statusDiv = document.getElementById('so_status');
    const stockItemId = document.getElementById('so_stockItemId').value;
    const quantity = parseFloat(document.getElementById('so_quantity').value) || 0;
    const department = document.getElementById('so_department').value;
    const issuedTo = document.getElementById('so_issuedTo').value.trim();
    const notes = document.getElementById('so_notes').value.trim();

    if (!stockItemId || quantity <= 0 || !department || !issuedTo) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Jaza sehemu zote zilizo na alama nyekundu (*).';
        return;
    }

    const btn = document.querySelector('#sub-stock-out button[onclick="submitStockOutForm()"]');
    btn.disabled = true;
    btn.innerHTML = '⏳ Issuing...';

    try {
        const res = await API.stockOut({ stockItemId, quantity, department, issuedTo, notes });
        showToast('✅ Stock imetolewa!', 'success');
        
        // Print Voucher Mpya
        printIssueVoucher(res.movement); 

        // Safisha form
        document.getElementById('so_stockItemId').value = '';
        document.getElementById('so_quantity').value = '';
        document.getElementById('so_issuedTo').value = '';
        document.getElementById('so_notes').value = '';
        statusDiv.className = 'status-msg';

        loadStockItems(); 
        loadRecentStockOuts(); // Hii ita-update history upande wa kulia

    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
    } finally {
        btn.disabled = false;
        btn.innerHTML = '📤 Issue Item Now';
    }
}

// Load Recent Stock Outs (Kwa ajili ya upande wa kulia)
async function loadRecentStockOuts() {
    const container = document.getElementById('recentStockOutContainer');
    if (!container) return;
    
    try {
        const movements = await API.getStockMovements({ type: 'out', limit: 5 });
        if (movements.length === 0) {
            container.innerHTML = '<p style="text-align:center;color:var(--gray-400);font-size:13px;">No recent issues.</p>';
            return;
        }
        
        container.innerHTML = movements.map(m => `
            <div style="padding:12px; border:1px solid var(--gray-200); border-radius:8px; background:var(--gray-50); display:flex; justify-content:space-between; align-items:center;">
                <div>
                    <div style="font-weight:800; font-size:13px; color:var(--primary);">${esc(m.item_name)}</div>
                    <div style="font-size:11px; color:var(--gray-600);">${esc(m.quantity)} ${esc(m.item_unit)} to <strong>${esc(m.department)}</strong></div>
                    <div style="font-size:10px; color:var(--gray-400); margin-top:2px;">${new Date(m.created_at).toLocaleString()}</div>
                </div>
                <button onclick='openVoucherModal(${JSON.stringify(m).replace(/'/g, "&#39;")})' style="padding:6px 10px; background:white; border:1px solid var(--gray-300); border-radius:6px; font-size:11px; font-weight:700; cursor:pointer;">
                    👁️ View
                </button>
            </div>
        `).join('');
    } catch (err) {
        container.innerHTML = `<p style="color:red;">${err.message}</p>`;
    }
}
let currentVoucherData = null;

function openVoucherModal(movement) {
    currentVoucherData = movement;
    const isIn = movement.transaction_type === 'in';
    const isOut = movement.transaction_type === 'out';
    
    // Set Header
    document.getElementById('voucherTitle').textContent = isIn ? 'Goods Received Note (GRN)' : 'Store Issue Voucher (SIV)';
    document.getElementById('voucherSubtitle').textContent = movement.reference || movement.movement_number;
    document.getElementById('voucherIcon').textContent = isIn ? '📥' : '📤';

    // Set Body
    const body = document.getElementById('voucherContent');
    body.innerHTML = `
        <div style="text-align:center; margin-bottom: 25px; border-bottom: 2px dashed var(--gray-300); padding-bottom: 20px;">
            <h1 style="margin:0; font-size: 26px; color: var(--primary); letter-spacing: 1px;">MAK DC INVESTMENT</h1>
            <p style="margin:5px 0 0 0; font-size: 13px; color: var(--gray-500);">Procurement & Store Department</p>
            <div style="display:inline-block; margin-top: 12px; background: var(--gold); color: var(--primary-dark); padding: 4px 16px; border-radius: 20px; font-weight: 800; font-size: 14px;">
                ${isIn ? 'GOODS RECEIVED NOTE' : 'STORE ISSUE VOUCHER'}
            </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:15px; margin-bottom: 25px;">
            <div style="background:white; padding: 15px; border-radius: 10px; border: 1px solid var(--gray-200);">
                <div style="font-size:10px; font-weight:800; color:var(--gray-400); text-transform:uppercase; margin-bottom:5px;">Voucher Number</div>
                <div style="font-size:15px; font-weight:900; color:var(--primary); font-family:monospace;">${movement.reference || 'N/A'}</div>
            </div>
            <div style="background:white; padding: 15px; border-radius: 10px; border: 1px solid var(--gray-200);">
                <div style="font-size:10px; font-weight:800; color:var(--gray-400); text-transform:uppercase; margin-bottom:5px;">Date & Time</div>
                <div style="font-size:14px; font-weight:700;">${new Date(movement.created_at).toLocaleString()}</div>
            </div>
        </div>

        <div style="background: white; border: 1px solid var(--gray-200); border-radius: 10px; overflow: hidden; margin-bottom: 25px;">
            <table style="width:100%; border-collapse: collapse; font-size: 13px;">
                <thead style="background:var(--gray-50); border-bottom:2px solid var(--gray-200);">
                    <tr>
                        <th style="padding:12px; text-align:left; color:var(--gray-600);">Item Description</th>
                        <th style="padding:12px; text-align:center; color:var(--gray-600);">Quantity</th>
                        <th style="padding:12px; text-align:right; color:var(--gray-600);">Balance</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td style="padding:15px;">
                            <div style="font-weight:800; color:var(--primary);">${esc(movement.item_name)}</div>
                            <div style="font-size:11px; color:var(--gray-500);">${esc(movement.item_code || '')}</div>
                        </td>
                        <td style="padding:15px; text-align:center; font-size:16px; font-weight:800; color:${isIn ? 'var(--green)' : 'var(--red)'};">
                            ${isIn ? '+' : '-'}${movement.quantity} ${esc(movement.item_unit)}
                        </td>
                        <td style="padding:15px; text-align:right; font-weight:700; color:var(--gray-600);">
                            ${movement.balance_before} → ${movement.balance_after}
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:15px; margin-bottom: 30px;">
            <div style="background: var(--gray-50); padding: 15px; border-radius: 10px;">
                <div style="font-size:10px; font-weight:800; color:var(--gray-400); text-transform:uppercase; margin-bottom:8px;">${isIn ? 'Received From' : 'Issued To'}</div>
                <div style="font-size:14px; font-weight:700;">${isIn ? (movement.department || 'Supplier') : (movement.issued_to || 'Department')}</div>
            </div>
            <div style="background: var(--gray-50); padding: 15px; border-radius: 10px;">
                <div style="font-size:10px; font-weight:800; color:var(--gray-400); text-transform:uppercase; margin-bottom:8px;">${isIn ? 'Received By' : 'Issued By'}</div>
                <div style="font-size:14px; font-weight:700;">${movement.performed_by}</div>
            </div>
        </div>

        <div style="margin-bottom: 20px;">
            <div style="font-size:10px; font-weight:800; color:var(--gray-400); text-transform:uppercase; margin-bottom:5px;">Notes / Purpose</div>
            <div style="font-size:13px; color:var(--gray-700); background: var(--gray-50); padding: 12px; border-radius: 8px;">${movement.reason || 'No additional notes.'}</div>
        </div>

        <div style="display:flex; justify-content:space-between; margin-top: 50px;">
            <div style="width:45%; border-top: 1px solid var(--gray-400); padding-top: 10px; text-align:center; font-size:12px; font-weight:700; color:var(--gray-500);">
                Authorized Signature
            </div>
            <div style="width:45%; border-top: 1px solid var(--gray-400); padding-top: 10px; text-align:center; font-size:12px; font-weight:700; color:var(--gray-500);">
                ${isIn ? 'Supplier / Deliverer Signature' : 'Receiver Signature'}
            </div>
        </div>
    `;

    showModal('viewVoucherModal');
}
function printCurrentVoucher() {
    if (!currentVoucherData) return;
    const content = document.getElementById('voucherContent').innerHTML;
    const printWindow = window.open('', '_blank', 'width=800,height=800');
    
    printWindow.document.write(`
        <html>
        <head>
            <title>Voucher - ${currentVoucherData.reference}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 40px; }
                table { width: 100%; border-collapse: collapse; }
                th, td { border: 1px solid #ddd; padding: 10px; }
                .status-badge { background: #f1f5f9; color: #333; padding: 4px 10px; border-radius: 10px; font-size: 12px; }
            </style>
        </head>
        <body>${content}</body>
        </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
}
async function openItemHistory(itemId, itemName) {
    // 1. Onyesha Modal ya loading kwanza
    document.getElementById('voucherTitle').textContent = `History: ${itemName}`;
    document.getElementById('voucherSubtitle').textContent = `All In/Out Movements`;
    document.getElementById('voucherIcon').textContent = '📜';
    document.getElementById('voucherContent').innerHTML = '<p style="text-align:center;padding:30px;">⏳ Loading history...</p>';
    
    // 2. Badilisha kitufe cha Print kuwa "Close" kwa muda
    const footer = document.querySelector('#viewVoucherModal .modal-footer');
    footer.innerHTML = `<button onclick="closeModal('viewVoucherModal')" style="padding:10px 20px;background:var(--gray-100);color:var(--gray-700);border:none;border-radius:8px;font-weight:700;cursor:pointer;">Close</button>`;
    
    showModal('viewVoucherModal');

    // 3. Pata data
    try {
        const movements = await API.getStockMovements({ stockItemId: itemId, limit: 50 });
        
        if (movements.length === 0) {
            document.getElementById('voucherContent').innerHTML = '<p style="text-align:center;padding:30px;color:var(--gray-500);">No movements found for this item.</p>';
            return;
        }

        // 4. Jenga table ya history
        let html = `
            <div style="background:white; border:1px solid var(--gray-200); border-radius:10px; overflow:hidden;">
                <table style="width:100%; border-collapse:collapse; font-size:13px;">
                    <thead style="background:var(--gray-50); border-bottom:2px solid var(--gray-200);">
                        <tr>
                            <th style="padding:12px; text-align:left;">Date</th>
                            <th style="padding:12px; text-align:left;">Voucher No.</th>
                            <th style="padding:12px; text-align:center;">Type</th>
                            <th style="padding:12px; text-align:center;">Qty</th>
                            <th style="padding:12px; text-align:right;">Balance</th>
                            <th style="padding:12px; text-align:center;">Action</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        movements.forEach(m => {
            const isIn = ['in', 'return', 'production-in'].includes(m.transaction_type);
            const typeColor = isIn ? 'var(--green)' : (m.transaction_type === 'adjustment' ? 'var(--blue)' : 'var(--red)');
            const typeSign = isIn ? '+' : (m.transaction_type === 'adjustment' ? '' : '-');
            
            html += `
                <tr style="border-bottom:1px solid var(--gray-100);">
                    <td style="padding:12px;">${new Date(m.created_at).toLocaleDateString()}</td>
                    <td style="padding:12px; font-family:monospace; font-weight:700;">${m.reference || m.movement_number}</td>
                    <td style="padding:12px; text-align:center; font-weight:800; color:${typeColor};">${m.transaction_type.toUpperCase()}</td>
                    <td style="padding:12px; text-align:center; font-weight:800; color:${typeColor};">${typeSign}${m.quantity}</td>
                    <td style="padding:12px; text-align:right; color:var(--gray-600);">${m.balance_before} → ${m.balance_after}</td>
                    <td style="padding:12px; text-align:center;">
                        <button onclick='openVoucherModal(${JSON.stringify(m).replace(/'/g, "&#39;")})' style="padding:4px 10px; background:var(--gray-200); border:none; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer;">View Voucher</button>
                    </td>
                </tr>
            `;
        });

        html += `</tbody></table></div>`;
        document.getElementById('voucherContent').innerHTML = html;

    } catch (err) {
        document.getElementById('voucherContent').innerHTML = `<p style="color:red; text-align:center; padding:30px;">❌ ${err.message}</p>`;
    }
}
// ================================================================
// 3. VOUCHER MPYA (KISASA)
// ================================================================
function printIssueVoucher(m) {
    const printWindow = window.open('', '_blank', 'width=800,height=700');
    printWindow.document.write(`
        <html>
        <head>
            <title>Issue Voucher - ${m.reference || m.movement_number}</title>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap');
                body { font-family: 'Inter', sans-serif; padding: 40px; color: #333; }
                .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #01579B; padding-bottom: 20px; margin-bottom: 30px; }
                .logo { width: 80px; height: 80px; border-radius: 50%; border: 2px solid #f59e0b; }
                .company-info h1 { margin: 0; font-size: 24px; color: #01579B; text-transform: uppercase; letter-spacing: 1px; }
                .company-info p { margin: 4px 0; font-size: 13px; color: #666; font-weight: 600; }
                .voucher-title { text-align: center; margin-bottom: 30px; }
                .voucher-title h2 { margin: 0; font-size: 22px; color: #f59e0b; letter-spacing: 2px; text-transform: uppercase; }
                .voucher-title span { font-size: 14px; font-weight: 800; color: #333; background: #f1f5f9; padding: 4px 12px; border-radius: 20px; display: inline-block; margin-top: 8px; }
                .details-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 40px; }
                .info-box { border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; background: #f8fafc; }
                .info-box h4 { margin: 0 0 12px 0; font-size: 12px; color: #64748b; text-transform: uppercase; letter-spacing: 1px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; }
                .info-row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 14px; }
                .info-row span:first-child { color: #64748b; font-weight: 600; }
                .info-row span:last-child { font-weight: 800; color: #1e293b; }
                .item-table { width: 100%; border-collapse: collapse; margin-bottom: 40px; }
                .item-table th, .item-table td { border: 1px solid #e2e8f0; padding: 12px; text-align: left; font-size: 14px; }
                .item-table th { background: #01579B; color: white; text-transform: uppercase; font-size: 12px; }
                .signatures { display: flex; justify-content: space-between; margin-top: 60px; }
                .sig-box { width: 45%; border-top: 2px solid #01579B; padding-top: 10px; text-align: center; font-size: 13px; font-weight: 700; color: #333; }
                .footer { text-align: center; font-size: 11px; color: #94a3b8; margin-top: 50px; border-top: 1px dashed #e2e8f0; padding-top: 15px; }
            </style>
        </head>
        <body>
            <div class="header">
                <div style="display:flex; align-items:center; gap:15px;">
                    <img src="http://127.0.0.1:5500/frontend/assets/makdc-logo.jpg" class="logo" onerror="this.style.display='none'">
                    <div class="company-info">
                        <h1>MAK DC INVESTMENT</h1>
                        <p>Procurement & Store Department</p>
                        <p>www.makdc.co.tz | info@makdc.co.tz</p>
                    </div>
                </div>
                <div style="text-align:right;">
                    <div style="font-size:12px; color:#64748b; font-weight:600;">DATE</div>
                    <div style="font-size:14px; font-weight:800;">${new Date(m.created_at || Date.now()).toLocaleDateString('en-GB', {day:'2-digit', month:'short', year:'numeric'})}</div>
                </div>
            </div>

            <div class="voucher-title">
                <h2>Stock Issue Voucher</h2>
                <span>${m.reference || 'N/A'}</span>
            </div>

            <div class="details-grid">
                <div class="info-box">
                    <h4>Issue Details</h4>
                    <div class="info-row"><span>Issued To:</span> <span>${m.issued_to || '—'}</span></div>
                    <div class="info-row"><span>Department:</span> <span>${m.department || '—'}</span></div>
                    <div class="info-row"><span>Issued By:</span> <span>${m.performed_by || '—'}</span></div>
                </div>
                <div class="info-box">
                    <h4>Reference</h4>
                    <div class="info-row"><span>Movement #:</span> <span>${m.movement_number || '—'}</span></div>
                    <div class="info-row"><span>Status:</span> <span style="color:#16a34a;">ISSUED</span></div>
                    <div class="info-row"><span>Time:</span> <span>${new Date(m.created_at || Date.now()).toLocaleTimeString()}</span></div>
                </div>
            </div>

            <table class="item-table">
                <thead>
                    <tr>
                        <th>Item Description</th>
                        <th style="text-align:center;">Quantity</th>
                        <th style="text-align:center;">Unit</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td><strong>${m.item_name}</strong></td>
                        <td style="text-align:center; font-weight:800; font-size:16px;">${m.quantity}</td>
                        <td style="text-align:center;">${m.item_unit || 'pcs'}</td>
                    </tr>
                </tbody>
            </table>

            <div style="margin-bottom: 20px;">
                <div style="font-size:12px; color:#64748b; font-weight:600; text-transform:uppercase; margin-bottom:5px;">Notes / Purpose</div>
                <div style="font-size:14px; color:#1e293b; background:#f8fafc; padding:15px; border-radius:8px; border:1px solid #e2e8f0;">
                    ${m.reason || 'No additional notes.'}
                </div>
            </div>

            <div class="signatures">
                <div class="sig-box">
                    <br><br><br>
                    Store Officer Signature
                </div>
                <div class="sig-box">
                    <br><br><br>
                    Receiver Signature
                </div>
            </div>

            <div class="footer">
                This is a computer-generated document. No signature is required if printed directly from the system.<br>
                Generated by MAK DC Procurement & Store System
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); }, 500);
}
async function loadPendingReceives() {
    const tbody = document.getElementById('receiveTableBody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;">⏳ Loading...</td></tr>`;

    try {
        const data = await API.getPendingReceives();
        if (data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;">✅ No pending stock to receive.</td></tr>`;
            return;
        }
        tbody.innerHTML = data.map(m => `
            <tr>
                <td>${new Date(m.created_at).toLocaleDateString()}</td>
                <td><strong>${m.reference}</strong></td>
                <td>${m.item_name}</td>
                <td>${m.quantity} ${m.item_unit}</td>
                <td>${m.performed_by}</td>
                <td><span class="status-badge pending">Pending Receive</span></td>
                <td><button class="action-btn green" onclick="confirmReceiveItem(${m.id})">✅ Confirm Receive</button></td>
            </tr>
        `).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:red;">❌ ${err.message}</td></tr>`;
    }
}
// ================================================================
// ASSETS MODULE
// ================================================================
let assetSearchTimeout = null;
let currentAssets = [];

async function loadAssets() {
    const tbody = document.getElementById('assetsTableBody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--gray-400);">⏳ Loading data...</td></tr>`;

    const category = document.getElementById('assetFilterCategory')?.value || '';
    const status = document.getElementById('assetFilterStatus')?.value || '';
    const search = document.getElementById('assetSearchInput')?.value || '';

    try {
        // Tunachukua assets na stats kwa mpigo
        const [assets, stats] = await Promise.all([
            API.getAssets({ category, status, search }),
            API.getAssetStats().catch(() => null)
        ]);

        currentAssets = Array.isArray(assets) ? assets : [];
        
        // Sasisha namba ya badge
        const countBadge = document.getElementById('assetsCount');
        if (countBadge) countBadge.textContent = currentAssets.length;

        // Render Stats Cards
        if (stats) {
            document.getElementById('assetStatsGrid').innerHTML = `
                <div class="stat-card"><div class="stat-icon">🏷️</div><div class="stat-number">${stats.total ?? 0}</div><div class="stat-label">Total Assets</div></div>
                <div class="stat-card"><div class="stat-icon">✅</div><div class="stat-number">${stats.active ?? 0}</div><div class="stat-label">Active</div></div>
                <div class="stat-card"><div class="stat-icon">🔧</div><div class="stat-number">${stats.inMaintenance ?? 0}</div><div class="stat-label">In Maintenance</div></div>
                <div class="stat-card"><div class="stat-icon">💰</div><div class="stat-number">TSh ${Number(stats.totalCurrentValue ?? 0).toLocaleString()}</div><div class="stat-label">Total Value</div></div>
            `;
        }

        if (currentAssets.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--gray-400);">📭 No assets found.</td></tr>`;
            return;
        }

        // Render Table Rows
        tbody.innerHTML = currentAssets.map(a => {
            let badge = '<span style="background:rgba(34,197,94,0.1);color:#16a34a;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">✅ Active</span>';
            if (a.status === 'In Maintenance') {
                badge = '<span style="background:rgba(245,158,11,0.1);color:#d97706;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">🔧 Maintenance</span>';
            } else if (a.status === 'Retired' || a.status === 'Disposed') {
                badge = '<span style="background:rgba(239,68,68,0.1);color:#dc2626;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">❌ ' + a.status + '</span>';
            }
            return `
                <tr style="border-bottom:1px solid var(--gray-100);">
                    <td style="padding:14px;">
                        <div style="font-weight:800; color:var(--primary); font-size:14px;">${esc(a.name)}</div>
                        <div style="font-size:11px; color:var(--gray-500); font-family:monospace;">${esc(a.asset_tag)} • ${esc(a.serial_number || 'No Serial')}</div>
                    </td>
                    <td style="padding:14px; font-size:12px; font-weight:600; color:var(--gray-700);">${esc(a.category)}</td>
                    <td style="padding:14px;">
                        <div style="font-size:12px; font-weight:700; color:var(--gray-700);">${esc(a.custodian_name || 'Unassigned')}</div>
                        <div style="font-size:11px; color:var(--gray-500);">${esc(a.location || '—')}</div>
                    </td>
                    <td style="padding:14px; text-align:right; font-weight:800; font-size:13px; color:var(--primary);">
                        TSh ${Number(a.current_value || 0).toLocaleString()}
                    </td>
                    <td style="padding:14px; text-align:center;">${badge}</td>
                    <td style="padding:14px; text-align:center;">
                        <div class="action-dropdown" id="dropdown-asset-${a.id}">
                            <button class="action-dropdown-btn" onclick="toggleActionDropdown(event, 'asset-${a.id}')">⋯</button>
                            <div class="action-dropdown-content">
                                <button onclick="viewAssetDetail(${a.id})">👁️ View Details</button>
                                <button onclick="openAssetHistory(${a.id}, '${esc(a.name).replace(/'/g, "\\'")}')">📊 View Maintenance Cost</button>
                                <button onclick="openAssetModal(${a.id})">🖊️ Edit Asset</button>
                                <button onclick="openMaintenanceModal(${a.id}, '${esc(a.name).replace(/'/g, "\\'")}')">🔧 Add Maintenance</button>
                                <button class="text-red" onclick="retireAssetPrompt(${a.id})">🗑️ Retire Asset</button>
                            </div>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error('loadAssets error:', err);
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--red);">❌ ${esc(err.message)}</td></tr>`;
    }
}
function debounceLoadAssets() {
    clearTimeout(assetSearchTimeout);
    assetSearchTimeout = setTimeout(loadAssets, 250);
}
async function viewAssetDetail(id) {
    try {
        const asset = await API.getAsset(id);
        
        document.getElementById('va_title').textContent = asset.name;
        document.getElementById('va_tag').textContent = asset.asset_tag;
        
        // QR Code
        const qrImg = document.getElementById('va_qr');
        if (asset.qr_code) {
            qrImg.src = asset.qr_code;
        } else {
            qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${asset.asset_tag}`;
        }

        // Status Badge
        const statusEl = document.getElementById('va_status');
        statusEl.textContent = asset.status;
        if (asset.status === 'Active') {
            statusEl.style.background = '#dcfce7'; statusEl.style.color = '#166534';
        } else if (asset.status === 'In Maintenance') {
            statusEl.style.background = '#fef3c7'; statusEl.style.color = '#92400e';
        } else {
            statusEl.style.background = '#fee2e2'; statusEl.style.color = '#991b1b';
        }

        // Details
        document.getElementById('va_category').textContent = asset.category || '—';
        document.getElementById('va_serial').textContent = asset.serial_number || '—';
        document.getElementById('va_location').textContent = asset.location || '—';
        document.getElementById('va_custodian').textContent = asset.custodian_name || '—';
        
        document.getElementById('va_current_value').textContent = `TSh ${Number(asset.current_value || 0).toLocaleString()}`;
        document.getElementById('va_purchase_value').textContent = `TSh ${Number(asset.purchase_value || 0).toLocaleString()}`;
        
        document.getElementById('va_description').textContent = asset.description || asset.notes || 'No description provided.';

        showModal('viewAssetModal');
    } catch (err) {
        showToast(err.message, 'error');
    }
}
function printAssetDetails() {
    const printWindow = window.open('', '_blank', 'width=600,height=600');
    const tag = document.getElementById('va_tag').textContent;
    const name = document.getElementById('va_title').textContent;
    const qr = document.getElementById('va_qr').src;
    
    printWindow.document.write(`
        <html>
        <head>
            <title>Asset Label - ${tag}</title>
            <style>
                body { font-family: Arial; text-align: center; padding: 20px; }
                .label { border: 2px dashed #333; padding: 20px; width: 300px; margin: 0 auto; border-radius: 10px; }
                .qr { width: 150px; height: 150px; margin-bottom: 10px; }
                h2 { margin: 0; font-size: 18px; }
                h3 { margin: 5px 0; font-size: 14px; color: #555; }
                p { margin: 5px 0; font-size: 12px; font-weight: bold; }
            </style>
        </head>
        <body onload="window.print(); window.close();">
            <div class="label">
                <img src="${qr}" class="qr">
                <h2>${name}</h2>
                <h3>${tag}</h3>
                <p>MAK DC INVESTMENT CO. LTD</p>
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
}// ================================================================
// ASSET MODAL: ADD / EDIT
// ================================================================
function openAssetModal(id = null) {
    // Safisha fomu
    document.getElementById('asset_id').value = id || '';
    document.getElementById('asset_name').value = '';
    document.getElementById('asset_category').value = 'Equipment';
    document.getElementById('asset_serial').value = '';
    document.getElementById('asset_pdate').value = new Date().toISOString().split('T')[0];
    document.getElementById('asset_value').value = '';
    document.getElementById('asset_life').value = '5';
    document.getElementById('asset_location').value = '';
    document.getElementById('asset_custodian').value = '';
    document.getElementById('asset_notes').value = '';
    document.getElementById('asset_error').style.display = 'none';

    if (id) {
        // Kama ni Edit, tafuta asset kwenye `currentAssets` (tuliipatia data kwenye loadAssets)
        document.getElementById('assetModalTitle').textContent = '🖊️ Edit Asset';
        const asset = currentAssets.find(a => a.id == id);
        
        if (asset) {
            document.getElementById('asset_name').value = asset.name || '';
            document.getElementById('asset_category').value = asset.category || 'Equipment';
            document.getElementById('asset_serial').value = asset.serial_number || '';
            document.getElementById('asset_pdate').value = asset.purchase_date ? asset.purchase_date.split('T')[0] : '';
            document.getElementById('asset_value').value = asset.purchase_value || '';
            document.getElementById('asset_life').value = asset.useful_life_years || 5;
            document.getElementById('asset_location').value = asset.location || '';
            document.getElementById('asset_custodian').value = asset.custodian_name || '';
            document.getElementById('asset_notes').value = asset.notes || '';
        }
    } else {
        document.getElementById('assetModalTitle').textContent = '📝 Add New Asset';
    }

    showModal('assetModal');
}
async function submitAsset() {
    const id = document.getElementById('asset_id').value;
    const btn = document.getElementById('saveAssetBtn');
    const errDiv = document.getElementById('asset_error');
    
    const data = {
        name: document.getElementById('asset_name').value.trim(),
        category: document.getElementById('asset_category').value,
        serialNumber: document.getElementById('asset_serial').value.trim(),
        purchaseDate: document.getElementById('asset_pdate').value || null,
        purchaseValue: parseFloat(document.getElementById('asset_value').value) || 0,
        usefulLifeYears: parseInt(document.getElementById('asset_life').value) || 5,
        location: document.getElementById('asset_location').value.trim(),
        custodianName: document.getElementById('asset_custodian').value.trim(),
        notes: document.getElementById('asset_notes').value.trim()
    };

    if (!data.name || !data.purchaseValue) {
        errDiv.textContent = '⚠️ Jina na Bei ya Manunuzi ni lazima!';
        errDiv.style.display = 'block';
        return;
    }

    btn.innerHTML = '⏳ Saving...';
    btn.disabled = true;

    try {
        if (id) {
            await API.updateAsset(id, data);
            showToast('✅ Asset updated!', 'success');
        } else {
            await API.createAsset(data);
            showToast('✅ Asset created with QR Code!', 'success');
        }
        closeModal('assetModal');
        loadAssets(); // Refresh table
    } catch (err) {
        errDiv.textContent = '❌ ' + err.message;
        errDiv.style.display = 'block';
    } finally {
        btn.innerHTML = '💾 Save Asset';
        btn.disabled = false;
    }
}
// ================================================================
// MAINTENANCE & RETIRE LOGIC
// ================================================================

// 1. Open Maintenance Modal
function openMaintenanceModal(assetId, assetName) {
    document.getElementById('mt_assetId').value = assetId;
    document.getElementById('mt_assetName').textContent = assetName || '—';
    document.getElementById('mt_type').value = 'routine';
    document.getElementById('mt_status').value = 'pending';
    document.getElementById('mt_desc').value = '';
    document.getElementById('mt_cost').value = '';
    document.getElementById('mt_performedBy').value = '';
    document.getElementById('mt_error').style.display = 'none';
    showModal('maintenanceModal');
}

// 2. Submit Maintenance
async function submitMaintenance() {
    const id = document.getElementById('mt_assetId').value;
    const desc = document.getElementById('mt_desc').value.trim();
    const errDiv = document.getElementById('mt_error');

    if (!desc) {
        errDiv.textContent = '⚠️ Description ni lazima!';
        errDiv.style.display = 'block';
        return;
    }

    const data = {
        type: document.getElementById('mt_type').value,
        status: document.getElementById('mt_status').value,
        description: desc,
        cost: parseFloat(document.getElementById('mt_cost').value) || 0,
        performedBy: document.getElementById('mt_performedBy').value.trim()
    };

    const btn = document.querySelector('#maintenanceModal button[onclick="submitMaintenance()"]');
    btn.innerHTML = '⏳ Saving...';
    btn.disabled = true;

    try {
        await API.createAssetMaintenance(id, data);
        showToast('✅ Maintenance imerekodiwa!', 'success');
        closeModal('maintenanceModal');
        loadAssets(); // Refresh table ya Assets
        loadMaintenanceLog(); // Refresh table ya Maintenance
    } catch (err) {
        errDiv.textContent = '❌ ' + err.message;
        errDiv.style.display = 'block';
    } finally {
        btn.innerHTML = '💾 Save Maintenance';
        btn.disabled = false;
    }
}

// 3. Retire Asset
async function retireAssetPrompt(id) {
    const res = await modernConfirm({
        title: '🗑️ Retire Asset?',
        message: 'Una uhakika unataka kustaafisha asset hii? Haitaonekana kwenye orodha ya assets zinazotumika.',
        type: 'danger',
        okText: '🗑️ Retire',
        needsReason: true,
        reasonLabel: 'Sababu ya kustaafisha'
    });
    if (!res.confirmed) return;

    try {
        await API.retireAsset(id, { reason: res.reason });
        showToast('✅ Asset imestaafishwa!', 'success');
        loadAssets();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// 4. Load Maintenance Log
async function loadMaintenanceLog() {
    const tbody = document.getElementById('maintenanceTableBody');
    const statsGrid = document.getElementById('maintenanceStatsGrid');
    if (!tbody) return;
    
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;">⏳ Loading...</td></tr>`;
    
    try {
        // 1. Pata Ripoti ya Jumla (Summary)
        const summary = await API.getMaintenanceSummary();
        
        statsGrid.innerHTML = `
            <div class="stat-card" style="border-left:4px solid var(--red);">
                <div class="stat-icon">💰</div>
                <div class="stat-number" style="color:var(--red);">TSh ${Number(summary.totalCost).toLocaleString()}</div>
                <div class="stat-label">Total Repair Costs</div>
            </div>
            <div class="stat-card" style="border-left:4px solid var(--blue);">
                <div class="stat-icon">🛠️</div>
                <div class="stat-number" style="color:var(--blue);">${summary.topAssets.reduce((sum, a) => sum + Number(a.repair_count), 0)}</div>
                <div class="stat-label">Total Repairs Done</div>
            </div>
            <div class="stat-card" style="border-left:4px solid var(--orange);">
                <div class="stat-icon">🏷️</div>
                <div class="stat-number" style="color:var(--orange); font-size:16px;">${summary.topAssets[0] ? summary.topAssets[0].name : '—'}</div>
                <div class="stat-label">Most Expensive Asset</div>
            </div>
        `;

        // 2. Pata orodha yote ya matengenezo
        const logs = await API.getAllMaintenance();
        if (!logs || logs.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--gray-400);">📭 No maintenance logs.</td></tr>`;
            return;
        }

        tbody.innerHTML = logs.map(l => {
            let badge = '<span style="background:rgba(245,158,11,0.1);color:#d97706;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">⏳ Pending</span>';
            if (l.status === 'in-progress') badge = '<span style="background:rgba(59,130,246,0.1);color:#2563eb;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">⚙️ In Progress</span>';
            if (l.status === 'completed') badge = '<span style="background:rgba(34,197,94,0.1);color:#16a34a;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">✅ Completed</span>';

            return `
                <tr style="border-bottom:1px solid var(--gray-100); cursor:pointer;" onclick="openAssetHistory(${l.asset_id}, '${esc(l.asset_name).replace(/'/g, "\\'")}')">
                    <td style="padding:14px; font-size:11px;">${new Date(l.created_at).toLocaleDateString()}</td>
                    <td style="padding:14px;">
                        <div style="font-weight:800; color:var(--primary); font-size:13px;">${esc(l.asset_name)}</div>
                        <div style="font-size:10px; color:var(--gray-500);">${esc(l.asset_tag)}</div>
                    </td>
                    <td style="padding:14px; font-size:12px; text-transform:capitalize;">${esc(l.type)}</td>
                    <td style="padding:14px; font-size:12px;">${esc(l.description)}</td>
                    <td style="padding:14px; font-weight:800; color:var(--red);">TSh ${Number(l.cost || 0).toLocaleString()}</td>
                    <td style="padding:14px;">${badge}</td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--red);">❌ ${esc(err.message)}</td></tr>`;
    }
}
async function openAssetHistory(assetId, assetName) {
    document.getElementById('ah_assetName').textContent = assetName;
    document.getElementById('ah_totalCost').textContent = 'TSh 0';
    document.getElementById('ah_totalRepairs').textContent = '0';
    document.getElementById('ah_historyList').innerHTML = '<p style="text-align:center;padding:20px;">⏳ Loading...</p>';
    
    showModal('assetHistoryModal');

    try {
        const data = await API.getAssetMaintenanceHistory(assetId);
        
        // Update Summary
        document.getElementById('ah_totalCost').textContent = `TSh ${Number(data.summary.totalCost).toLocaleString()}`;
        document.getElementById('ah_totalRepairs').textContent = data.summary.totalRepairs;

        // Render History List
        const list = document.getElementById('ah_historyList');
        if (data.history.length === 0) {
            list.innerHTML = '<p style="text-align:center;color:var(--gray-500);">No maintenance history for this asset.</p>';
            return;
        }

        list.innerHTML = data.history.map(h => `
            <div style="border:1px solid var(--gray-200); border-radius:10px; padding:12px; background:white;">
                <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
                    <strong style="font-size:13px; text-transform:capitalize;">${esc(h.type)}</strong>
                    <span style="font-size:11px; font-weight:800; color:var(--red);">TSh ${Number(h.cost || 0).toLocaleString()}</span>
                </div>
                <div style="font-size:12px; color:var(--gray-600); margin-bottom:8px;">${esc(h.description)}</div>
                <div style="display:flex; justify-content:space-between; font-size:10px; color:var(--gray-400);">
                    <span>Performed by: ${esc(h.performed_by || 'N/A')}</span>
                    <span>${new Date(h.created_at).toLocaleDateString()}</span>
                </div>
            </div>
        `).join('');

    } catch (err) {
        document.getElementById('ah_historyList').innerHTML = `<p style="color:red;">❌ ${err.message}</p>`;
    }
}
// ================================================================
// 🆕 PRINT MAINTENANCE REPORTS TO PDF
// ================================================================

// 1. Print Ripoti ya Jumla (Maintenance Log)
async function printMaintenanceReport() {
    try {
        const logs = await API.getAllMaintenance();
        if (!logs || logs.length === 0) {
            showToast('Hakuna kumbukumbu za matengenezo.', 'warning');
            return;
        }

        // Tengeneza HTML ya Ripoti
        let html = `
            <html>
            <head>
                <title>Maintenance Report - MAK DC</title>
                <style>
                    body { font-family: Arial, sans-serif; padding: 30px; color: #333; }
                    .header { text-align: center; border-bottom: 3px solid #01579B; padding-bottom: 15px; margin-bottom: 25px; }
                    .header h1 { margin: 0; font-size: 22px; color: #01579B; }
                    .header p { margin: 5px 0; font-size: 13px; color: #666; }
                    .meta { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 20px; }
                    table { width: 100%; border-collapse: collapse; font-size: 12px; }
                    th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
                    th { background: #f1f5f9; color: #01579B; text-transform: uppercase; font-size: 11px; }
                    .text-right { text-align: right; }
                    .text-center { text-align: center; }
                    .footer { margin-top: 40px; font-size: 11px; text-align: center; color: #888; border-top: 1px solid #eee; padding-top: 10px; }
                    .total-box { background: #f8fafc; padding: 15px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #f59e0b; }
                </style>
            </head>
            <body>
                <div class="header">
                    <h1>MAK DC INVESTMENT COMPANY LTD</h1>
                    <p>Procurement & Store Department</p>
                    <h2 style="margin-top:15px; color:#01579B;">MAINTENANCE REPORT</h2>
                </div>

                <div class="meta">
                    <div><strong>Date Generated:</strong> ${new Date().toLocaleString()}</div>
                    <div><strong>Generated By:</strong> ${Auth.getUser().fullName}</div>
                </div>

                <div class="total-box">
                    <div style="font-size: 12px; color: #666;">Total Maintenance Records</div>
                    <div style="font-size: 20px; font-weight: bold; color: #01579B;">${logs.length} Records</div>
                </div>

                <table>
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Asset Name</th>
                            <th>Type</th>
                            <th>Description</th>
                            <th class="text-right">Cost (TSh)</th>
                            <th class="text-center">Status</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        logs.forEach(l => {
            html += `
                <tr>
                    <td>${new Date(l.created_at).toLocaleDateString()}</td>
                    <td>
                        <strong>${esc(l.asset_name)}</strong><br>
                        <span style="font-size:10px;color:#888;">${esc(l.asset_tag)}</span>
                    </td>
                    <td>${esc(l.type)}</td>
                    <td>${esc(l.description)}</td>
                    <td class="text-right">${Number(l.cost || 0).toLocaleString()}</td>
                    <td class="text-center">${(l.status || '').toUpperCase()}</td>
                </tr>
            `;
        });

        html += `
                    </tbody>
                </table>
                <div class="footer">
                    This is a computer-generated document. No signature required.<br>
                    MAK DC Investment Company LTD &copy; ${new Date().getFullYear()}
                </div>
            </body>
            </html>
        `;

        // Fungua dirisha la Print
        const printWindow = window.open('', '_blank', 'width=900,height=700');
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);

    } catch (err) {
        showToast('Imeshindikana kupata ripoti: ' + err.message, 'error');
    }
}

// 2. Print Historia ya Asset Moja
async function printAssetHistory() {
    const assetName = document.getElementById('ah_assetName').textContent;
    const totalCost = document.getElementById('ah_totalCost').textContent;
    const totalRepairs = document.getElementById('ah_totalRepairs').textContent;
    const historyList = document.getElementById('ah_historyList').innerHTML;

    if (totalRepairs === '0') {
        showToast('Hakuna historia ya matengenezo kwa asset hii.', 'warning');
        return;
    }

    // Tunachukua HTML iliyopo kwenye Modal na kuipamba vizuri kwa Print
    const html = `
        <html>
        <head>
            <title>Asset History - ${assetName}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 30px; color: #333; }
                .header { text-align: center; border-bottom: 3px solid #1e40af; padding-bottom: 15px; margin-bottom: 25px; }
                .header h1 { margin: 0; font-size: 22px; color: #1e40af; }
                .header p { margin: 5px 0; font-size: 13px; color: #666; }
                .summary { display: flex; gap: 20px; margin-bottom: 25px; }
                .box { flex: 1; padding: 15px; border-radius: 8px; text-align: center; }
                .box-red { background: #fef2f2; border: 1px solid #fecaca; color: #dc2626; }
                .box-green { background: #f0fdf4; border: 1px solid #bbf7d0; color: #16a34a; }
                .box h3 { margin: 0 0 5px 0; font-size: 11px; text-transform: uppercase; }
                .box p { margin: 0; font-size: 20px; font-weight: bold; }
                .history-item { border: 1px solid #ddd; padding: 12px; border-radius: 8px; margin-bottom: 10px; page-break-inside: avoid; }
                .history-item strong { text-transform: uppercase; font-size: 12px; }
                .footer { margin-top: 40px; font-size: 11px; text-align: center; color: #888; border-top: 1px solid #eee; padding-top: 10px; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>MAK DC INVESTMENT COMPANY LTD</h1>
                <p>Asset Maintenance History</p>
            </div>
            
            <h2 style="text-align:center; font-size:18px; color:#333;">${assetName}</h2>
            
            <div class="summary">
                <div class="box box-red">
                    <h3>Total Repair Cost</h3>
                    <p>${totalCost}</p>
                </div>
                <div class="box box-green">
                    <h3>Total Repairs</h3>
                    <p>${totalRepairs}</p>
                </div>
            </div>

            <div>
                ${historyList}
            </div>

            <div class="footer">
                This is a computer-generated document. No signature required.<br>
                MAK DC Investment Company LTD &copy; ${new Date().getFullYear()}
            </div>
        </body>
        </html>
    `;

    const printWindow = window.open('', '_blank', 'width=800,height=700');
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
}
// ================================================================
// TENDER MODULE
// ================================================================
let tenderSearchTimeout = null;
let currentTenders = [];

// 1. Load Tenders
async function loadTenders() {
    const tbody = document.getElementById('tendersTableBody');
    if (!tbody) return;
    
    const status = document.getElementById('tenderFilterStatus')?.value || '';
    const search = document.getElementById('tenderSearchInput')?.value || '';

    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;">⏳ Loading...</td></tr>`;

    try {
        const [tenders, stats] = await Promise.all([
            API.getTenders({ status, search }),
            // Hapa unaweza kuongeza API call nyingine ya stats ikiwa una
            Promise.resolve(null) 
        ]);

        currentTenders = tenders;
        document.getElementById('tendersCount').textContent = tenders.length;

        // (Ikiwa una stats API, jenga kadi hapa)
        document.getElementById('tenderStatsGrid').innerHTML = `
            <div class="stat-card"><div class="stat-icon">📄</div><div class="stat-number">${tenders.length}</div><div class="stat-label">Total Tenders</div></div>
        `;

        if (tenders.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--gray-400);">📭 Hakuna tender zilizopatikana.</td></tr>`;
            return;
        }

        tbody.innerHTML = tenders.map(t => {
            let badge = '<span style="background:rgba(59,130,246,0.1);color:#2563eb;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">📥 Incoming</span>';
            if (t.status === 'won') badge = '<span style="background:rgba(34,197,94,0.1);color:#16a34a;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">🏆 Won</span>';
            else if (t.status === 'lost') badge = '<span style="background:rgba(239,68,68,0.1);color:#dc2626;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">❌ Lost</span>';
            else if (t.status === 'submitted') badge = '<span style="background:rgba(245,158,11,0.1);color:#d97706;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;">📤 Submitted</span>';

            return `
                <tr style="border-bottom:1px solid var(--gray-100);">
                    <td style="padding:14px;">
                        <div style="font-weight:800; color:var(--primary); font-size:14px;">${esc(t.title)}</div>
                        <div style="font-size:11px; color:var(--gray-500); font-family:monospace;">${esc(t.tender_number)} • ${esc(t.category || 'N/A')}</div>
                    </td>
                    <td style="padding:14px; font-size:12px;">${esc(t.client_name || '—')}</td>
                    <td style="padding:14px; text-align:right; font-weight:800; font-size:13px; color:var(--primary);">TSh ${Number(t.estimated_budget || 0).toLocaleString()}</td>
                    <td style="padding:14px; text-align:center; font-size:11px;">${t.submission_date ? new Date(t.submission_date).toLocaleDateString() : '—'}</td>
                    <td style="padding:14px; text-align:center;">${badge}</td>
                    <td style="padding:14px; text-align:center;">
                        <div class="action-dropdown" id="dropdown-tender-${t.id}">
                            <button class="action-dropdown-btn" onclick="toggleActionDropdown(event, 'tender-${t.id}')">⋯</button>
                            <div class="action-dropdown-content">
                                <button onclick="openTenderModal(${t.id})">✏️ Edit Tender</button>
                                ${t.status === 'won' ? `<button onclick="linkTenderToProcurement(${t.id})">🔗 Link to Procurement</button>` : ''}
                                <button class="text-red" onclick="deleteTenderPrompt(${t.id})">🗑️ Delete</button>
                            </div>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--red);">❌ ${err.message}</td></tr>`;
    }
}

// 2. Open Modal (Add / Edit)
function openTenderModal(id = null) {
    document.getElementById('tender_id').value = id || '';
    document.getElementById('tender_title').value = '';
    document.getElementById('tender_client').value = '';
    document.getElementById('tender_category').value = 'Construction';
    document.getElementById('tender_deadline').value = '';
    document.getElementById('tender_budget').value = '';
    document.getElementById('tender_status').value = 'incoming';
    document.getElementById('tender_desc').value = '';
    document.getElementById('tender_error').style.display = 'none';

    if (id) {
        document.getElementById('tenderModalTitle').textContent = '✏️ Edit Tender';
        const tender = currentTenders.find(t => t.id == id);
        if (tender) {
            document.getElementById('tender_title').value = tender.title || '';
            document.getElementById('tender_client').value = tender.client_name || '';
            document.getElementById('tender_category').value = tender.category || 'Construction';
            document.getElementById('tender_deadline').value = tender.submission_date ? tender.submission_date.split('T')[0] : '';
            document.getElementById('tender_budget').value = tender.estimated_budget || '';
            document.getElementById('tender_status').value = tender.status || 'incoming';
            document.getElementById('tender_desc').value = tender.description || '';
        }
    } else {
        document.getElementById('tenderModalTitle').textContent = '📝 Add New Tender';
    }
    showModal('tenderModal');
}

// 3. Submit Tender
async function submitTender() {
    const id = document.getElementById('tender_id').value;
    const title = document.getElementById('tender_title').value.trim();
    const errDiv = document.getElementById('tender_error');

    if (!title) {
        errDiv.textContent = '⚠ Jina la tender ni lazima.';
        errDiv.style.display = 'block';
        return;
    }

    const data = {
        title,
        clientName: document.getElementById('tender_client').value.trim(),
        category: document.getElementById('tender_category').value,
        submissionDate: document.getElementById('tender_deadline').value || null,
        estimatedBudget: parseFloat(document.getElementById('tender_budget').value) || 0,
        status: document.getElementById('tender_status').value,
        description: document.getElementById('tender_desc').value.trim()
    };

    try {
        if (id) {
            await API.updateTender(id, data);
            showToast('✅ Tender imebadilishwa!', 'success');
        } else {
            await API.createTender(data);
            showToast('✅ Tender imeongezwa!', 'success');
        }
        closeModal('tenderModal');
        loadTenders();
    } catch (err) {
        errDiv.textContent = '❌ ' + err.message;
        errDiv.style.display = 'block';
    }
}

// 4. Link Tender to Procurement
async function linkTenderToProcurement(id) {
    const res = await modernConfirm({
        title: '🔗 Link to Procurement?',
        message: 'Mfumo utatengeneza Procurement Request kiotomatiki kwa ajili ya tenda hii. Una uhakika?',
        type: 'success',
        okText: '🔗 Link & Create Request'
    });
    if (!res.confirmed) return;

    try {
        const result = await API.linkTenderToProcurement(id);
        showToast(
            `✅ Request ${result.procurement.number} imeundwa!`, 
            'success'
        );
        
        // Refresh list
        loadTenders();
        
        // Kama unaona ni vyema, mpeleke kwenye Procurement
        setTimeout(() => {
            switchSidebarTab('sub-all-requests');
        }, 2000);
        
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    }
}
let procurementChartInstance = null;
let assetChartInstance = null;
let storeChartInstance = null;
let procurementTrendInstance = null;
let procurementStatusInstance = null;


let currentTrendPeriod = '7d';

function changeTrendPeriod(period) {
    currentTrendPeriod = period;
    document.querySelectorAll('.trend-btn').forEach(b => b.classList.remove('active'));
    document.querySelector(`.trend-btn[data-period="${period}"]`).classList.add('active');
    loadProcurementTrendChart();
}

async function loadProcurementTrendChart() {
    try {
        const days = currentTrendPeriod === '7d' ? 7 : currentTrendPeriod === '30d' ? 30 : 90;
        const now = new Date();
        const from = new Date(now);
        from.setDate(now.getDate() - days);
        
        const data = await API.getProcurementTrend({
            from: from.toISOString().split('T')[0],
            to: now.toISOString().split('T')[0]
        });

        renderProcurementTrendChart(data.trend || []);
    } catch (err) {
        console.error('Trend error:', err);
    }
}
function renderProcurementTrendChart(trendData) {
    const ctx = document.getElementById('procurementTrendChart');
    if (!ctx) return;
    if (procurementTrendInstance) procurementTrendInstance.destroy();

    // Kama hakuna data, onyesha ujumbe
    if (!trendData || trendData.length === 0) {
        procurementTrendInstance = new Chart(ctx, {
            type: 'line',
            data: { labels: ['No Data'], datasets: [{ data: [0], borderColor: '#cbd5e1' }] },
            options: { plugins: { legend: { display: false } } }
        });
        return;
    }

    const labels = trendData.map(d => {
        const date = new Date(d.date);
        return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    });
    const paidData = trendData.map(d => Number(d.paid_value));
    const pendingData = trendData.map(d => Number(d.pending_value));

    procurementTrendInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Paid (TSh)',
                    data: paidData,
                    borderColor: '#22c55e',
                    backgroundColor: 'rgba(34,197,94,0.1)',
                    borderWidth: 2.5,
                    tension: 0.4,
                    fill: true,
                    pointBackgroundColor: '#22c55e',
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    yAxisID: 'y'
                },
                {
                    label: 'Pending (TSh)',
                    data: pendingData,
                    borderColor: '#f59e0b',
                    backgroundColor: 'rgba(245,158,11,0.1)',
                    borderWidth: 2.5,
                    tension: 0.4,
                    fill: true,
                    pointBackgroundColor: '#f59e0b',
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    yAxisID: 'y'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'top', align: 'end', labels: { usePointStyle: true, font: { size: 11, weight: 'bold' } } },
                tooltip: {
                    callbacks: {
                        label: function(ctx) {
                            return `${ctx.dataset.label}: TSh ${Number(ctx.raw).toLocaleString()}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { 
                        callback: v => 'TSh ' + (v >= 1000000 ? (v/1000000).toFixed(1) + 'M' : (v >= 1000 ? (v/1000).toFixed(0) + 'k' : v)),
                        font: { size: 10 }
                    },
                    grid: { color: '#f1f5f9' }
                },
                x: {
                    grid: { display: false },
                    ticks: { font: { size: 10 } }
                }
            }
        }
    });
}
function renderProcurementStatusChart(procurement) {
    const ctx = document.getElementById('procurementStatusChart');
    if (!ctx) return;

    if (procurementStatusInstance) procurementStatusInstance.destroy();

    // Hapa tunachukua idadi halisi ya maombi, sio values za fedha
    const managerPending = Number(procurement.pending_manager || 0);
    const ceoPending = Number(procurement.pending_ceo || 0);
    const paidCount = Number(procurement.paid_count || 0); // Kama una hii kwenye backend

    procurementStatusInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Manager', 'CEO', 'Paid'],
            datasets: [{
                label: 'Number of Requests',
                data: [managerPending, ceoPending, paidCount],
                backgroundColor: ['#f59e0b', '#8b5cf6', '#22c55e'],
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { 
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function(ctx) {
                            return `${ctx.raw} requests`;
                        }
                    }
                }
            },
            scales: { 
                y: { 
                    beginAtZero: true,
                    ticks: { stepSize: 1 } // Kuruhusu namba kamili tu
                } 
            }
        }
    });
}
// ================================================================
// CHART 3: STORE (Small Doughnut)
// ================================================================
function renderStoreChart(stock) {
    const ctx = document.getElementById('storeChart');
    if (!ctx) return;

    if (storeChartInstance) storeChartInstance.destroy();

    const totalValue = Number(stock.total_value || 0);
    const totalItems = Number(stock.total_items || 0);

    storeChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Stock Value (TSh)', 'Items'],
            datasets: [{
                data: [totalValue, totalItems],
                backgroundColor: ['#22c55e', '#3b82f6'],
                borderWidth: 2,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '65%',
            plugins: {
                legend: { position: 'bottom', labels: { font: { size: 11 } } }
            }
        }
    });
}

// ================================================================
// CHART 4: ASSETS (Bar Chart)
// ================================================================
function renderAssetChart(assetData) {
    const ctx = document.getElementById('assetChart');
    if (!ctx) return;

    if (assetChartInstance) assetChartInstance.destroy();

    const active = Number(assetData.active || 0);
    const maintenance = Number(assetData.maintenance || 0);
    const total = Number(assetData.total_assets || 0);
    const retired = Math.max(0, total - active - maintenance);

    assetChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Active', 'Maintenance', 'Retired'],
            datasets: [{
                label: 'Assets',
                data: [active, maintenance, retired],
                backgroundColor: ['#22c55e', '#f59e0b', '#ef4444'],
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true } }
        }
    });
}

function printMasterReport() {
    if (!currentMasterReport) {
        showToast('Bonyeza "Generate Report" kwanza.', 'warning');
        return;
    }

    const d = currentMasterReport;
    const html = `
        <html>
        <head>
            <title>Executive Summary - MAK DC</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 30px; color: #333; }
                .header { text-align: center; border-bottom: 3px solid #01579B; padding-bottom: 15px; margin-bottom: 25px; }
                .header h1 { margin: 0; font-size: 22px; color: #01579B; }
                .header p { margin: 5px 0; font-size: 13px; color: #666; }
                .narrative { background: #f0fdf4; border-left: 4px solid #16a34a; padding: 20px; margin-bottom: 25px; font-size: 14px; line-height: 1.8; }
                .stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin-bottom: 25px; }
                .card { border: 1px solid #ddd; padding: 15px; border-radius: 8px; }
                .card-label { font-size: 11px; color: #666; text-transform: uppercase; }
                .card-value { font-size: 20px; font-weight: 900; color: #01579B; }
                .footer { text-align: center; font-size: 11px; color: #888; margin-top: 30px; border-top: 1px solid #eee; padding-top: 10px; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>MAK DC INVESTMENT COMPANY LTD</h1>
                <p>Executive Summary Report</p>
                <p>Generated on ${new Date().toLocaleString()} by ${Auth.getUser().fullName}</p>
            </div>
            <div class="narrative">${d.narrative}</div>
            <div class="stats">
                <div class="card"><div class="card-label">Procurement Requests</div><div class="card-value">${d.procurement.total_requests || 0} (TSh ${Number(d.procurement.total_value || 0).toLocaleString()})</div></div>
                <div class="card"><div class="card-label">Stock Value</div><div class="card-value">TSh ${Number(d.stock.total_value || 0).toLocaleString()}</div></div>
                <div class="card"><div class="card-label">Assets Value</div><div class="card-value">TSh ${Number(d.assets.total_current_value || 0).toLocaleString()}</div></div>
                <div class="card"><div class="card-label">Tenders Won</div><div class="card-value">${d.tenders.won || 0} (TSh ${Number(d.tenders.won_value || 0).toLocaleString()})</div></div>
            </div>
            <div class="footer">
                This is a computer-generated document. No signature required.<br>
                MAK DC Investment Company LTD &copy; ${new Date().getFullYear()}
            </div>
        </body>
        </html>
    `;
    const w = window.open('', '_blank', 'width=900,height=700');
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); w.close(); }, 500);
}

// 5. Delete Tender
async function deleteTenderPrompt(id) {
    const res = await modernConfirm({
        title: '🗑️ Delete Tender?',
        message: 'Una uhakika unataka kufuta tender hii?',
        type: 'danger',
        okText: '🗑️ Delete'
    });
    if (!res.confirmed) return;

    try {
        await API.deleteTender(id);
        showToast('✅ Tender imefutwa!', 'success');
        loadTenders();
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    }
}

function debounceLoadTenders() {
    clearTimeout(tenderSearchTimeout);
    tenderSearchTimeout = setTimeout(loadTenders, 250);
}
// ================================================================
// USER DROPDOWN TOGGLE
// ================================================================
function toggleUserDropdown(event) {
    if (event) event.stopPropagation();
    const wrap = document.getElementById('userDropdownWrap');
    if (wrap) {
        wrap.classList.toggle('open');
    }
}

function closeUserDropdown() {
    const wrap = document.getElementById('userDropdownWrap');
    if (wrap) {
        wrap.classList.remove('open');
    }
}

// Funga dropdown ukibonyeza nje
document.addEventListener('click', function(e) {
    const wrap = document.getElementById('userDropdownWrap');
    if (wrap && !wrap.contains(e.target)) {
        wrap.classList.remove('open');
    }
});
// ================================================================
// 🆕 DASHBOARD OVERVIEW (Like Finance)
// ================================================================
let dashTrendChartInstance = null;
let dashStatusChartInstance = null;

async function loadDashboardOverview() {
    const user = Auth.getUser();
    if (!user) return;

    // Weka Jina na Tarehe
    const nameEl = document.getElementById('dashUserName');
    if (nameEl) nameEl.textContent = user.fullName.split(' ')[0];
    
    const dateEl = document.getElementById('dashDate');
    if (dateEl) {
        dateEl.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }

    try {
        // Vuta data zote kwa pamoja
        const [pendingReqs, approvedReqs, allReqs, stockItems, assets, tenders, movements] = await Promise.all([
            API.getProcurementRequests('/pending').catch(() => []),
            API.getProcurementRequests('/approved').catch(() => []),
            API.getProcurementRequests('/all').catch(() => []),
            API.getStockItems().catch(() => []),
            API.getAssets().catch(() => []),
            API.getTenders().catch(() => []),
            API.getStockMovements({ limit: 5 }).catch(() => [])
        ]);

        // ==========================================
        // 1. UPDATE KPIs
        // ==========================================
        document.getElementById('dashHeroPending').textContent = pendingReqs.length;
        document.getElementById('kpiPending').textContent = pendingReqs.length;
        document.getElementById('kpiApproved').textContent = approvedReqs.length;

        let totalStockValue = 0;
        let lowStockCount = 0;
        
        stockItems.forEach(item => {
            const qty = Number(item.quantity) || 0;
            const min = Number(item.min_stock_level) || 10;
            const price = Number(item.unit_price) || 0;
            totalStockValue += (qty * price);
            if (qty > 0 && qty <= min) lowStockCount++;
        });

        document.getElementById('kpiStockValue').textContent = 'TSh ' + totalStockValue.toLocaleString();
        document.getElementById('modStockCount').textContent = stockItems.length + ' ITEMS';
        document.getElementById('modLowStock').textContent = lowStockCount;

        // ==========================================
        // 2. MODULE SUMMARIES
        // ==========================================
        document.getElementById('modAssetCount').textContent = assets.length + ' ASSETS';
        document.getElementById('modAssetMaint').textContent = assets.filter(a => a.status === 'In Maintenance').length;

        document.getElementById('modTenderCount').textContent = tenders.length + ' TENDERS';
        document.getElementById('modTenderWon').textContent = tenders.filter(t => t.status === 'won').length;

        // ==========================================
        // 3. RENDER CHARTS
        // ==========================================
        renderProcTrendChart(allReqs);
        renderProcStatusChart(allReqs);

        // ==========================================
        // 4. RECENT ACTIVITIES (Requests)
        // ==========================================
        const recentReqList = document.getElementById('recentRequestsList');
        if (recentReqList) {
            if (allReqs.length === 0) {
                recentReqList.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;font-size:13px;">No requests yet</div>';
            } else {
                recentReqList.innerHTML = allReqs.slice(0, 5).map(r => `
                    <div class="activity-item">
                        <div class="activity-icon" style="background:rgba(1,87,155,0.1);color:#01579B;">📋</div>
                        <div class="activity-info">
                            <div class="activity-title">${esc(r.request_number)}</div>
                            <div class="activity-meta">${esc(r.department)} • ${new Date(r.created_at).toLocaleDateString('en-GB')}</div>
                        </div>
                        <div class="activity-amount">
                            <div class="activity-amount-value">TSh ${Number(r.total_amount || 0).toLocaleString()}</div>
                            <div class="activity-amount-status" style="color:${getStatusColor(r.status)};">${(r.status || '').toUpperCase().replace(/-/g, ' ')}</div>
                        </div>
                    </div>
                `).join('');
            }
        }

        // ==========================================
        // 5. RECENT ACTIVITIES (Stock)
        // ==========================================
        const recentStockList = document.getElementById('recentStockList');
        if (recentStockList) {
            if (movements.length === 0) {
                recentStockList.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;font-size:13px;">No stock movements yet</div>';
            } else {
                recentStockList.innerHTML = movements.map(m => {
                    const isIn = ['in', 'return'].includes(m.transaction_type);
                    const icon = isIn ? '📥' : '📤';
                    const color = isIn ? '#16a34a' : '#dc2626';
                    return `
                        <div class="activity-item">
                            <div class="activity-icon" style="background:rgba(${isIn ? '34,197,94' : '220,38,38'},0.1);color:${color};">${icon}</div>
                            <div class="activity-info">
                                <div class="activity-title">${esc(m.item_name)}</div>
                                <div class="activity-meta">${esc(m.department || 'Store')} • ${new Date(m.created_at).toLocaleDateString('en-GB')}</div>
                            </div>
                            <div class="activity-amount">
                                <div class="activity-amount-value" style="color:${color};">${isIn ? '+' : '-'}${m.quantity} ${m.item_unit}</div>
                                <div class="activity-amount-status" style="color:${color};">${isIn ? 'IN' : 'OUT'}</div>
                            </div>
                        </div>
                    `;
                }).join('');
            }
        }

    } catch (err) {
        console.error("Dashboard error:", err);
    }
}

// Function ya kupata rangi ya status
function getStatusColor(status) {
    const colors = {
        'pending': '#f59e0b', 'pending-manager': '#f59e0b', 'pending-ceo': '#8b5cf6',
        'approved': '#16a34a', 'paid': '#22c55e', 'completed': '#22c55e', 'rejected': '#dc2626'
    };
    return colors[status] || '#64748b';
}

// Chora Line Chart ya Maombi
function renderProcTrendChart(requests) {
    const ctx = document.getElementById('procTrendChart');
    if (!ctx) return;
    if (dashTrendChartInstance) dashTrendChartInstance.destroy();

    // Panga maombi kwa siku 7 zilizopita
    const last7Days = [...Array(7)].map((_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    });

    const counts = last7Days.map(dateStr => {
        return requests.filter(r => {
            if (!r.created_at) return false;
            const rDate = new Date(r.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
            return rDate === dateStr;
        }).length;
    });

    dashTrendChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: last7Days,
            datasets: [{
                label: 'Requests',
                data: counts,
                borderColor: '#01579B',
                backgroundColor: 'rgba(1,87,155,0.1)',
                tension: 0.4,
                fill: true,
                pointBackgroundColor: '#f59e0b',
                pointRadius: 4
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, ticks: { stepSize: 1 }, grid: { color: '#f1f5f9' } },
                x: { grid: { display: false } }
            }
        }
    });
}

// Chora Doughnut Chart ya Status
function renderProcStatusChart(requests) {
    const ctx = document.getElementById('procStatusChart');
    if (!ctx) return;
    if (dashStatusChartInstance) dashStatusChartInstance.destroy();

    const pending = requests.filter(r => r.status && r.status.includes('pending')).length;
    const approved = requests.filter(r => r.status === 'approved').length;
    const paid = requests.filter(r => r.status === 'paid' || r.status === 'completed').length;
    const rejected = requests.filter(r => r.status === 'rejected').length;

    dashStatusChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Pending', 'Approved', 'Paid', 'Rejected'],
            datasets: [{
                data: [pending, approved, paid, rejected],
                backgroundColor: ['#f59e0b', '#16a34a', '#22c55e', '#dc2626'],
                borderWidth: 3,
                borderColor: '#ffffff'
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false, cutout: '65%',
            plugins: { legend: { position: 'bottom', labels: { font: { size: 10, weight: '600' }, padding: 8, boxWidth: 10 } } }
        }
    });
}
// ================================================================
// EDIT PROFILE MODAL
// ================================================================
function openEditProfileModal() {
    const user = Auth.getUser();
    if (!user) return;

    document.getElementById('editProfileName').value = user.fullName || '';
    document.getElementById('editProfileTitle').value = user.role || '';
    document.getElementById('editProfileEmail').value = user.email || '';
    document.getElementById('editProfilePhone').value = user.phone || '';
    document.getElementById('editProfileDepartment').value = user.department || '';
    document.getElementById('editProfileEmployeeId').value = user.employeeId || '';

    const initials = (user.fullName || 'U').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
    
    const preview = document.getElementById('editPicPreview');
    if (preview) {
        if (user.profilePic) {
            preview.innerHTML = `<img src="${user.profilePic}" style="width:100%;height:100%;object-fit:cover;" alt="Profile">`;
        } else {
            preview.innerHTML = `<span id="editPicInitials">${initials}</span>`;
        }
    }

    currentProfilePic = user.profilePic || null;
    
    const status = document.getElementById('editProfileStatus');
    if (status) { status.className = 'status-msg'; status.textContent = ''; }

    document.getElementById('editProfileModal').classList.add('show');
}

async function saveUserProfile() {
    const btn = document.getElementById('saveProfileBtn');
    const statusDiv = document.getElementById('editProfileStatus');
    const phone = document.getElementById('editProfilePhone').value.trim();
    
    if (!phone) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Please enter Phone Number.';
        return;
    }
    
    if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Saving...';
    }
    
    try {
        // ✅ Tuma phone NA profilePic kama zimebadilika
        const payload = { phone };
        
        const user = Auth.getUser();
        if (currentProfilePic !== user.profilePic) {
            payload.profilePic = currentProfilePic;
        }
        
        const response = await API.updateOwnProfile(payload);
        
        // ✅ Tumia Auth.saveSession() sawa na Finance
        const updatedUser = response.user || { ...user, ...payload };
        Auth.saveSession(Auth.getToken(), updatedUser);
        
        // ✅ Refresh UI
        renderProcurementProfile();
        
        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Profile updated!';
        showToast('✅ Profile updated successfully!', 'success');
        
        setTimeout(() => closeModal('editProfileModal'), 1000);
        
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '💾 Save Changes';
        }
    }
}
// ================================================================
// AVATAR HELPER — Sawa na Finance Dashboard
// ================================================================
function setAvatar(id, pic, initials) {
    const el = document.getElementById(id);
    if (!el) return;
    if (pic) {
        el.innerHTML = `<img src="${pic}" alt="Profile" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
    } else {
        el.innerHTML = `<span>${initials}</span>`;
    }
}
function handleProfilePicUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    if (file.size > 2 * 1024 * 1024) { 
        showToast('Image too large (max 2MB)', 'error'); 
        return; 
    }
    if (!file.type.startsWith('image/')) { 
        showToast('Please select an image', 'error'); 
        return; 
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
        currentProfilePic = e.target.result;  // ✅ MUHIMU!
        const preview = document.getElementById('editPicPreview');
        if (preview) {
            preview.innerHTML = `<img src="${currentProfilePic}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;" alt="Profile">`;
        }
    };
    reader.readAsDataURL(file);
}
// ==========================================
// 🆕 FUEL MANAGEMENT LOGIC
// ==========================================
// 1. Fungua Modal
async function openFuelIssueModal() {
    document.getElementById('fuelType').value = '';
    document.getElementById('fuelAssetId').value = '';
    document.getElementById('fuelLiters').value = '';
    document.getElementById('fuelDriverName').value = '';
    document.getElementById('fuelPurpose').value = '';
    document.getElementById('fuelIssueStatus').className = 'status-msg';
    document.getElementById('fuelStockWarning').style.display = 'none';
    
    const select = document.getElementById('fuelAssetId');
    select.innerHTML = '<option value="">⏳ Inatafuta magari...</option>';

    try {
        const assets = await API.getAssets().catch(() => []);
        select.innerHTML = '<option value="">-- Chagua Gari --</option>';
        const vehicles = (assets || []).filter(a => a.category === 'Vehicle');
        
        if(vehicles.length === 0) {
            select.innerHTML = '<option value="">Hakuna gari lililosajiliwa</option>';
        } else {
            vehicles.forEach(v => {
                select.innerHTML += `<option value="${v.id}" data-plate="${v.serial_number || ''}">${v.name} (${v.serial_number || 'No Plate'})</option>`;
            });
        }
    } catch(e) {
        select.innerHTML = '<option value="">❌ Imeshindwa kupata magari</option>';
    }
    showModal('fuelIssueModal');
}

// 2. Angalia Stock ya Mafuta (Inazuia kutoa kama hakuna)
async function checkFuelStock() {
    const type = document.getElementById('fuelType').value;
    const warningDiv = document.getElementById('fuelStockWarning');
    const stockSpan = document.getElementById('availableStock');
    
    if (!type) {
        warningDiv.style.display = 'none';
        return;
    }

    try {
        const stockItems = await API.getStockItems().catch(() => []);
        // 🆕 Tafuta kwa usahihi zaidi (case-insensitive, bila nafasi za ziada)
        const fuelItem = stockItems.find(item => 
            item.item_name && item.item_name.toLowerCase().trim() === type.toLowerCase().trim()
        );
        
        const available = fuelItem ? Number(fuelItem.quantity) : 0;
        stockSpan.textContent = `${available} L`;
        warningDiv.style.display = 'block';
        
        if (available <= 0) {
            warningDiv.style.background = 'rgba(239,68,68,0.1)';
            warningDiv.style.borderLeftColor = '#dc2626';
            warningDiv.style.color = '#991b1b';
            warningDiv.innerHTML = `⚠️ Hakuna ${type} iliyopo Store. Tafadhali nunua kwanza.`;
        } else {
            warningDiv.style.background = 'rgba(59,130,246,0.1)';
            warningDiv.style.borderLeftColor = '#3b82f6';
            warningDiv.style.color = '#1e3a8a';
            warningDiv.innerHTML = `ℹ️ ${type} yaliyopo: <strong>${available} L</strong>`;
        }
        
        window.currentFuelStock = available;
        window.currentFuelItemId = fuelItem ? fuelItem.id : null;

    } catch(e) {
        console.error(e);
    }
}

// 3. Submit & Tengeneza Kibali
async function submitFuelIssue() {
    const statusDiv = document.getElementById('fuelIssueStatus');
    const fuelType = document.getElementById('fuelType').value;
    const assetId = document.getElementById('fuelAssetId').value;
    
    // 🆕 Hakikisha tunasoma input vizuri
    const litersInput = document.getElementById('fuelLiters');
    const liters = litersInput ? parseFloat(litersInput.value) : 0;
    
    const driverName = document.getElementById('fuelDriverName').value.trim();
    const purpose = document.getElementById('fuelPurpose').value.trim();

    // 🆕 DEBUG: Angalia nini kinakosekana
    console.log("🔍 DEBUG SUBMIT FUEL:");
    console.log("fuelType:", fuelType);
    console.log("assetId:", assetId);
    console.log("liters:", liters);
    console.log("driverName:", driverName);
    console.log("window.currentFuelStock:", window.currentFuelStock);
    console.log("window.currentFuelItemId:", window.currentFuelItemId);

    if (!fuelType || !assetId || liters <= 0 || !driverName) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Tafadhali jaza Aina ya Mafuta, Gari, Lita, na Jina la Dereva.';
        return;
    }

    if (liters > (window.currentFuelStock || 0)) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = `⚠ Mafuta yaliyopo Store ni ${window.currentFuelStock || 0} L tu. Huwezi kutoa ${liters} L.`;
        return;
    }

    const btn = document.querySelector('#fuelIssueModal button[onclick="submitFuelIssue()"]');
    btn.disabled = true;
    btn.innerHTML = '⏳ Inatoa...';

    try {
        // 1. Pata taarifa za Gari
        const assets = await API.getAssets().catch(() => []);
        const selectedAsset = assets.find(a => String(a.id) === String(assetId));
        const assetName = selectedAsset ? selectedAsset.name : 'Unknown Vehicle';
        const assetPlate = selectedAsset ? (selectedAsset.serial_number || 'N/A') : 'N/A';
        const officerName = Auth.getUser()?.fullName || 'Procurement Officer';

        // 2. Punguza Stock
        if (window.currentFuelItemId) {
            const newQuantity = (window.currentFuelStock || 0) - liters;
            if (newQuantity < 0) throw new Error("Mafuta yaliyopo hayatoshi!");

            console.log(`📉 Inapunguza stock ID ${window.currentFuelItemId} kutoka ${window.currentFuelStock} kwenda ${newQuantity}`);

            await API.adjustStockItem({
                stockItemId: window.currentFuelItemId,
                newQuantity: newQuantity,
                reason: 'Fuel Issued',
                notes: `Issued ${liters}L of ${fuelType} to ${driverName} for ${assetName}`
            });
            console.log("✅ Stock imepunguzwa kikamilifu");
        } else {
            throw new Error("Haikupata ID ya mafuta kwenye stock. Haiwezi kupunguza.");
        }
        // 3. Tengeneza Log Mpya
        const newLog = {
            id: 'FUEL-' + Date.now(),
            permit_number: `FP-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`,
            fuel_type: fuelType,
            asset_id: assetId,
            asset_name: assetName,
            asset_plate: assetPlate,
            liters: liters,
            driver_name: driverName,
            purpose: purpose,
            issued_by: officerName,
            created_at: new Date().toISOString()
        };

        // 4. Hifadhi kwenye Logbook
        let existingLogs = JSON.parse(localStorage.getItem('makdc_fuel_logs') || '[]');
        existingLogs.unshift(newLog); 
        localStorage.setItem('makdc_fuel_logs', JSON.stringify(existingLogs));

        // 5. Onyesha mafanikio
        showToast('✅ Mafuta yametolewa! Kibali kinatengenezwa...', 'success');
        
        // 6. Tengeneza Kibali
        generateFuelPermit(newLog);

        // 7. Safisha fomu na fungua upya Dashboard
        closeModal('fuelIssueModal');
        loadFuelDashboard(); 
        loadStockItems(); // Refresh Store
        
    } catch (err) {
        console.error("❌ Error:", err);
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
    } finally {
        btn.disabled = false;
        btn.innerHTML = '⛽ Toa Mafuta & Toa Kibali';
    }
}

// 4. Load Dashboard
async function loadFuelDashboard() {
    const tbody = document.getElementById('fuelLogTableBody');
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--gray-400);">⏳ Loading...</td></tr>`;

    try {
        const logs = JSON.parse(localStorage.getItem('makdc_fuel_logs') || '[]');
        const stockItems = await API.getStockItems().catch(() => []);
        
        // Hesabu Stock za Petrol na Diesel
        let petrolStock = 0, dieselStock = 0;
        if (stockItems) {
            stockItems.forEach(item => {
                if (item.item_name.toLowerCase().includes('petrol')) petrolStock += Number(item.quantity);
                if (item.item_name.toLowerCase().includes('diesel')) dieselStock += Number(item.quantity);
            });
        }

        if (document.getElementById('fuelStockPetrol')) document.getElementById('fuelStockPetrol').textContent = `${petrolStock} L`;
        if (document.getElementById('fuelStockDiesel')) document.getElementById('fuelStockDiesel').textContent = `${dieselStock} L`;
        
        let totalIssued = 0;
        logs.forEach(l => totalIssued += Number(l.liters));
        if (document.getElementById('fuelTotalIssued')) document.getElementById('fuelTotalIssued').textContent = `${totalIssued} L`;

        if (logs.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--gray-400);">📭 Hakuna kumbukumbu za matumizi ya mafuta.</td></tr>`;
            return;
        }

        tbody.innerHTML = logs.map(l => `
            <tr>
                <td style="font-size:11px;">${new Date(l.created_at).toLocaleDateString('en-GB')}</td>
                <td>
                    <strong>${esc(l.asset_name)}</strong>
                    <div style="font-size:10px;color:var(--gray-500);font-family:monospace;">${esc(l.asset_plate)}</div>
                </td>
                <td><span class="status-badge ${l.fuel_type === 'Petrol' ? 'pending' : 'in-progress'}" style="font-size:10px;">${l.fuel_type}</span></td>
                <td><strong style="color:var(--primary);">${l.liters} L</strong></td>
                <td>${esc(l.driver_name)}</td>
                <td><button onclick='printFuelPermit(${JSON.stringify(l).replace(/'/g, "&#39;")})' class="action-btn blue" style="font-size:11px;padding:4px 8px;">🖨️ View Permit</button></td>
            </tr>
        `).join('');

    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--red);">❌ ${esc(err.message)}</td></tr>`;
    }
}

function generateFuelPermit(log) {
    const permitNumber = log.permit_number || `FP-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
    
    // 🆕 Hakikisha tunapata majina sahihi hata kama yamekuja tofauti
    const assetName = log.asset_name || log.assetName || 'Company Vehicle';
    const assetPlate = log.asset_plate || log.assetPlate || log.serial_number || 'N/A';
    const fuelType = log.fuel_type || log.fuelType || 'Petrol';  // 🆕 Fallback ni Petrol
    const driverName = log.driver_name || log.driverName || 'Driver';
    const issuedBy = log.issued_by || log.issuedBy || Auth.getUser()?.fullName || 'Procurement Officer';
    const purpose = log.purpose || 'Official Company Duties';
    const liters = log.liters || 0;

    const html = `
        <html>
        <head>
            <title>Fuel Permit - ${permitNumber}</title>
            <style>
                /* CSS YAKO YOTE IPO HAPA KAMA ILIVYOKUWA */
                @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap');
                @page { size: A4; margin: 0; }
                body { font-family: 'Inter', sans-serif; margin: 0; padding: 25px 35px; color: #333; background: #fff; -webkit-print-color-adjust: exact; }
                .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #01579B; padding-bottom: 12px; margin-bottom: 15px; }
                .header-left { display: flex; align-items: center; gap: 15px; }
                .logo { width: 65px; height: 65px; border-radius: 50%; border: 2px solid #f59e0b; object-fit: cover; }
                .company-details h1 { margin: 0; font-size: 20px; color: #01579B; text-transform: uppercase; letter-spacing: 1px; }
                .company-details p { margin: 3px 0 0 0; font-size: 11px; color: #666; font-weight: 600; }
                .voucher-title { text-align: center; margin-bottom: 15px; }
                .voucher-title h2 { margin: 0; font-size: 18px; color: #f59e0b; text-transform: uppercase; letter-spacing: 2px; }
                .permit-number-box { background: #01579B; color: #fff; font-size: 16px; font-weight: 900; padding: 6px 20px; border-radius: 6px; display: inline-block; margin-top: 8px; letter-spacing: 2px; box-shadow: 0 4px 10px rgba(1,87,155,0.2); }
                .narrative-box { background: #f8fafc; border-left: 5px solid #3b82f6; padding: 15px 20px; border-radius: 0 8px 8px 0; margin-bottom: 20px; font-size: 11.5px; line-height: 1.6; color: #1e293b; }
                .narrative-box strong { color: #1e40af; }
                .narrative-box p { margin: 0 0 8px 0; text-align: justify; }
                .narrative-box p:last-child { margin-bottom: 0; }
                .details-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px; }
                .info-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 15px; background: #fff; }
                .info-card h4 { margin: 0 0 10px 0; font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 1px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; }
                .info-row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 12px; }
                .info-row span:first-child { color: #64748b; font-weight: 600; }
                .info-row span:last-child { font-weight: 800; color: #0f172a; text-align: right; }
                .terms-box { background: #fffbeb; border: 1px solid #fcd34d; border-radius: 8px; padding: 12px 15px; font-size: 10.5px; color: #92400e; margin-bottom: 25px; line-height: 1.5; }
                .terms-box h4 { margin: 0 0 5px 0; font-size: 11px; text-transform: uppercase; color: #b45309; }
                .terms-box ul { margin: 0; padding-left: 18px; }
                .terms-box li { margin-bottom: 4px; }
                .signatures { display: flex; justify-content: space-between; margin-top: 25px; padding: 0 20px; }
                .sig-box { width: 40%; border-top: 2px solid #01579B; padding-top: 10px; text-align: center; }
                .sig-name { font-size: 13px; font-weight: 800; color: #01579B; margin: 0; }
                .sig-title { font-size: 10px; color: #64748b; margin: 5px 0 0 0; font-weight: 600; }
                .footer { text-align: center; font-size: 9px; color: #94a3b8; margin-top: 20px; border-top: 1px dashed #cbd5e1; padding-top: 10px; }
            </style>
        </head>
        <body>
            <div class="header">
                <div class="header-left">
                    <img src="assets/makdc-logo.jpg" class="logo" onerror="this.src='https://via.placeholder.com/65x65/022908/ffffff?text=MAK'">
                    <div class="company-details">
                        <h1>MAK DC INVESTMENT COMPANY LTD</h1>
                        <p>Procurement & Store Department</p>
                    </div>
                </div>
                <div style="text-align:right;">
                    <div style="font-size:11px; color:#64748b; font-weight:700;">DATE ISSUED</div>
                    <div style="font-size:14px; font-weight:800; color:#01579B;">${new Date(log.created_at || Date.now()).toLocaleDateString('en-GB', {day:'2-digit', month:'short', year:'numeric'})}</div>
                </div>
            </div>

            <div class="voucher-title">
                <h2>Official Fuel Issuance Permit</h2>
                <div class="permit-number-box">REF NO: ${permitNumber}</div>
            </div>

            <!-- NARRATIVE IMARA NA NDEFU HAPA -->
            <div class="narrative-box">
                <p>
                    This document serves as an official, authorized permit for the issuance of fuel from the MAK DC Investment Company Limited store. 
                    By the authority vested in the Procurement and Store Department, this permit officially authorizes the allocation of <strong>${liters} Liters of ${fuelType}</strong> to the vehicle detailed below. This allocation is strictly intended for the execution of official company duties, specifically noted under the purpose of this trip.
                </p>
                <p>
                    <strong>Critical Directive Regarding Fueling Station Protocol:</strong> Please be advised that <strong>NO FUEL SHALL BE DISPENSED OR CONSUMED WITHOUT THIS ORIGINAL PERMIT</strong>. Upon arrival at the designated fueling station, the receiver/driver is strictly required to present this permit to the fuel attendant. The fuel attendant must verify the permit number (<strong>${permitNumber}</strong>) and the vehicle details before dispensing the requested fuel. 
                </p>
                <p>
                    Furthermore, upon successful completion of the fueling process, this original permit <strong>must be surrendered to the fuel station attendant</strong> for their official records and reconciliation. The station will retain this document as proof of transaction, while MAK DC Investment will rely on their issued receipt for our internal audit and accounting purposes. Any unauthorized use, duplication, or alteration of this permit is strictly prohibited.
                </p>
            </div>

            <div class="details-grid">
                <div class="info-card">
                    <h4>Vehicle & Fuel Details</h4>
                    <div class="info-row"><span>Vehicle / Asset:</span> <span>${assetName}</span></div>
                    <div class="info-row"><span>Plate Number:</span> <span>${assetPlate}</span></div>
                    <div class="info-row"><span>Fuel Type:</span> <span>${fuelType}</span></div>
                    <div class="info-row"><span>Quantity Issued:</span> <span style="color: #16a34a;">${liters} Liters</span></div>
                </div>
                <div class="info-card">
                    <h4>Issuance & Receiver Details</h4>
                    <div class="info-row"><span>Receiver (Driver):</span> <span>${driverName}</span></div>
                    <div class="info-row"><span>Issued By:</span> <span>${issuedBy}</span></div>
                    <div class="info-row"><span>Date & Time:</span> <span>${new Date(log.created_at || Date.now()).toLocaleString('en-GB')}</span></div>
                    <div class="info-row"><span>Status:</span> <span style="color: #2563eb;">AUTHORIZED</span></div>
                </div>
            </div>

            <div class="terms-box">
                <h4>Terms, Conditions & Attendant Instructions:</h4>
                <ul>
                    <li><strong>Validity:</strong> This permit is valid for a single fueling session only and expires upon issuance of fuel.</li>
                    <li><strong>Verification:</strong> The fuel attendant MUST verify the Reference Number (<strong>${permitNumber}</strong>).</li>
                    <li><strong>Retention:</strong> The fuel station attendant must collect and retain this original copy for their records.</li>
                    <li><strong>Prohibition:</strong> This permit cannot be transferred to another vehicle or used for personal purposes.</li>
                </ul>
            </div>

            <div class="signatures">
                <div class="sig-box">
                    <p class="sig-name">${issuedBy}</p>
                    <p class="sig-title">Issued By (Procurement Officer)</p>
                </div>
                <div class="sig-box">
                    <p class="sig-name">${driverName}</p>
                    <p class="sig-title">Received By (Driver)</p>
                </div>
            </div>

            <div class="footer">
                This is a computer-generated document. No physical signature is required if printed directly from the system.<br>
                MAK DC Investment Company LTD &copy; ${new Date().getFullYear()}
            </div>
        </body>
        </html>
    `;

    const printWindow = window.open('', '_blank', 'width=900,height=800');
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); }, 500);
}
// 6. Print Permit kutoka Logbook
function printFuelPermit(log) {
    generateFuelPermit(log);
}
// ================================================================
// LOGOUT LOGIC
// ================================================================
function handleLogoutClick(event) {
    if (event) event.preventDefault();
    closeUserDropdown();
    const modal = document.getElementById('logoutConfirmModal');
    if (modal) modal.classList.add('show');
}

function closeLogoutDialog() {
    const modal = document.getElementById('logoutConfirmModal');
    if (modal) modal.classList.remove('show');
}

function confirmLogout() {
    Auth.logout();
}
// ==========================================
// 🆕 ASSET FORM LOGIC (Plate Number)
// ==========================================

// 1. Function ya kuficha/kufungua sehemu ya Plate Number
function togglePlateNumberField() {
    const category = document.getElementById('asset_category').value;
    const plateField = document.getElementById('plateNumberField');
    
    if (category === 'Vehicle') {
        plateField.style.display = 'block';
    } else {
        plateField.style.display = 'none';
        document.getElementById('asset_plate').value = ''; // Safisha
    }
}
function openAssetModal(id = null) {
    // 1. Safisha fomu kwa usalama (Kuzuia makosa kama kipengele hakipo)
    const setVal = (elId, val) => {
        const el = document.getElementById(elId);
        if (el) el.value = val;
    };

    setVal('asset_id', id || '');
    setVal('asset_name', '');
    setVal('asset_category', 'Equipment'); // Default ni Equipment
    setVal('asset_serial', '');
    setVal('asset_pdate', new Date().toISOString().split('T')[0]);
    setVal('asset_value', '');
    setVal('asset_life', '5');
    setVal('asset_location', '');
    setVal('asset_custodian', '');
    setVal('asset_notes', '');
    setVal('asset_plate', ''); // Safisha Plate Number
    
    const errDiv = document.getElementById('asset_error');
    if (errDiv) errDiv.style.display = 'none';

    // 2. Ficha sehemu ya Plate Number kwa kuanzia
    if (typeof togglePlateNumberField === 'function') togglePlateNumberField();

    // 3. Kama ni Edit (Kuna ID imetumwa)
    if (id) {
        document.getElementById('assetModalTitle').textContent = '🖊️ Edit Asset';
        
        // Tafuta asset kwenye array yako ya currentAssets (iliyopakiwa na loadAssets)
        const asset = currentAssets.find(a => String(a.id) === String(id));
        
        if (asset) {
            setVal('asset_name', asset.name || '');
            setVal('asset_category', asset.category || 'Equipment');
            setVal('asset_serial', asset.serial_number || '');
            setVal('asset_pdate', asset.purchase_date ? asset.purchase_date.split('T')[0] : '');
            setVal('asset_value', asset.purchase_value || '');
            setVal('asset_life', asset.useful_life_years || 5);
            setVal('asset_location', asset.location || '');
            setVal('asset_custodian', asset.custodian_name || '');
            setVal('asset_notes', asset.notes || '');
            
            // Kama ni gari, weka plate number kwenye field yake
            if (asset.category === 'Vehicle') {
                setVal('asset_plate', asset.serial_number || '');
            }
        }
    } else {
        document.getElementById('assetModalTitle').textContent = '📝 Add New Asset';
    }

    // 4. Hakikisha sehemu ya Plate Number inaonekana au inafichwa kulingana na Category
    if (typeof togglePlateNumberField === 'function') togglePlateNumberField();

    // 5. Fungua Modal
    showModal('assetModal');
}

// Function ya Kusaidia Kuficha/Kufungua Plate Number
function togglePlateNumberField() {
    const categoryEl = document.getElementById('asset_category');
    const plateField = document.getElementById('plateNumberField');
    
    if (!categoryEl || !plateField) return;

    if (categoryEl.value === 'Vehicle') {
        plateField.style.display = 'block';
    } else {
        plateField.style.display = 'none';
        const plateInput = document.getElementById('asset_plate');
        if (plateInput) plateInput.value = ''; // Safisha kama sio gari
    }
}
async function submitAsset() {
    const id = document.getElementById('asset_id').value;
    const btn = document.getElementById('saveAssetBtn');
    const errDiv = document.getElementById('asset_error');
    
    // Chukua values kwa usalama
    const name = document.getElementById('asset_name').value.trim();
    const category = document.getElementById('asset_category').value;
    const plateNumber = document.getElementById('asset_plate') ? document.getElementById('asset_plate').value.trim() : '';
    let serialNumber = document.getElementById('asset_serial').value.trim();
    
    // Validation ya Msingi
    if (!name) {
        if (errDiv) {
            errDiv.textContent = '⚠️ Jina la Asset ni lazima!';
            errDiv.style.display = 'block';
        }
        return;
    }

    // 🆕 Kama ni Gari (Vehicle) na kaweka Plate Number, tumia hiyo kama Serial Number
    if (category === 'Vehicle' && plateNumber) {
        serialNumber = plateNumber;
    }

    // Tengeneza Data ya Kutuma
    const data = {
        name: name,
        category: category,
        serialNumber: serialNumber,
        purchaseDate: document.getElementById('asset_pdate').value || null,
        purchaseValue: parseFloat(document.getElementById('asset_value').value) || 0,
        usefulLifeYears: parseInt(document.getElementById('asset_life').value) || 5,
        location: document.getElementById('asset_location').value.trim(),
        custodianName: document.getElementById('asset_custodian').value.trim(),
        notes: document.getElementById('asset_notes').value.trim()
    };

    // Weka kitufe kwenye hali ya kupakia
    if (btn) {
        btn.innerHTML = '⏳ Saving...';
        btn.disabled = true;
    }
    if (errDiv) errDiv.style.display = 'none';

    try {
        if (id) {
            // Update
            await API.updateAsset(id, data);
            showToast('✅ Asset updated successfully!', 'success');
        } else {
            // Create New
            await API.createAsset(data);
            showToast('✅ Asset created successfully!', 'success');
        }
        
        closeModal('assetModal');
        loadAssets(); // Refresh table ya Assets
        
    } catch (err) {
        if (errDiv) {
            errDiv.textContent = '❌ ' + err.message;
            errDiv.style.display = 'block';
        }
    } finally {
        // Rudisha kitufe kwenye hali ya kawaida
        if (btn) {
            btn.innerHTML = '💾 Save Asset';
            btn.disabled = false;
        }
    }
}
// ==========================================
// 🆕 FUEL REPORT LOGIC (Modern, Safe & Analytics)
// ==========================================
let fuelTrendChartInstance = null;
let fuelTypeChartInstance = null;

async function loadFuelReport() {
    const reportSection = document.getElementById('fuelReportSection');
    
    if (reportSection.style.display === 'none') {
        reportSection.style.display = 'block';
        document.getElementById('fuelReportSection').scrollIntoView({ behavior: 'smooth' });
        await renderFuelReport();
    } else {
        reportSection.style.display = 'none';
    }
}

async function renderFuelReport() {
    try {
        const logs = JSON.parse(localStorage.getItem('makdc_fuel_logs') || '[]');
        const stockItems = await API.getStockItems().catch(() => []);
        
        let petrolPrice = 0;
        let dieselPrice = 0;
        
        stockItems.forEach(item => {
            if (item.item_name && item.item_name.toLowerCase().includes('petrol')) petrolPrice = Number(item.unit_price) || 0;
            if (item.item_name && item.item_name.toLowerCase().includes('diesel')) dieselPrice = Number(item.unit_price) || 0;
        });

        let totalPetrol = 0;
        let totalDiesel = 0;
        let totalCost = 0;
        
        // Hifadhi muhtasari wa kila gari (Petrol, Diesel, Cost, Date)
        const vehicleSummary = {}; 

        logs.forEach(log => {
            const liters = Number(log.liters) || 0;
            const fuelTypeStr = (log.fuel_type || '').toString().toLowerCase();
            const isPetrol = fuelTypeStr.includes('petrol');
            const isDiesel = fuelTypeStr.includes('diesel');
            
            // Jumla kuu
            if (isPetrol) totalPetrol += liters;
            else if (isDiesel) totalDiesel += liters;

            const pricePerLiter = isPetrol ? (petrolPrice || 3000) : (dieselPrice || 3000);
            totalCost += (liters * pricePerLiter);

            // Muhtasari wa Gari
            const vName = log.asset_name || 'Unknown Vehicle';
            if (!vehicleSummary[vName]) {
                vehicleSummary[vName] = { 
                    petrolLiters: 0, 
                    dieselLiters: 0, 
                    totalCost: 0, 
                    lastDate: log.created_at 
                };
            }
            
            if (isPetrol) vehicleSummary[vName].petrolLiters += liters;
            if (isDiesel) vehicleSummary[vName].dieselLiters += liters;
            
            vehicleSummary[vName].totalCost += (liters * pricePerLiter);
            if (log.created_at && new Date(log.created_at) > new Date(vehicleSummary[vName].lastDate)) {
                vehicleSummary[vName].lastDate = log.created_at;
            }
        });

        // 1. Jaza KPI Cards
        document.getElementById('fuelReportKPI').innerHTML = `
            <div class="stat-card" style="border-left: 4px solid #f59e0b;">
                <div class="stat-icon">⛽</div>
                <div class="stat-number">${totalPetrol.toLocaleString()} L</div>
                <div class="stat-label">Total Petrol Issued</div>
            </div>
            <div class="stat-card" style="border-left: 4px solid #3b82f6;">
                <div class="stat-icon">🛢️</div>
                <div class="stat-number">${totalDiesel.toLocaleString()} L</div>
                <div class="stat-label">Total Diesel Issued</div>
            </div>
            <div class="stat-card" style="border-left: 4px solid #16a34a;">
                <div class="stat-icon">💰</div>
                <div class="stat-number" style="font-size: 22px;">TSh ${totalCost.toLocaleString()}</div>
                <div class="stat-label">Total Estimated Cost</div>
            </div>
        `;

        // 2. Jaza Jedwali la Muhtasari
        const tbody = document.getElementById('fuelReportSummaryBody');
        const sortedVehicles = Object.entries(vehicleSummary).sort((a, b) => 
            (b[1].petrolLiters + b[1].dieselLiters) - (a[1].petrolLiters + a[1].dieselLiters)
        );
        
        if (sortedVehicles.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:20px;">No fuel records found.</td></tr>';
        } else {
            tbody.innerHTML = sortedVehicles.map(([name, data]) => `
                <tr>
                    <td><strong>${name}</strong></td>
                    <td style="text-align:center;"><span class="status-badge pending" style="font-size:12px; background:rgba(245,158,11,0.15); color:#d97706;">${data.petrolLiters} L</span></td>
                    <td style="text-align:center;"><span class="status-badge in-progress" style="font-size:12px; background:rgba(59,130,246,0.15); color:#2563eb;">${data.dieselLiters} L</span></td>
                    <td style="text-align:center; font-weight:800; color:var(--primary);">${data.petrolLiters + data.dieselLiters} L</td>
                    <td>TSh ${data.totalCost.toLocaleString()}</td>
                    <td>${data.lastDate ? new Date(data.lastDate).toLocaleDateString('en-GB') : '—'}</td>
                </tr>
            `).join('');
        }

        // 3. Chora Grafu (Tumia function mpya hapa chini)
        renderFuelCharts(logs, totalPetrol, totalDiesel);

    } catch (err) {
        console.error("Report Error:", err);
        document.getElementById('fuelReportKPI').innerHTML = `<div style="grid-column: 1/-1; color: red; text-align: center;">⚠️ Error loading data: ${err.message}</div>`;
    }
}
function renderFuelCharts(logs, totalPetrol, totalDiesel) {
    // ==========================================
    // A. DOUGHNUT CHART (Jumla ya Petrol vs Diesel)
    // ==========================================
    const ctxType = document.getElementById('fuelTypeChart');
    if (fuelTypeChartInstance) fuelTypeChartInstance.destroy();
    
    const pData = totalPetrol === 0 && totalDiesel === 0 ? 1 : totalPetrol;
    const dData = totalPetrol === 0 && totalDiesel === 0 ? 1 : totalDiesel;

    fuelTypeChartInstance = new Chart(ctxType, {
        type: 'doughnut',
        data: {
            labels: ['Petrol', 'Diesel'],
            datasets: [{
                data: [pData, dData],
                backgroundColor: ['#f59e0b', '#3b82f6'],
                borderWidth: 3,
                borderColor: '#ffffff'
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false, cutout: '70%',
            plugins: { legend: { position: 'bottom', labels: { font: { size: 12, weight: 'bold' } } } }
        }
    });

    // ==========================================
    // B. LINE CHART (Matumizi kwa Siku - Petrol vs Diesel)
    // ==========================================
    const ctxTrend = document.getElementById('fuelTrendChart');
    if (fuelTrendChartInstance) fuelTrendChartInstance.destroy();

    // Panga siku 7 zilizopita
    const last7Days = [...Array(7)].map((_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    });

    // Hesabu matumizi ya Petrol KILA SIKU
    const dailyPetrol = last7Days.map(dateStr => {
        let liters = 0;
        logs.forEach(log => {
            if (!log.created_at) return;
            const logDate = new Date(log.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
            const isPetrol = (log.fuel_type || '').toLowerCase().includes('petrol');
            if (logDate === dateStr && isPetrol) {
                liters += Number(log.liters || 0);
            }
        });
        return liters;
    });

    // Hesabu matumizi ya Diesel KILA SIKU
    const dailyDiesel = last7Days.map(dateStr => {
        let liters = 0;
        logs.forEach(log => {
            if (!log.created_at) return;
            const logDate = new Date(log.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
            const isDiesel = (log.fuel_type || '').toLowerCase().includes('diesel');
            if (logDate === dateStr && isDiesel) {
                liters += Number(log.liters || 0);
            }
        });
        return liters;
    });

    fuelTrendChartInstance = new Chart(ctxTrend, {
        type: 'line',
        data: {
            labels: last7Days,
            datasets: [
                {
                    label: 'Petrol (Liters)',
                    data: dailyPetrol,
                    borderColor: '#f59e0b', // Njano
                    backgroundColor: 'rgba(245,158,11,0.1)',
                    borderWidth: 3,
                    tension: 0.4,
                    fill: true,
                    pointBackgroundColor: '#f59e0b',
                    pointRadius: 5
                },
                {
                    label: 'Diesel (Liters)',
                    data: dailyDiesel,
                    borderColor: '#3b82f6', // Bluu
                    backgroundColor: 'rgba(59,130,246,0.1)',
                    borderWidth: 3,
                    tension: 0.4,
                    fill: true,
                    pointBackgroundColor: '#3b82f6',
                    pointRadius: 5
                }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { 
                legend: { display: true, position: 'top', labels: { font: { size: 11, weight: 'bold' }, usePointStyle: true } } 
            },
            scales: {
                y: { beginAtZero: true, grid: { color: '#f1f5f9' }, title: { display: true, text: 'Liters' } },
                x: { grid: { display: false } }
            }
        }
    });
}
// ==========================================
// 🆕 MODERN PRINT PDF (Narrated & Beautiful)
// ==========================================
function printFuelReport() {
    const logs = JSON.parse(localStorage.getItem('makdc_fuel_logs') || '[]');
    
    // Hesabu kwa ajili ya PDF
    let totalPetrol = 0, totalDiesel = 0, totalCost = 0;
    logs.forEach(l => {
        const isP = (l.fuel_type || '').toLowerCase().includes('petrol');
        const liters = Number(l.liters) || 0;
        if (isP) totalPetrol += liters;
        else if ((l.fuel_type || '').toLowerCase().includes('diesel')) totalDiesel += liters;
        totalCost += (liters * 3000); // Bei ya wastani kwa PDF
    });

    const html = `
        <html>
        <head>
            <title>Fuel Executive Report - MAK DC</title>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap');
                @page { size: A4; margin: 0; }
                body { font-family: 'Inter', sans-serif; padding: 30px 40px; color: #333; background: #fff; -webkit-print-color-adjust: exact; }
                
                .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #01579B; padding-bottom: 15px; margin-bottom: 20px; }
                .header h1 { margin: 0; font-size: 22px; color: #01579B; text-transform: uppercase; }
                .header p { margin: 5px 0 0 0; font-size: 13px; color: #666; }
                
                .narrative-box { background: #f8fafc; border-left: 5px solid #01579B; padding: 15px 20px; border-radius: 0 8px 8px 0; margin-bottom: 25px; font-size: 13px; line-height: 1.6; }
                .narrative-box strong { color: #01579B; }

                .kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-bottom: 25px; }
                .kpi-card { border: 1px solid #e2e8f0; padding: 15px; border-radius: 8px; text-align: center; }
                .kpi-title { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 1px; font-weight: 800; margin-bottom: 5px; }
                .kpi-value { font-size: 22px; font-weight: 900; color: #01579B; }

                table { width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 12px; }
                th, td { border: 1px solid #e2e8f0; padding: 10px; text-align: left; }
                th { background: #f1f5f9; color: #01579B; text-transform: uppercase; font-size: 10px; }
                
                .footer { text-align: center; font-size: 10px; color: #94a3b8; margin-top: 40px; border-top: 1px dashed #cbd5e1; padding-top: 15px; }
            </style>
        </head>
        <body>
            <div class="header">
                <div>
                    <h1>MAK DC INVESTMENT COMPANY LTD</h1>
                    <p>Fuel Management & Executive Report</p>
                </div>
                <div style="text-align:right;">
                    <p><strong>Date Generated:</strong> ${new Date().toLocaleDateString('en-GB')}</p>
                    <p><strong>Generated By:</strong> ${Auth.getUser()?.fullName || 'System'}</p>
                </div>
            </div>

            <div class="narrative-box">
                <strong>Executive Summary:</strong><br>
                This report provides a comprehensive analysis of the company's fuel consumption for the current period. 
                A total of <strong>${(totalPetrol + totalDiesel).toLocaleString()} Liters</strong> of fuel has been dispensed across all registered vehicles. 
                The analysis indicates that Petrol accounts for <strong>${totalPetrol.toLocaleString()} Liters</strong>, while Diesel accounts for <strong>${totalDiesel.toLocaleString()} Liters</strong>. 
                The estimated total cost of fuel issuance stands at <strong>TSh ${totalCost.toLocaleString()}</strong>. 
                Please note that all fuel issuances are strictly tied to authorized permits to prevent unauthorized use.
            </div>

            <div class="kpi-grid">
                <div class="kpi-card">
                    <div class="kpi-title">Total Petrol</div>
                    <div class="kpi-value" style="color: #f59e0b;">${totalPetrol.toLocaleString()} L</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-title">Total Diesel</div>
                    <div class="kpi-value" style="color: #3b82f6;">${totalDiesel.toLocaleString()} L</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-title">Total Est. Cost</div>
                    <div class="kpi-value" style="color: #16a34a;">TSh ${totalCost.toLocaleString()}</div>
                </div>
            </div>

            <h3 style="font-size: 14px; color: #01579B; text-transform: uppercase;">Detailed Fuel Issuance History</h3>
            <table>
                <thead>
                    <tr>
                        <th>Date</th>
                        <th>Vehicle / Asset</th>
                        <th>Plate No.</th>
                        <th>Fuel Type</th>
                        <th>Liters</th>
                        <th>Driver</th>
                    </tr>
                </thead>
                <tbody>
                    ${logs.map(l => {
                        const typeStr = l.fuel_type ? l.fuel_type.toUpperCase() : 'N/A';
                        const plate = l.asset_plate || l.serial_number || 'N/A';
                        return `
                        <tr>
                            <td>${new Date(l.created_at).toLocaleDateString('en-GB')}</td>
                            <td><strong>${l.asset_name || 'N/A'}</strong></td>
                            <td>${plate}</td>
                            <td>${typeStr}</td>
                            <td style="font-weight: bold;">${l.liters} L</td>
                            <td>${l.driver_name || 'N/A'}</td>
                        </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>

            <div class="footer">
                This is a computer-generated document. No signature required.<br>
                MAK DC Investment Company LTD &copy; ${new Date().getFullYear()}
            </div>
        </body>
        </html>
    `;

    const printWindow = window.open('', '_blank', 'width=900,height=800');
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
}
// ================================================================
// UTILITY FUNCTIONS
// ================================================================
function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
// ================================================================
// 🆕 MY BUDGET — Procurement Department View
// 🎨 RANGI: #01579B (Kijani Kizito) + #f59e0b (Gold)
// ================================================================
let currentDeptBudget = null;
let bdActivityCounter = 0;

const STANDARD_ACTIVITIES = [
    "Safari / Field Work",
    "Mafunzo (Training)",
    "Ujenzi / Renovation",
    "Ununuzi wa Vifaa",
    "Matengenezo (Maintenance)",
    "Uendeshaji (Operations)",
    "Masoko (Marketing)",
    "Ushauri (Consultancy)",
    "Nyingine (Other)"
];

const STANDARD_ITEMS = [
    "Perdiem (Posho ya Safari)",
    "Mafuta (Fuel)",
    "Extraduty Allowance",
    "Kodi ya Gari (Car Hire)",
    "Nauli (Transport)",
    "Malazi (Accommodation)",
    "Chakula (Meals)",
    "Saruji (Cement)",
    "Mbao (Timber)",
    "Misumari (Nails)",
    "Rangi (Paint)",
    "Umeme (Electricity)",
    "Maji (Water)",
    "Karatasi (Stationery)",
    "Wino (Ink)",
    "Vifaa vya Ofisi",
    "Nyingine (Other)"
];

async function loadMyBudget() {
    const container = document.getElementById('myBudgetContent');
    const badge = document.getElementById('myBudgetStatusBadge');
    
    if (!container) return;

    container.innerHTML = `<div style="text-align:center;padding:40px;color:#64748b;">⏳ Loading budget...</div>`;

    try {
        const user = Auth.getUser();
        const departmentName = user?.department || user?.departmentName;

        if (!departmentName) {
            container.innerHTML = `<div style="text-align:center;padding:40px;"><div style="font-size:40px;margin-bottom:10px;">⚠️</div><div style="font-weight:800;color:#64748b;">No Department Assigned</div></div>`;
            return;
        }

        const budgets = await API.getMasterBudgets();
        
        const myBudgets = (budgets || []).filter(b => 
            b.allocations && b.allocations.some(a => a.department === departmentName)
        );

        if (myBudgets.length === 0) {
            container.innerHTML = `
                <div style="text-align:center;padding:50px 20px;">
                    <div style="font-size:56px;margin-bottom:14px;opacity:0.6;">💰</div>
                    <div style="font-size:17px;font-weight:800;color:#334155;margin-bottom:6px;">No Budget Assigned Yet</div>
                    <div style="font-size:13px;color:#64748b;">Your department (<strong>${esc(departmentName)}</strong>) has not been allocated a budget yet.</div>
                </div>`;
            if (badge) badge.textContent = '—';
            return;
        }

        const latest = myBudgets.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
        const myAllocation = latest.allocations.find(a => a.department === departmentName);
        
        currentDeptBudget = { ...latest, myAllocation };

        const allocStatus = myAllocation.status;
        let badgeText = '';
        let buttonHtml = '';

        // Ndani ya loadMyBudget(), badilisha sehemu ya buttonHtml iwe hivi:
        if (allocStatus === 'draft') {
            badgeText = '📝 Draft Saved';
            buttonHtml = `<button onclick="openBudgetBreakdownPage()" style="padding:12px 24px; background:linear-gradient(135deg,#f59e0b,#d97706); color:white; border:none; border-radius:10px; font-weight:800; cursor:pointer; font-family:inherit; font-size:13px; box-shadow:0 4px 12px rgba(245,158,11,0.3);">✏️ Continue Draft</button>`;
        } 
        else if (allocStatus === 'submitted' || allocStatus === 'approved') {
            badgeText = '✅ Submitted';
            buttonHtml = `
                <button onclick="viewSubmittedBreakdown()" style="padding:12px 24px; background:linear-gradient(135deg,#01579B,#0277BD); color:white; border:none; border-radius:10px; font-weight:800; cursor:pointer; font-family:inherit; font-size:13px; border: 1.5px solid #f59e0b;">👁️ View Details</button>
                <!-- KITUFE KIPYA CHA BUDGET BOOK -->
                <button onclick="openMyDeptBudgetBook()" style="padding:12px 24px; background:linear-gradient(135deg,#16a34a,#15803d); color:white; border:none; border-radius:10px; font-weight:800; cursor:pointer; font-family:inherit; font-size:13px; margin-left:8px; box-shadow:0 4px 12px rgba(22,163,74,0.3);">📖 Open Budget Book</button>
                <span style="display:inline-flex; align-items:center; padding:0 16px; background:#f1f5f9; color:#94a3b8; border-radius:10px; font-weight:800; font-size:12px; margin-left:8px;">🔒 Locked</span>
            `;
        }
        else {
            badgeText = '⏳ Action Required';
            buttonHtml = `<button onclick="openBudgetBreakdownPage()" style="padding:12px 24px; background:linear-gradient(135deg,#01579B,#0277BD); color:white; border:none; border-radius:10px; font-weight:800; cursor:pointer; font-family:inherit; font-size:13px; border: 1.5px solid #f59e0b;">➕ Prepare Breakdown</button>`;
        }
        if (badge) badge.textContent = badgeText;

        const isSubmitted = allocStatus === 'submitted' || allocStatus === 'approved';
        
        // 🎨 RANGI: #01579B + #f59e0b
        container.innerHTML = `
            <div style="background:linear-gradient(135deg, #01579B, #0277BD); padding:24px 28px; border-radius:14px; color:white; margin-bottom:20px; border-left: 5px solid #f59e0b;">
                <div style="font-size:11px; font-weight:800; color:rgba(255,255,255,0.6); text-transform:uppercase; letter-spacing:1.5px; margin-bottom:6px;">Ceiling Allocated</div>
                <div style="font-size:32px; font-weight:900; font-family:'Courier New',monospace; color:#fbbf24;">TSh ${Number(myAllocation.ceilingAmount).toLocaleString()}</div>
                <div style="font-size:12px; color:rgba(255,255,255,0.7); margin-top:8px;">${esc(latest.title)} • ${esc(latest.period)}</div>
            </div>

            <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:20px;">
                <div style="background:#f8fafc; border-radius:10px; padding:16px; border:1px solid #e2e8f0; border-left: 4px solid #01579B;">
                    <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:4px;">Status</div>
                    <div style="font-size:14px; font-weight:800; color:${isSubmitted ? '#16a34a' : allocStatus === 'draft' ? '#d97706' : '#64748b'};">
                        ${isSubmitted ? '✅ Submitted' : allocStatus === 'draft' ? '📝 Draft Saved' : '⏳ Pending'}
                    </div>
                </div>
                <div style="background:#f8fafc; border-radius:10px; padding:16px; border:1px solid #e2e8f0; border-left: 4px solid #f59e0b;">
                    <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:4px;">Activities</div>
                    <div style="font-size:14px; font-weight:800; color:#1e293b;">${(myAllocation.items || []).length} items listed</div>
                </div>
            </div>

            <div style="display:flex; gap:10px; flex-wrap:wrap;">
                ${buttonHtml}
            </div>
        `;

    } catch (err) {
        container.innerHTML = `<div style="text-align:center;padding:40px;color:#dc2626;">❌ ${esc(err.message)}</div>`;
    }
}

function openBudgetBreakdownPage() {
    if (!currentDeptBudget) {
        showToast('⚠ No budget loaded', 'error');
        return;
    }

    const { myAllocation, title, period } = currentDeptBudget;
    
    document.getElementById('bdTitle').textContent = title;
    document.getElementById('bdMeta').textContent = `${period} • ${myAllocation.department}`;
    document.getElementById('bdCeiling').textContent = 'TSh ' + Number(myAllocation.ceilingAmount).toLocaleString();

    document.getElementById('myBudgetContent').parentElement.style.display = 'none';
    document.getElementById('budgetBreakdownPage').style.display = 'block';

    const container = document.getElementById('bdActivitiesList');
    container.innerHTML = '';
    bdActivityCounter = 0;

    if (myAllocation.items && myAllocation.items.length > 0) {
        const grouped = {};
        myAllocation.items.forEach(item => {
            const key = item.activityName || 'Unnamed Activity';
            if (!grouped[key]) grouped[key] = [];
            grouped[key].push(item);
        });

        Object.keys(grouped).forEach(activityName => {
            addNewActivity(activityName, grouped[activityName]);
        });
    } else {
        addNewActivity();
    }

    updateGrandTotal();
}

function closeBudgetBreakdownPage() {
    document.getElementById('budgetBreakdownPage').style.display = 'none';
    document.getElementById('myBudgetContent').parentElement.style.display = 'block';
}

function addNewActivity(activityName = '', items = []) {
    const container = document.getElementById('bdActivitiesList');
    const activityId = 'bd-activity-' + (bdActivityCounter++);

    const activityOptions = STANDARD_ACTIVITIES.map(act => 
        `<option value="${act}" ${act === activityName ? 'selected' : ''}>${act}</option>`
    ).join('');

    // 🎨 RANGI: #01579B + #f59e0b
    const activityHtml = `
        <div id="${activityId}" style="background:white; border-radius:14px; border:1.5px solid #e2e8f0; margin-bottom:16px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.04); border-left: 4px solid #01579B;">
            <div style="background:#f8fafc; padding:16px 20px; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
                <div style="flex:1; min-width:250px;">
                    <label style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; display:block; margin-bottom:6px;">Activity / Kipengele</label>
                    <select class="bd-activity-name" style="width:100%; padding:10px 14px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:14px; font-weight:700; font-family:inherit; background:white; outline:none;">
                        ${activityOptions}
                        <option value="__custom__" ${!STANDARD_ACTIVITIES.includes(activityName) ? 'selected' : ''}>Nyingine (Andika Mwenyewe)...</option>
                    </select>
                    <input type="text" class="bd-activity-custom" value="${!STANDARD_ACTIVITIES.includes(activityName) ? esc(activityName) : ''}" placeholder="Andika jina la Activity..." style="display:${!STANDARD_ACTIVITIES.includes(activityName) ? 'block' : 'none'}; width:100%; padding:10px 14px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:14px; font-weight:700; font-family:inherit; margin-top:8px; outline:none;">
                </div>
                <div style="text-align:right;">
                    <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px;">Activity Total</div>
                    <div class="bd-activity-total" style="font-size:20px; font-weight:900; color:#01579B; font-family:'Courier New',monospace;">TSh 0</div>
                </div>
                <button onclick="document.getElementById('${activityId}').remove(); updateGrandTotal();" style="padding:8px 14px; background:rgba(239,68,68,0.1); color:#dc2626; border:none; border-radius:8px; font-weight:700; cursor:pointer; font-family:inherit; font-size:12px;">🗑️ Remove</button>
            </div>

            <div style="padding:16px 20px;">
                <table style="width:100%; border-collapse:collapse; font-size:13px;">
                    <thead>
                        <tr style="background:#f8fafc;">
                            <th style="padding:10px; text-align:left; font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; border-bottom:1px solid #e2e8f0;">Item</th>
                            <th style="padding:10px; text-align:left; font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; border-bottom:1px solid #e2e8f0; width:80px;">Qty</th>
                            <th style="padding:10px; text-align:left; font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; border-bottom:1px solid #e2e8f0; width:90px;">Unit</th>
                            <th style="padding:10px; text-align:left; font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; border-bottom:1px solid #e2e8f0; width:130px;">Unit Price</th>
                            <th style="padding:10px; text-align:right; font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; border-bottom:1px solid #e2e8f0; width:130px;">Subtotal</th>
                            <th style="width:40px; border-bottom:1px solid #e2e8f0;"></th>
                        </tr>
                    </thead>
                    <tbody class="bd-items-body"></tbody>
                </table>
                <button onclick="addItemToActivity('${activityId}')" style="margin-top:12px; padding:8px 16px; background:rgba(245,158,11,0.15); color:#d97706; border:1px solid rgba(245,158,11,0.3); border-radius:8px; font-weight:700; cursor:pointer; font-family:inherit; font-size:12px;">➕ Add Item</button>
            </div>
        </div>
    `;
    container.insertAdjacentHTML('beforeend', activityHtml);

    const activitySelect = document.querySelector(`#${activityId} .bd-activity-name`);
    const activityCustom = document.querySelector(`#${activityId} .bd-activity-custom`);
    if (activitySelect && activityCustom) {
        activitySelect.addEventListener('change', function() {
            if (this.value === '__custom__') {
                activityCustom.style.display = 'block';
                activityCustom.focus();
            } else {
                activityCustom.style.display = 'none';
                activityCustom.value = '';
            }
        });
    }

    const activityEl = document.getElementById(activityId);
    const tbody = activityEl.querySelector('.bd-items-body');
    
    if (items.length > 0) {
        items.forEach(item => {
            addItemRowToTable(tbody, item.itemName, item.quantity, item.unit, item.unitPrice);
        });
    } else {
        addItemRowToTable(tbody);
    }

    updateActivityTotal(activityId);
}

function addItemToActivity(activityId) {
    const activityEl = document.getElementById(activityId);
    if (!activityEl) return;
    const tbody = activityEl.querySelector('.bd-items-body');
    addItemRowToTable(tbody);
    updateActivityTotal(activityId);
}

function addItemRowToTable(tbody, itemName = '', quantity = '', unit = 'pcs', unitPrice = '') {
    const row = document.createElement('tr');
    row.style.borderBottom = '1px solid #f1f5f9';

    const itemOptions = STANDARD_ITEMS.map(item => 
        `<option value="${item}" ${item === itemName ? 'selected' : ''}>${item}</option>`
    ).join('');

    row.innerHTML = `
        <td style="padding:8px 6px;">
            <select class="bd-item-name" style="width:100%; padding:8px 10px; border:1.5px solid #e2e8f0; border-radius:6px; font-size:12px; font-family:inherit; background:white; outline:none;">
                <option value="">-- Chagua Item --</option>
                ${itemOptions}
                <option value="__custom__" ${itemName && !STANDARD_ITEMS.includes(itemName) ? 'selected' : ''}>Nyingine (Andika)...</option>
            </select>
            <input type="text" class="bd-item-custom" value="${itemName && !STANDARD_ITEMS.includes(itemName) ? esc(itemName) : ''}" placeholder="Andika jina la item..." style="display:${itemName && !STANDARD_ITEMS.includes(itemName) ? 'block' : 'none'}; width:100%; padding:6px 10px; border:1.5px solid #e2e8f0; border-radius:6px; font-size:12px; font-family:inherit; margin-top:6px; outline:none;">
        </td>
        <td style="padding:8px 6px;">
            <input type="number" class="bd-item-qty" placeholder="0" value="${quantity}" oninput="this.closest('tr').closest('tbody').closest('div[id^=bd-activity]') && updateActivityTotal(this.closest('div[id^=bd-activity]').id)" style="width:100%; padding:8px 10px; border:1.5px solid #e2e8f0; border-radius:6px; font-size:12px; font-family:inherit; background:white; outline:none;">
        </td>
        <td style="padding:8px 6px;">
            <select class="bd-item-unit" style="width:100%; padding:8px 10px; border:1.5px solid #e2e8f0; border-radius:6px; font-size:12px; font-family:inherit; background:white; outline:none;">
                <option value="pcs" ${unit === 'pcs' ? 'selected' : ''}>pcs</option>
                <option value="bags" ${unit === 'bags' ? 'selected' : ''}>bags</option>
                <option value="tons" ${unit === 'tons' ? 'selected' : ''}>tons</option>
                <option value="kg" ${unit === 'kg' ? 'selected' : ''}>kg</option>
                <option value="litres" ${unit === 'litres' ? 'selected' : ''}>litres</option>
                <option value="blocks" ${unit === 'blocks' ? 'selected' : ''}>blocks</option>
                <option value="sheets" ${unit === 'sheets' ? 'selected' : ''}>sheets</option>
                <option value="boxes" ${unit === 'boxes' ? 'selected' : ''}>boxes</option>
                <option value="days" ${unit === 'days' ? 'selected' : ''}>days</option>
                <option value="person" ${unit === 'persons' ? 'selected' : ''}>person</option>
                <option value="hours" ${unit === 'hours' ? 'selected' : ''}>hours</option>
                <option value="months" ${unit === 'months' ? 'selected' : ''}>months</option>
            </select>
        </td>
        <td style="padding:8px 6px;">
            <input type="number" class="bd-item-price" placeholder="0" value="${unitPrice}" oninput="this.closest('tr').closest('tbody').closest('div[id^=bd-activity]') && updateActivityTotal(this.closest('div[id^=bd-activity]').id)" style="width:100%; padding:8px 10px; border:1.5px solid #e2e8f0; border-radius:6px; font-size:12px; font-family:inherit; background:white; outline:none;">
        </td>
        <td style="padding:8px 6px; text-align:right;">
            <span class="bd-item-subtotal" style="font-family:'Courier New',monospace; font-weight:800; color:#01579B; font-size:12px;">TSh 0</span>
        </td>
        <td style="padding:8px 6px;">
            <button onclick="this.closest('tr').remove(); this.closest('div[id^=bd-activity]') && updateActivityTotal(this.closest('div[id^=bd-activity]').id);" style="background:rgba(239,68,68,0.1); color:#dc2626; border:none; border-radius:6px; padding:6px 10px; cursor:pointer; font-size:12px; font-weight:700;">✕</button>
        </td>
    `;
    tbody.appendChild(row);

    const itemSelect = row.querySelector('.bd-item-name');
    const itemCustom = row.querySelector('.bd-item-custom');
    if (itemSelect && itemCustom) {
        itemSelect.addEventListener('change', function() {
            if (this.value === '__custom__') {
                itemCustom.style.display = 'block';
                itemCustom.focus();
            } else {
                itemCustom.style.display = 'none';
                itemCustom.value = '';
            }
        });
    }
}

function updateActivityTotal(activityId) {
    const activityEl = document.getElementById(activityId);
    if (!activityEl) return;

    let activityTotal = 0;
    activityEl.querySelectorAll('.bd-items-body tr').forEach(row => {
        const qty = parseFloat(row.querySelector('.bd-item-qty')?.value) || 0;
        const price = parseFloat(row.querySelector('.bd-item-price')?.value) || 0;
        const subtotal = qty * price;
        
        const subtotalEl = row.querySelector('.bd-item-subtotal');
        if (subtotalEl) subtotalEl.textContent = 'TSh ' + subtotal.toLocaleString();
        
        activityTotal += subtotal;
    });

    const totalEl = activityEl.querySelector('.bd-activity-total');
    if (totalEl) totalEl.textContent = 'TSh ' + activityTotal.toLocaleString();

    updateGrandTotal();
}

function updateGrandTotal() {
    let grandTotal = 0;
    document.querySelectorAll('.bd-activity-total').forEach(el => {
        const value = parseFloat(el.textContent.replace(/[^0-9.-]+/g, '')) || 0;
        grandTotal += value;
    });
    
    const el = document.getElementById('bdGrandTotal');
    if (el) el.textContent = 'TSh ' + grandTotal.toLocaleString();
}

function viewSubmittedBreakdown() {
    if (!currentDeptBudget) return;
    
    const { myAllocation, title, period } = currentDeptBudget;
    const items = myAllocation.items || [];

    if (items.length === 0) {
        showToast('No items to view', 'info');
        return;
    }

    const grouped = {};
    items.forEach(item => {
        const key = item.activityName || 'Unnamed Activity';
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(item);
    });

    let activitiesHtml = '';
    let grandTotal = 0;

    Object.keys(grouped).forEach((activityName, idx) => {
        const activityItems = grouped[activityName];
        let activityTotal = 0;
        
        const itemsHtml = activityItems.map(item => {
            const subtotal = Number(item.quantity) * Number(item.unitPrice);
            activityTotal += subtotal;
            return `
                <div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px dashed #e2e8f0; font-size:13px;">
                    <div>
                        <span style="font-weight:600; color:#1e293b;">${esc(item.itemName)}</span>
                        <span style="color:#64748b; font-size:12px; margin-left:6px;">(${item.quantity} ${item.unit} × TSh ${Number(item.unitPrice).toLocaleString()})</span>
                    </div>
                    <span style="font-weight:700; color:#01579B; font-family:'Courier New',monospace;">TSh ${subtotal.toLocaleString()}</span>
                </div>
            `;
        }).join('');

        grandTotal += activityTotal;

        activitiesHtml += `
            <div style="background:white; border:1px solid #e2e8f0; border-radius:10px; margin-bottom:12px; overflow:hidden;">
                <div style="background:#f8fafc; padding:12px 16px; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e2e8f0;">
                    <div style="font-weight:800; color:#01579B; font-size:14px;">${idx + 1}. ${esc(activityName)}</div>
                    <div style="font-weight:900; color:#01579B; font-family:'Courier New',monospace; font-size:14px;">TSh ${activityTotal.toLocaleString()}</div>
                </div>
                <div style="padding:8px 16px;">
                    ${itemsHtml}
                </div>
            </div>
        `;
    });

    let modal = document.getElementById('viewBreakdownModal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'viewBreakdownModal';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.7); backdrop-filter:blur(6px); z-index:50000; display:flex; align-items:center; justify-content:center; padding:20px;';
    
    // 🎨 RANGI: #01579B + #f59e0b
    modal.innerHTML = `
        <div style="background:white; border-radius:20px; max-width:700px; width:100%; max-height:90vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 30px 80px rgba(0,0,0,0.4);">
            <div style="background:linear-gradient(135deg,#01579B,#0277BD); padding:20px 26px; color:white; display:flex; justify-content:space-between; align-items:center; flex-shrink:0; border-bottom: 3px solid #f59e0b;">
                <div>
                    <h3 style="font-size:20px; font-weight:900; margin:0 0 4px 0;">🔒 Submitted Breakdown</h3>
                    <div style="font-size:12px; color:rgba(255,255,255,0.7);">${esc(title)} • ${esc(period)}</div>
                </div>
                <button onclick="document.getElementById('viewBreakdownModal').remove()" style="background:rgba(255,255,255,0.2); border:none; color:white; width:36px; height:36px; border-radius:50%; font-size:18px; cursor:pointer;">✕</button>
            </div>

            <div style="padding:24px 26px; overflow-y:auto; flex:1; background:#f8fafc;">
                <div style="background:rgba(245,158,11,0.08); border-left:4px solid #f59e0b; border-radius:8px; padding:12px 16px; margin-bottom:20px; font-size:13px; color:#78350f;">
                    👁️ This is a read-only view. Your breakdown has been submitted and cannot be edited.
                </div>

                <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-bottom:20px;">
                    <div style="background:white; padding:14px 18px; border-radius:10px; border:1px solid #e2e8f0; border-left: 3px solid #01579B;">
                        <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:4px;">Your Ceiling</div>
                        <div style="font-size:18px; font-weight:900; color:#01579B; font-family:'Courier New',monospace;">TSh ${Number(myAllocation.ceilingAmount).toLocaleString()}</div>
                    </div>
                    <div style="background:white; padding:14px 18px; border-radius:10px; border:1px solid #e2e8f0; border-left: 3px solid #16a34a;">
                        <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:4px;">Total Submitted</div>
                        <div style="font-size:18px; font-weight:900; color:#16a34a; font-family:'Courier New',monospace;">TSh ${grandTotal.toLocaleString()}</div>
                    </div>
                </div>

                <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:12px;">📋 Activities (${Object.keys(grouped).length})</div>
                ${activitiesHtml}
            </div>

            <div style="padding:16px 26px; background:white; border-top:1px solid #e2e8f0; display:flex; justify-content:flex-end; flex-shrink:0;">
                <button onclick="document.getElementById('viewBreakdownModal').remove()" style="padding:12px 28px; background:linear-gradient(135deg,#01579B,#0277BD); color:white; border:none; border-radius:8px; font-weight:800; cursor:pointer; font-family:inherit; font-size:13px; border: 1.5px solid #f59e0b;">Close</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
}

async function submitBudgetBreakdown(isDraft = false) {
    if (!currentDeptBudget) return;

    const { myAllocation, id: budgetId } = currentDeptBudget;
    const items = [];

    document.querySelectorAll('#bdActivitiesList > div').forEach(activityEl => {
        const activitySelect = activityEl.querySelector('.bd-activity-name');
        const activityCustom = activityEl.querySelector('.bd-activity-custom');
        let activityName = activitySelect.value === '__custom__' 
            ? (activityCustom?.value.trim() || 'Unnamed Activity') 
            : activitySelect.value;

        activityEl.querySelectorAll('.bd-items-body tr').forEach(row => {
            const itemSelect = row.querySelector('.bd-item-name');
            const itemCustom = row.querySelector('.bd-item-custom');
            let itemName = itemSelect.value === '__custom__' 
                ? (itemCustom?.value.trim() || '') 
                : itemSelect.value;

            const quantity = parseFloat(row.querySelector('.bd-item-qty')?.value) || 0;
            const unit = row.querySelector('.bd-item-unit')?.value || 'pcs';
            const unitPrice = parseFloat(row.querySelector('.bd-item-price')?.value) || 0;

            if (itemName && quantity > 0) {
                items.push({ activityName, itemName, quantity, unit, unitPrice, totalCost: quantity * unitPrice });
            }
        });
    });

    if (items.length === 0) {
        showToast('⚠ Add at least one item with quantity', 'error');
        return;
    }

    const totalAllocated = items.reduce((sum, i) => sum + i.totalCost, 0);
    const ceiling = Number(myAllocation.ceilingAmount);

    if (!isDraft && totalAllocated > ceiling) {
        showToast(`⚠ Over budget! Total (TSh ${totalAllocated.toLocaleString()}) exceeds ceiling (TSh ${ceiling.toLocaleString()})`, 'error');
        return;
    }

    if (!isDraft) {
        const confirmed = confirm(`Submit ${items.length} items totaling TSh ${totalAllocated.toLocaleString()} to your Manager?`);
        if (!confirmed) return;
    }

    const btn = document.querySelector(isDraft 
        ? 'button[onclick="submitBudgetBreakdown(true)"]' 
        : 'button[onclick="openBudgetReviewModal()"]');
    let originalHtml = '';
    if (btn) {
        originalHtml = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '⏳ Saving...';
        btn.style.opacity = '0.7';
    }

    try {
        await API.submitDepartmentBreakdown(budgetId, myAllocation.department, { 
            items: items,
            status: isDraft ? 'draft' : 'submitted'
        });
        
        showBudgetSuccessDialog(
            isDraft ? '💾 Draft Saved!' : '✅ Breakdown Submitted!', 
            isDraft 
                ? 'Your work has been saved as a draft. You can continue later.' 
                : 'Your breakdown has been successfully sent to the Manager for review.'
        );

        closeBudgetBreakdownPage();
        loadMyBudget();

    } catch (err) {
        showToast('❌ ' + err.message, 'error');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = originalHtml;
            btn.style.opacity = '1';
        }
    }
}

function openBudgetReviewModal() {
    if (!currentDeptBudget) return;

    const { myAllocation } = currentDeptBudget;
    const ceiling = Number(myAllocation.ceilingAmount);

    const activities = [];
    let grandTotal = 0;

    document.querySelectorAll('#bdActivitiesList > div').forEach(activityEl => {
        const activitySelect = activityEl.querySelector('.bd-activity-name');
        const activityCustom = activityEl.querySelector('.bd-activity-custom');
        let activityName = activitySelect.value === '__custom__' 
            ? (activityCustom?.value.trim() || 'Unnamed Activity') 
            : activitySelect.value;

        const items = [];
        let activityTotal = 0;

        activityEl.querySelectorAll('.bd-items-body tr').forEach(row => {
            const itemSelect = row.querySelector('.bd-item-name');
            const itemCustom = row.querySelector('.bd-item-custom');
            let itemName = itemSelect.value === '__custom__' 
                ? (itemCustom?.value.trim() || '') 
                : itemSelect.value;

            const quantity = parseFloat(row.querySelector('.bd-item-qty')?.value) || 0;
            const unit = row.querySelector('.bd-item-unit')?.value || 'pcs';
            const unitPrice = parseFloat(row.querySelector('.bd-item-price')?.value) || 0;
            const subtotal = quantity * unitPrice;

            if (itemName && quantity > 0) {
                items.push({ itemName, quantity, unit, unitPrice, subtotal });
                activityTotal += subtotal;
            }
        });

        if (items.length > 0) {
            activities.push({ activityName, items, activityTotal });
            grandTotal += activityTotal;
        }
    });

    if (activities.length === 0) {
        showToast('⚠ Add at least one activity with items', 'error');
        return;
    }

    const activitiesHtml = activities.map((act, idx) => `
        <div style="background:white; border:1px solid #e2e8f0; border-radius:10px; margin-bottom:12px; overflow:hidden;">
            <div style="background:#f8fafc; padding:12px 16px; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e2e8f0;">
                <div style="font-weight:800; color:#01579B; font-size:14px;">${idx + 1}. ${esc(act.activityName)}</div>
                <div style="font-weight:900; color:#01579B; font-family:'Courier New',monospace; font-size:14px;">TSh ${act.activityTotal.toLocaleString()}</div>
            </div>
            <div style="padding:8px 16px;">
                ${act.items.map(item => `
                    <div style="display:flex; justify-content:space-between; padding:6px 0; font-size:12px; border-bottom:1px dashed #f1f5f9;">
                        <span style="color:#475569;">${esc(item.itemName)} <span style="color:#94a3b8;">(${item.quantity} ${item.unit} × TSh ${item.unitPrice.toLocaleString()})</span></span>
                        <span style="font-weight:700; color:#1e293b; font-family:'Courier New',monospace;">TSh ${item.subtotal.toLocaleString()}</span>
                    </div>
                `).join('')}
            </div>
        </div>
    `).join('');

    let modal = document.getElementById('budgetReviewModal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'budgetReviewModal';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.7); backdrop-filter:blur(6px); z-index:50000; display:flex; align-items:center; justify-content:center; padding:20px; opacity:0; transition:opacity 0.3s;';
    
    // 🎨 RANGI: #01579B + #f59e0b
    modal.innerHTML = `
        <div style="background:white; border-radius:20px; max-width:750px; width:100%; max-height:92vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 30px 80px rgba(0,0,0,0.4); transform:scale(0.95); transition:transform 0.3s;">
            <div style="background:linear-gradient(135deg,#01579B,#0277BD); padding:20px 28px; color:white; display:flex; justify-content:space-between; align-items:center; flex-shrink:0; border-bottom: 3px solid #f59e0b;">
                <div>
                    <h3 style="font-size:20px; font-weight:900; margin:0 0 4px 0;">👁️ Review Your Breakdown</h3>
                    <div style="font-size:12px; color:rgba(255,255,255,0.7);">Please verify everything is correct before submitting</div>
                </div>
                <button onclick="document.getElementById('budgetReviewModal').remove()" style="background:rgba(255,255,255,0.2); border:none; color:white; width:36px; height:36px; border-radius:50%; font-size:18px; cursor:pointer;">✕</button>
            </div>

            <div style="padding:24px 28px; overflow-y:auto; flex:1; background:#f8fafc;">
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-bottom:20px;">
                    <div style="background:white; padding:16px 20px; border-radius:10px; border:1px solid #e2e8f0; border-left: 3px solid #01579B;">
                        <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:4px;">Your Ceiling</div>
                        <div style="font-size:20px; font-weight:900; color:#01579B; font-family:'Courier New',monospace;">TSh ${ceiling.toLocaleString()}</div>
                    </div>
                    <div style="background:white; padding:16px 20px; border-radius:10px; border:1px solid #e2e8f0; border-left: 3px solid ${grandTotal > ceiling ? '#dc2626' : '#16a34a'};">
                        <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:4px;">Your Total</div>
                        <div style="font-size:20px; font-weight:900; color:${grandTotal > ceiling ? '#dc2626' : '#16a34a'}; font-family:'Courier New',monospace;">TSh ${grandTotal.toLocaleString()}</div>
                    </div>
                </div>

                ${grandTotal > ceiling 
                    ? `<div style="background:rgba(239,68,68,0.08); border-left:4px solid #dc2626; padding:12px 16px; border-radius:8px; margin-bottom:20px; font-size:13px; color:#7f1d1d;">
                        ❌ <strong>Over Budget!</strong> Your total (TSh ${grandTotal.toLocaleString()}) exceeds your ceiling by TSh ${(grandTotal - ceiling).toLocaleString()}. Please adjust before submitting.
                    </div>` 
                    : `<div style="background:rgba(34,197,94,0.08); border-left:4px solid #16a34a; padding:12px 16px; border-radius:8px; margin-bottom:20px; font-size:13px; color:#14532d;">
                        ✅ <strong>Within Budget!</strong> You have TSh ${(ceiling - grandTotal).toLocaleString()} remaining.
                    </div>`
                }

                <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:12px;">📋 Activities (${activities.length})</div>
                ${activitiesHtml}
            </div>

            <div style="padding:16px 28px; background:white; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between; gap:12px; flex-shrink:0;">
                <button onclick="document.getElementById('budgetReviewModal').remove()" style="padding:12px 24px; background:#f1f5f9; color:#475569; border:1.5px solid #cbd5e1; border-radius:8px; font-weight:700; cursor:pointer; font-family:inherit; font-size:13px;">← Edit</button>
                <button onclick="confirmAndSubmitBudget()" ${grandTotal > ceiling ? 'disabled' : ''} style="padding:12px 28px; background:linear-gradient(135deg,#f59e0b,#d97706); color:white; border:none; border-radius:8px; font-weight:800; cursor:pointer; font-family:inherit; font-size:13px; box-shadow:0 4px 12px rgba(245,158,11,0.3); ${grandTotal > ceiling ? 'opacity:0.5; cursor:not-allowed;' : ''}">✅ Confirm & Submit to Manager</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    
    setTimeout(() => {
        modal.style.opacity = '1';
        modal.querySelector('div').style.transform = 'scale(1)';
    }, 10);
}

async function confirmAndSubmitBudget() {
    if (!currentDeptBudget) return;

    const modal = document.getElementById('budgetReviewModal');
    if (modal) modal.remove();

    setTimeout(() => {
        submitBudgetBreakdown();
    }, 100);
}

function showBudgetSuccessDialog(title, message) {
    const existing = document.getElementById('budgetSuccessModal');
    if (existing) existing.remove();

    // 🎨 RANGI: #01579B + #f59e0b
    const modalHTML = `
        <div class="modal-overlay show" id="budgetSuccessModal" style="z-index: 60000;">
            <div style="background:white; border-radius:20px; max-width:400px; width:100%; text-align:center; padding:32px 28px; box-shadow:0 25px 60px rgba(0,0,0,0.3); animation: modalIn 0.3s ease;">
                <div style="width:80px; height:80px; border-radius:50%; background:linear-gradient(135deg, #01579B, #0277BD); display:flex; align-items:center; justify-content:center; margin:0 auto 20px; box-shadow:0 8px 24px rgba(1,87,155,0.4); border: 3px solid #f59e0b;">
                    <span style="font-size:40px; color:#f59e0b;">✔</span>
                </div>
                <h3 style="font-size:22px; font-weight:900; color:#01579B; margin:0 0 10px 0;">${title}</h3>
                <p style="font-size:14px; color:#64748b; line-height:1.6; margin:0 0 24px 0;">${message}</p>
                <button onclick="document.getElementById('budgetSuccessModal').remove()" 
                        style="width:100%; padding:14px; background:linear-gradient(135deg, #01579B, #0277BD); color:white; border:none; border-radius:12px; font-size:14px; font-weight:800; cursor:pointer; transition:transform 0.2s; border: 1.5px solid #f59e0b;"
                        onmouseover="this.style.transform='translateY(-2px)'" 
                        onmouseout="this.style.transform='translateY(0)'">
                    Understood
                </button>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHTML);
}
function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}
// ===== 3. RENDER FILTERS & LAYOUT (Procurement Version) =====
function renderBudgetsFilters() {
    const container = document.getElementById('allBudgetsContainer');
    if (!container) return;

    const currentYear = new Date().getFullYear();
    const years = [];
    for (let y = 2023; y <= currentYear + 2; y++) {
        years.push(y);
    }
    years.sort((a, b) => b - a);

    // Rangi za Procurement
    const primary = '#01579B'; // Dark Green
    const accent = '#f59e0b';  // Gold

    container.innerHTML = `
        <div id="budgetsStatsGrid" style="display:grid; grid-template-columns:repeat(4,1fr); gap:12px; margin-bottom:20px;"></div>

        <div style="background:white; border-radius:12px; padding:16px 20px; border:1px solid #e2e8f0; margin-bottom:20px; display:flex; gap:12px; flex-wrap:wrap; align-items:center;">
            <input type="text" id="budgetSearchInput" placeholder="🔍 Search budget..." oninput="filterBudgets()" style="flex:1; min-width:200px; padding:10px 14px; border:1.5px solid #e2e8f0; border-radius:8px; font-size:13px; font-family:inherit; outline:none;">
            
            <!-- 🆕 Kalenda ya Kuchuja -->
            <div style="position:relative; display:flex; align-items:center;">
                <input type="date" id="budgetDateFilter" onchange="filterBudgets()" 
                       style="padding:10px 14px; border:1.5px solid #e2e8f0; border-radius:8px; font-size:13px; font-family:inherit; background:white; outline:none; cursor:pointer; color:#334155; font-weight:600;">
                <button onclick="clearDateFilter()" id="clearDateBtn" style="display:none; position:absolute; right:8px; background:#f1f5f9; border:none; width:22px; height:22px; border-radius:50%; cursor:pointer; color:#64748b; font-size:12px; font-weight:800;" title="Clear Date">✕</button>
            </div>

            <select id="budgetStatusFilter" onchange="filterBudgets()" style="padding:10px 14px; border:1.5px solid #e2e8f0; border-radius:8px; font-size:13px; font-family:inherit; background:white; outline:none; cursor:pointer;">
                <option value="">🚦 All Status</option>
                <option value="pending">⏳ Pending</option>
                <option value="submitted">✅ Submitted</option>
                <option value="approved">🟢 Approved</option>
                <option value="rejected">❌ Rejected</option>
            </select>

            <button onclick="resetBudgetsFilters()" style="padding:10px 18px; background:rgba(239,68,68,0.1); color:#dc2626; border:1px solid rgba(239,68,68,0.2); border-radius:8px; font-weight:700; font-size:12px; cursor:pointer; font-family:inherit;">🔄 Reset</button>
        </div>

        <div id="budgetsListContainer"></div>
    `;

    renderBudgetsStats();
    renderBudgetsList();
}

// ===== FILTER BUDGETS (Procurement Version) =====
function filterBudgets() {
    currentBudgetFilter.search = (document.getElementById('budgetSearchInput')?.value || '').toLowerCase().trim();
    const dateVal = document.getElementById('budgetDateFilter')?.value || '';
    currentBudgetFilter.date = dateVal; 
    currentBudgetFilter.status = document.getElementById('budgetStatusFilter')?.value || '';
    
    const clearBtn = document.getElementById('clearDateBtn');
    if(clearBtn) clearBtn.style.display = dateVal ? 'block' : 'none';

    renderBudgetsList();
}

function clearDateFilter() {
    const dateInput = document.getElementById('budgetDateFilter');
    if (dateInput) dateInput.value = '';
    filterBudgets();
}
// ===== RENDER BUDGETS LIST (Procurement Version - Compact Table) =====
function renderBudgetsList() {
    const container = document.getElementById('budgetsListContainer');
    if (!container) return;

    let filtered = [...allMyBudgets];

    if (currentBudgetFilter.search) {
        const s = currentBudgetFilter.search;
        filtered = filtered.filter(b =>
            (b.title || '').toLowerCase().includes(s) ||
            (b.period || '').toLowerCase().includes(s) ||
            (b.createdBy || '').toLowerCase().includes(s)
        );
    }

    // 🆕 Filter by Custom Date
    if (currentBudgetFilter.date) {
        const selectedDate = new Date(currentBudgetFilter.date);
        const selectedYearMonth = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}`;
        
        filtered = filtered.filter(b => {
            if (!b.createdAt) return false;
            const bDate = new Date(b.createdAt);
            const bYearMonth = `${bDate.getFullYear()}-${String(bDate.getMonth() + 1).padStart(2, '0')}`;
            return bYearMonth === selectedYearMonth;
        });
    }

    if (currentBudgetFilter.status) {
        filtered = filtered.filter(b => {
            const s = b.myAllocation?.status || 'pending';
            if (currentBudgetFilter.status === 'pending') return s === 'pending-department' || s === 'pending';
            if (currentBudgetFilter.status === 'submitted') return s === 'submitted';
            if (currentBudgetFilter.status === 'approved') return s === 'approved';
            if (currentBudgetFilter.status === 'rejected') return s === 'rejected';
            return true;
        });
    }

    if (filtered.length === 0) {
        container.innerHTML = `
            <div style="text-align:center;padding:60px 20px;background:white;border-radius:14px;border:1px solid #e2e8f0;">
                <div style="font-size:56px;margin-bottom:14px;opacity:0.5;">📭</div>
                <div style="font-size:17px;font-weight:800;color:#334155;margin-bottom:6px;">No Budgets Found</div>
                <div style="font-size:13px;color:#64748b;">${allMyBudgets.length === 0 ? 'No budgets yet. Wait for Manager allocation.' : 'Try adjusting your filters.'}</div>
            </div>`;
        return;
    }

    const primary = '#01579B'; // Dark Green ya Procurement
    const accent = '#f59e0b';

    container.innerHTML = `
        <div style="background:white; border-radius:14px; border:1px solid #e2e8f0; overflow:hidden; box-shadow:0 4px 20px rgba(0,0,0,0.03);">
            
            <div class="budget-list-header" style="display:grid; grid-template-columns: 2fr 1fr 1fr 100px 160px; gap:16px; padding:16px 24px; background:#f8fafc; border-bottom:2px solid #e2e8f0; font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px;">
                <div>Budget Details</div>
                <div>Period</div>
                <div>Ceiling Amount</div>
                <div>Status</div>
                <div style="text-align:right;">Actions</div>
            </div>

            <div id="budgetListBody">
                ${filtered.map(b => {
                    const alloc = b.myAllocation || {};
                    const status = alloc.status || 'pending';
                    const ceiling = Number(alloc.ceilingAmount || 0);
                    const itemCount = (alloc.items || []).length;
                    const createdDate = b.createdAt ? new Date(b.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

                    const statusInfo = {
                        'pending': { icon: '⏳', label: 'Pending', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
                        'pending-department': { icon: '⏳', label: 'Pending', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
                        'draft': { icon: '📝', label: 'Draft', color: '#64748b', bg: 'rgba(100,116,139,0.1)' },
                        'submitted': { icon: '✅', label: 'Submitted', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
                        'approved': { icon: '🟢', label: 'Approved', color: '#16a34a', bg: 'rgba(22,163,74,0.1)' },
                        'rejected': { icon: '❌', label: 'Rejected', color: '#dc2626', bg: 'rgba(239,68,68,0.1)' }
                    }[status] || { icon: '❓', label: status, color: '#64748b', bg: 'rgba(100,116,139,0.1)' };

                   // Ndani ya renderBudgetsList(), badilisha sehemu ya btnAction iwe hivi:
                    let btnAction = `<button data-id="${b.id}" onclick="viewBudgetDetailsFromAll(this.dataset.id)" style="padding:6px 12px; background:white; color:${primary}; border:1.5px solid ${primary}; border-radius:6px; font-weight:700; font-size:11px; cursor:pointer; font-family:inherit;">👁 View</button>`;

                    if (status === 'pending' || status === 'pending-department') {
                        btnAction += `<button data-id="${b.id}" data-status="${status}" onclick="openBudgetForDepartment(this.dataset.id, this.dataset.status)" style="padding:6px 12px; background:linear-gradient(135deg,${primary},#0277BD); color:white; border:none; border-radius:6px; font-weight:700; font-size:11px; cursor:pointer; font-family:inherit; margin-left:4px;">➕ Add</button>`;
                    } else if (status === 'draft') {
                        btnAction += `<button data-id="${b.id}" onclick="openBudgetForDepartment(this.dataset.id, 'draft')" style="padding:6px 12px; background:linear-gradient(135deg,${accent},#d97706); color:white; border:none; border-radius:6px; font-weight:700; font-size:11px; cursor:pointer; font-family:inherit; margin-left:4px;">✏️ Edit</button>`;
                    } else if (status === 'submitted' || status === 'approved') {
                        // HAPA NDIPO KITUFE CHA BOOK KINAPASWA KUWA KWA PROCUREMENT
                        btnAction = `
                            <button data-id="${b.id}" onclick="viewBudgetDetailsFromAll(this.dataset.id)" style="padding:6px 12px; background:linear-gradient(135deg,${primary},#0277BD); color:white; border:none; border-radius:6px; font-weight:700; font-size:11px; cursor:pointer; font-family:inherit; border:1.5px solid ${accent};">📋 Breakdown</button>
                            <button data-id="${b.id}" onclick="openBudgetBookForDept(this.dataset.id)" style="padding:6px 12px; background:linear-gradient(135deg,#16a34a,#15803d); color:white; border:none; border-radius:6px; font-weight:700; font-size:11px; cursor:pointer; font-family:inherit; margin-left:4px; box-shadow:0 2px 8px rgba(22,163,74,0.3);">📖 Book</button>
                        `;
                    }
                    const rejectionHtml = (status === 'rejected' && alloc.rejectionReason) ? `
                        <div style="font-size:10px; color:#dc2626; margin-top:4px; background:rgba(220,38,38,0.05); padding:4px 8px; border-radius:4px; border-left:2px solid #dc2626;">
                            <strong>Reason:</strong> ${esc(alloc.rejectionReason)}
                        </div>
                    ` : '';

                    return `
                        <div class="budget-row" style="display:grid; grid-template-columns: 2fr 1fr 1fr 100px 160px; gap:16px; padding:16px 24px; border-bottom:1px solid #f1f5f9; align-items:center; transition:background 0.2s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='white'">
                            
                            <div>
                                <div style="font-weight:900; color:${primary}; font-size:14px; margin-bottom:2px;">${esc(b.title)}</div>
                                <div style="font-size:11px; color:#64748b; display:flex; align-items:center; gap:6px;">
                                    <span>🏢 ${esc(b.department)}</span>
                                    <span>•</span>
                                    <span>👤 ${esc(b.createdBy || '—')}</span>
                                </div>
                                ${rejectionHtml}
                            </div>

                            <div>
                                <div style="font-size:12px; font-weight:700; color:#334155;">${esc(b.period)}</div>
                                <div style="font-size:10px; color:#94a3b8;">📆 ${createdDate}</div>
                            </div>

                            <div>
                                <div style="font-size:14px; font-weight:900; color:${primary}; font-family:'Courier New',monospace;">TSh ${ceiling.toLocaleString()}</div>
                                <div style="font-size:10px; color:#94a3b8; font-weight:600;">${itemCount} ${itemCount === 1 ? 'Item' : 'Items'}</div>
                            </div>

                            <div>
                                <span style="display:inline-flex; align-items:center; gap:4px; padding:4px 10px; border-radius:20px; font-size:10px; font-weight:800; background:${statusInfo.bg}; color:${statusInfo.color}; text-transform:uppercase;">
                                    ${statusInfo.icon} ${statusInfo.label}
                                </span>
                            </div>

                            <div style="text-align:right; display:flex; gap:4px; justify-content:flex-end;">
                                ${btnAction}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>

        <style>
            @media (max-width: 900px) {
                .budget-list-header { display: none !important; }
                .budget-row { 
                    display: flex !important; 
                    flex-direction: column !important; 
                    align-items: flex-start !important; 
                    gap: 10px !important; 
                    padding: 16px !important;
                    border-left: 4px solid ${primary} !important;
                    border-radius: 8px;
                    margin-bottom: 10px;
                    border: 1px solid #e2e8f0;
                    background: white;
                }
                .budget-row > div { width: 100%; text-align: left !important; }
                .budget-row > div:last-child { justify-content: flex-start !important; margin-top: 8px; }
            }
        </style>
    `;
}
// ================================================================
// 🆕 ALL MY BUDGETS (Procurement Version - Green Theme)
// ================================================================
let allMyBudgets = [];
let currentBudgetFilter = { search: '', date: '', status: '' };

// 1. LOAD ALL MY BUDGETS
async function loadAllMyBudgets() {
    const container = document.getElementById('allBudgetsContainer');
    if (!container) return;

    container.innerHTML = `<div style="text-align:center;padding:40px;color:#64748b;">⏳ Loading your budgets...</div>`;

    try {
        const user = Auth.getUser();
        const myDept = user?.department || user?.departmentName;

        if (!myDept) {
            container.innerHTML = `<div style="text-align:center;padding:40px;color:#dc2626;">⚠️ Hauna Department iliyowekwa kwenye profile yako.</div>`;
            return;
        }

        const budgets = await API.getMasterBudgets();
        const list = Array.isArray(budgets) ? budgets : [];

        allMyBudgets = list.filter(b => 
            b.allocations && b.allocations.some(a => a.department === myDept)
        ).map(b => {
            const myAllocation = b.allocations.find(a => a.department === myDept);
            return { ...b, myAllocation, department: myDept };
        });

        allMyBudgets.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        renderBudgetsFilters();
    } catch (err) {
        console.error('loadAllMyBudgets error:', err);
        container.innerHTML = `
            <div style="text-align:center;padding:40px;color:#dc2626;">
                <div style="font-size:40px;margin-bottom:10px;">❌</div>
                <div style="font-weight:800;">Imeshindwa Kupakia Budgets</div>
                <div style="font-size:12px;color:#64748b;margin-top:8px;">${err.message}</div>
                <button onclick="loadAllMyBudgets()" style="margin-top:16px;padding:10px 20px;background:#01579B;color:white;border:none;border-radius:8px;cursor:pointer;">🔄 Jaribu Tena</button>
            </div>`;
    }
}

// 2. RENDER STATS
function renderBudgetsStats() {
    const statsContainer = document.getElementById('budgetsStatsGrid');
    if (!statsContainer) return;

    const total = allMyBudgets.length;
    const pending = allMyBudgets.filter(b => 
        b.myAllocation?.status === 'pending-department' || 
        b.myAllocation?.status === 'pending'
    ).length;
    const submitted = allMyBudgets.filter(b => 
        b.myAllocation?.status === 'submitted' || 
        b.myAllocation?.status === 'approved'
    ).length;
    const rejected = allMyBudgets.filter(b => 
        b.myAllocation?.status === 'rejected'
    ).length;

    const totalValue = allMyBudgets.reduce((sum, b) => 
        sum + Number(b.myAllocation?.ceilingAmount || 0), 0
    );

    statsContainer.innerHTML = `
        <div style="background:white; border-radius:14px; padding:18px 20px; border-left:4px solid #01579B; border:1px solid #e2e8f0;">
            <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:4px;">📊 Total</div>
            <div style="font-size:24px; font-weight:900; color:#01579B; font-family:'Courier New',monospace;">${total}</div>
            <div style="font-size:10px; color:#94a3b8; margin-top:2px;">TSh ${totalValue.toLocaleString()}</div>
        </div>
        <div style="background:white; border-radius:14px; padding:18px 20px; border-left:4px solid #f59e0b; border:1px solid #e2e8f0;">
            <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:4px;">⏳ Pending</div>
            <div style="font-size:24px; font-weight:900; color:#f59e0b; font-family:'Courier New',monospace;">${pending}</div>
            <div style="font-size:10px; color:#94a3b8; margin-top:2px;">Awaiting</div>
        </div>
        <div style="background:white; border-radius:14px; padding:18px 20px; border-left:4px solid #16a34a; border:1px solid #e2e8f0;">
            <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:4px;">✅ Approved</div>
            <div style="font-size:24px; font-weight:900; color:#16a34a; font-family:'Courier New',monospace;">${submitted}</div>
            <div style="font-size:10px; color:#94a3b8; margin-top:2px;">Approved</div>
        </div>
        <div style="background:white; border-radius:14px; padding:18px 20px; border-left:4px solid #dc2626; border:1px solid #e2e8f0;">
            <div style="font-size:10px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px; margin-bottom:4px;">❌ Rejected</div>
            <div style="font-size:24px; font-weight:900; color:#dc2626; font-family:'Courier New',monospace;">${rejected}</div>
            <div style="font-size:10px; color:#94a3b8; margin-top:2px;">Rejected</div>
        </div>
    `;
}

// 3. RENDER FILTERS & LAYOUT
function renderBudgetsFilters() {
    const container = document.getElementById('allBudgetsContainer');
    if (!container) return;

    const primary = '#01579B';
    const accent = '#f59e0b';

    container.innerHTML = `
        <div id="budgetsStatsGrid" style="display:grid; grid-template-columns:repeat(4,1fr); gap:12px; margin-bottom:20px;"></div>
        <div style="background:white; border-radius:12px; padding:16px 20px; border:1px solid #e2e8f0; margin-bottom:20px; display:flex; gap:12px; flex-wrap:wrap; align-items:center;">
            <input type="text" id="budgetSearchInput" placeholder="🔍 Search budget..." oninput="filterBudgets()" style="flex:1; min-width:200px; padding:10px 14px; border:1.5px solid #e2e8f0; border-radius:8px; font-size:13px; font-family:inherit; outline:none;">
            <div style="position:relative; display:flex; align-items:center;">
                <input type="date" id="budgetDateFilter" onchange="filterBudgets()" style="padding:10px 14px; border:1.5px solid #e2e8f0; border-radius:8px; font-size:13px; font-family:inherit; background:white; outline:none; cursor:pointer; color:#334155; font-weight:600;">
                <button onclick="clearDateFilter()" id="clearDateBtn" style="display:none; position:absolute; right:8px; background:#f1f5f9; border:none; width:22px; height:22px; border-radius:50%; cursor:pointer; color:#64748b; font-size:12px; font-weight:800;" title="Clear Date">✕</button>
            </div>
            <select id="budgetStatusFilter" onchange="filterBudgets()" style="padding:10px 14px; border:1.5px solid #e2e8f0; border-radius:8px; font-size:13px; font-family:inherit; background:white; outline:none; cursor:pointer;">
                <option value="">🚦 All Status</option>
                <option value="pending">⏳ Pending</option>
                <option value="submitted">✅ Submitted</option>
                <option value="approved">🟢 Approved</option>
                <option value="rejected">❌ Rejected</option>
            </select>
            <button onclick="resetBudgetsFilters()" style="padding:10px 18px; background:rgba(239,68,68,0.1); color:#dc2626; border:1px solid rgba(239,68,68,0.2); border-radius:8px; font-weight:700; font-size:12px; cursor:pointer; font-family:inherit;">🔄 Reset</button>
        </div>
        <div id="budgetsListContainer"></div>
    `;

    renderBudgetsStats();
    renderBudgetsList();
}

// 4. RENDER BUDGETS LIST
function renderBudgetsList() {
    const container = document.getElementById('budgetsListContainer');
    if (!container) return;

    let filtered = [...allMyBudgets];

    if (currentBudgetFilter.search) {
        const s = currentBudgetFilter.search;
        filtered = filtered.filter(b =>
            (b.title || '').toLowerCase().includes(s) ||
            (b.period || '').toLowerCase().includes(s) ||
            (b.createdBy || '').toLowerCase().includes(s)
        );
    }

    if (currentBudgetFilter.date) {
        const selectedDate = new Date(currentBudgetFilter.date);
        const selectedYearMonth = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}`;
        filtered = filtered.filter(b => {
            if (!b.createdAt) return false;
            const bDate = new Date(b.createdAt);
            const bYearMonth = `${bDate.getFullYear()}-${String(bDate.getMonth() + 1).padStart(2, '0')}`;
            return bYearMonth === selectedYearMonth;
        });
    }

    if (currentBudgetFilter.status) {
        filtered = filtered.filter(b => {
            const s = b.myAllocation?.status || 'pending';
            if (currentBudgetFilter.status === 'pending') return s === 'pending-department' || s === 'pending';
            if (currentBudgetFilter.status === 'submitted') return s === 'submitted';
            if (currentBudgetFilter.status === 'approved') return s === 'approved';
            if (currentBudgetFilter.status === 'rejected') return s === 'rejected';
            return true;
        });
    }

    if (filtered.length === 0) {
        container.innerHTML = `
            <div style="text-align:center;padding:60px 20px;background:white;border-radius:14px;border:1px solid #e2e8f0;">
                <div style="font-size:56px;margin-bottom:14px;opacity:0.5;">📭</div>
                <div style="font-size:17px;font-weight:800;color:#334155;margin-bottom:6px;">No Budgets Found</div>
                <div style="font-size:13px;color:#64748b;">${allMyBudgets.length === 0 ? 'No budgets yet. Wait for Manager allocation.' : 'Try adjusting your filters.'}</div>
            </div>`;
        return;
    }

    const primary = '#01579B'; // Rangi ya Procurement
    const accent = '#f59e0b';

    container.innerHTML = `
        <div style="background:white; border-radius:14px; border:1px solid #e2e8f0; overflow:hidden; box-shadow:0 4px 20px rgba(0,0,0,0.03);">
            
            <div class="budget-list-header" style="display:grid; grid-template-columns: 2fr 1fr 1fr 100px 160px; gap:16px; padding:16px 24px; background:#f8fafc; border-bottom:2px solid #e2e8f0; font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:1px;">
                <div>Budget Details</div>
                <div>Period</div>
                <div>Ceiling Amount</div>
                <div>Status</div>
                <div style="text-align:right;">Actions</div>
            </div>

            <div id="budgetListBody">
                ${filtered.map(b => {
                    const alloc = b.myAllocation || {};
                    const status = alloc.status || 'pending';
                    const ceiling = Number(alloc.ceilingAmount || 0);
                    const itemCount = (alloc.items || []).length;
                    const createdDate = b.createdAt ? new Date(b.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

                    const statusInfo = {
                        'pending': { icon: '⏳', label: 'Pending', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
                        'pending-department': { icon: '⏳', label: 'Pending', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
                        'draft': { icon: '📝', label: 'Draft', color: '#64748b', bg: 'rgba(100,116,139,0.1)' },
                        'submitted': { icon: '✅', label: 'Submitted', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
                        'approved': { icon: '🟢', label: 'Approved', color: '#16a34a', bg: 'rgba(22,163,74,0.1)' },
                        'rejected': { icon: '❌', label: 'Rejected', color: '#dc2626', bg: 'rgba(239,68,68,0.1)' }
                    }[status] || { icon: '❓', label: status, color: '#64748b', bg: 'rgba(100,116,139,0.1)' };

                    // --- ACTION BUTTONS ---
                    let btnAction = `
                        <button data-id="${b.id}" onclick="viewBudgetDetailsFromAll(this.dataset.id)" style="padding:6px 12px; background:white; color:${primary}; border:1.5px solid ${primary}; border-radius:6px; font-weight:700; font-size:11px; cursor:pointer; font-family:inherit;">
                            👁 View
                        </button>`;
                    
                    if (status === 'pending' || status === 'pending-department') {
                        btnAction += `
                            <button data-id="${b.id}" data-status="${status}" onclick="openBudgetForDepartment(this.dataset.id, this.dataset.status)" style="padding:6px 12px; background:linear-gradient(135deg,${primary},#0277BD); color:white; border:none; border-radius:6px; font-weight:700; font-size:11px; cursor:pointer; font-family:inherit; margin-left:4px;">
                                ➕ Add
                            </button>`;
                    } else if (status === 'draft') {
                        btnAction += `
                            <button data-id="${b.id}" onclick="openBudgetForDepartment(this.dataset.id, 'draft')" style="padding:6px 12px; background:linear-gradient(135deg,${accent},#d97706); color:white; border:none; border-radius:6px; font-weight:700; font-size:11px; cursor:pointer; font-family:inherit; margin-left:4px;">
                                ✏️ Edit
                            </button>`;
                    } else if (status === 'submitted' || status === 'approved') {
                        // KITUFE CHA BOOK KINAONEKANA HAPA
                        btnAction = `
                            <button data-id="${b.id}" onclick="viewBudgetDetailsFromAll(this.dataset.id)" style="padding:6px 12px; background:linear-gradient(135deg,${primary},#0277BD); color:white; border:none; border-radius:6px; font-weight:700; font-size:11px; cursor:pointer; font-family:inherit; border:1.5px solid ${accent};">
                                📋 Breakdown
                            </button>
                            <button data-id="${b.id}" onclick="openBudgetBookForDept(this.dataset.id)" style="padding:6px 12px; background:linear-gradient(135deg,#16a34a,#15803d); color:white; border:none; border-radius:6px; font-weight:700; font-size:11px; cursor:pointer; font-family:inherit; margin-left:4px; box-shadow:0 2px 8px rgba(22,163,74,0.3);">
                                📖 Book
                            </button>`;
                    }

                    const rejectionHtml = (status === 'rejected' && alloc.rejectionReason) ? `
                        <div style="font-size:10px; color:#dc2626; margin-top:4px; background:rgba(220,38,38,0.05); padding:4px 8px; border-radius:4px; border-left:2px solid #dc2626;">
                            <strong>Reason:</strong> ${esc(alloc.rejectionReason)}
                        </div>
                    ` : '';

                    return `
                        <div class="budget-row" style="display:grid; grid-template-columns: 2fr 1fr 1fr 100px 160px; gap:16px; padding:16px 24px; border-bottom:1px solid #f1f5f9; align-items:center; transition:background 0.2s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='white'">
                            <div>
                                <div style="font-weight:900; color:${primary}; font-size:14px; margin-bottom:2px;">${esc(b.title)}</div>
                                <div style="font-size:11px; color:#64748b; display:flex; align-items:center; gap:6px;">
                                    <span>🏢 ${esc(b.department)}</span>
                                    <span>•</span>
                                    <span>👤 ${esc(b.createdBy || '—')}</span>
                                </div>
                                ${rejectionHtml}
                            </div>
                            <div>
                                <div style="font-size:12px; font-weight:700; color:#334155;">${esc(b.period)}</div>
                                <div style="font-size:10px; color:#94a3b8;">📆 ${createdDate}</div>
                            </div>
                            <div>
                                <div style="font-size:14px; font-weight:900; color:${primary}; font-family:'Courier New',monospace;">TSh ${ceiling.toLocaleString()}</div>
                                <div style="font-size:10px; color:#94a3b8; font-weight:600;">${itemCount} ${itemCount === 1 ? 'Item' : 'Items'}</div>
                            </div>
                            <div>
                                <span style="display:inline-flex; align-items:center; gap:4px; padding:4px 10px; border-radius:20px; font-size:10px; font-weight:800; background:${statusInfo.bg}; color:${statusInfo.color}; text-transform:uppercase;">
                                    ${statusInfo.icon} ${statusInfo.label}
                                </span>
                            </div>
                            <div style="text-align:right; display:flex; gap:4px; justify-content:flex-end;">
                                ${btnAction}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
        <style>
            @media (max-width: 900px) {
                .budget-list-header { display: none !important; }
                .budget-row { 
                    display: flex !important; 
                    flex-direction: column !important; 
                    align-items: flex-start !important; 
                    gap: 10px !important; 
                    padding: 16px !important;
                    border-left: 4px solid ${primary} !important;
                    border-radius: 8px;
                    margin-bottom: 10px;
                    border: 1px solid #e2e8f0;
                    background: white;
                }
                .budget-row > div { width: 100%; text-align: left !important; }
                .budget-row > div:last-child { justify-content: flex-start !important; margin-top: 8px; }
            }
        </style>
    `;
}
// 5. FILTERS & UTILS
function filterBudgets() {
    currentBudgetFilter.search = (document.getElementById('budgetSearchInput')?.value || '').toLowerCase().trim();
    const dateVal = document.getElementById('budgetDateFilter')?.value || '';
    currentBudgetFilter.date = dateVal; 
    currentBudgetFilter.status = document.getElementById('budgetStatusFilter')?.value || '';
    
    const clearBtn = document.getElementById('clearDateBtn');
    if(clearBtn) clearBtn.style.display = dateVal ? 'block' : 'none';

    renderBudgetsList();
}
function clearDateFilter() {
    const dateInput = document.getElementById('budgetDateFilter');
    if (dateInput) dateInput.value = '';
    filterBudgets();
}

function resetBudgetsFilters() {
    if(document.getElementById('budgetSearchInput')) document.getElementById('budgetSearchInput').value = '';
    if(document.getElementById('budgetDateFilter')) document.getElementById('budgetDateFilter').value = '';
    if(document.getElementById('budgetStatusFilter')) document.getElementById('budgetStatusFilter').value = '';
    
    const clearBtn = document.getElementById('clearDateBtn');
    if(clearBtn) clearBtn.style.display = 'none';
    
    filterBudgets();
    showToast('🔄 Filters reset', 'info');
}

// 6. ENTRY POINT
function loadAllBudgetsPage() {
    renderBudgetsFilters();
    setTimeout(() => {
        loadAllMyBudgets();
    }, 100);
}

// 7. OPEN BUDGET & VIEW DETAILS
async function openBudgetForDepartment(budgetId, status) {
    try {
        const b = await API.getMasterBudgetById(budgetId);
        if (!b) { showToast('❌ Budget not found', 'error'); return; }

        const user = Auth.getUser();
        const myDept = user?.department || user?.departmentName;
        const myAllocation = b.allocations.find(a => a.department === myDept);

        if (!myAllocation) {
            showToast('❌ You have no allocation in this budget', 'error');
            return;
        }

        currentDeptBudget = { ...b, myAllocation };
        openBudgetBreakdownPage();
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    }
}

async function viewBudgetDetailsFromAll(budgetId) {
    try {
        const b = await API.getMasterBudgetById(budgetId);
        if (!b) return;

        const user = Auth.getUser();
        const myDept = user?.department || user?.departmentName;
        const myAllocation = b.allocations.find(a => a.department === myDept);

        if (!myAllocation) {
            showToast('❌ You have no allocation in this budget', 'error');
            return;
        }

        currentDeptBudget = { ...b, myAllocation };
        viewSubmittedBreakdown(); // Hii function inatakiwa iwepo kwenye procurement.js
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    }
}
// ================================================================
// 🆕 BUDGET BOOK (Procurement Version - Green Theme)
// ================================================================
async function openMyDeptBudgetBook(budgetData = null) {
    const b = budgetData || currentDeptBudget;

    if (!b || !b.myAllocation) {
        showToast('⚠ No budget data available to generate book', 'error');
        return;
    }

    const alloc = b.myAllocation;
    
    // Hesabu jumla ya matumizi
    let totalItemsCost = 0;
    if (alloc.items && alloc.items.length > 0) {
        totalItemsCost = alloc.items.reduce((sum, item) => sum + Number(item.totalCost || 0), 0);
    }

    // Panga vitu kwa Makundi ya Shughuli (Group by ActivityName)
    const groupedActivities = {};
    (alloc.items || []).forEach(item => {
        const actName = item.activityName || 'General Activity';
        if (!groupedActivities[actName]) {
            groupedActivities[actName] = {
                items: [],
                total: 0
            };
        }
        groupedActivities[actName].items.push(item);
        groupedActivities[actName].total += Number(item.totalCost || 0);
    });

    // Tengeneza HTML ya Makundi (Cards)
    let activitiesHtml = '';
    let activityIndex = 1;

    Object.keys(groupedActivities).forEach(actName => {
        const group = groupedActivities[actName];
        
        const itemsRows = group.items.map((item, idx) => `
            <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding:10px 14px; font-size:12px; color:#64748b; text-align:center; width:40px;">${idx + 1}</td>
                <td style="padding:10px 14px; font-size:13px; color:#0f172a; font-weight:500;">
                    ${esc(item.itemName)}
                </td>
                <td style="padding:10px 14px; font-size:12px; color:#475569; text-align:center; width:100px;">${item.quantity} ${item.unit}</td>
                <td style="padding:10px 14px; font-size:12px; color:#475569; text-align:right; width:120px;">TSh ${Number(item.unitPrice).toLocaleString()}</td>
                <td style="padding:10px 14px; font-size:13px; color:#0f172a; font-weight:700; text-align:right; width:130px;">TSh ${Number(item.totalCost).toLocaleString()}</td>
            </tr>
        `).join('');

        activitiesHtml += `
            <div style="margin-bottom:25px; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden; page-break-inside:avoid; box-shadow: 0 2px 8px rgba(0,0,0,0.02);">
                <div style="background:#f8fafc; padding:14px 18px; border-bottom:2px solid #0f172a; display:flex; justify-content:space-between; align-items:center;">
                    <div style="display:flex; align-items:center; gap:10px;">
                        <span style="background:#01579B; color:white; width:24px; height:24px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:bold;">${activityIndex++}</span>
                        <strong style="font-size:14px; color:#0f172a; text-transform:uppercase; letter-spacing:0.5px;">${esc(actName)}</strong>
                    </div>
                    <div style="font-size:13px; font-weight:800; color:#16a34a; background:rgba(22,163,74,0.1); padding:4px 10px; border-radius:6px;">
                        TSh ${group.total.toLocaleString()}
                    </div>
                </div>
                
                <table style="width:100%; border-collapse:collapse;">
                    <thead style="background:#ffffff; border-bottom:1px solid #e2e8f0;">
                        <tr>
                            <th style="padding:8px 14px; text-align:center; font-size:10px; color:#94a3b8; font-weight:800; text-transform:uppercase;">#</th>
                            <th class="lang-sw" style="padding:8px 14px; text-align:left; font-size:10px; color:#94a3b8; font-weight:800; text-transform:uppercase;">Kitu / Maelezo</th>
                            <th class="lang-en" style="display:none; padding:8px 14px; text-align:left; font-size:10px; color:#94a3b8; font-weight:800; text-transform:uppercase;">Item / Description</th>
                            <th class="lang-sw" style="padding:8px 14px; text-align:center; font-size:10px; color:#94a3b8; font-weight:800; text-transform:uppercase;">Idadi</th>
                            <th class="lang-en" style="display:none; padding:8px 14px; text-align:center; font-size:10px; color:#94a3b8; font-weight:800; text-transform:uppercase;">Qty</th>
                            <th class="lang-sw" style="padding:8px 14px; text-align:right; font-size:10px; color:#94a3b8; font-weight:800; text-transform:uppercase;">Bei</th>
                            <th class="lang-en" style="display:none; padding:8px 14px; text-align:right; font-size:10px; color:#94a3b8; font-weight:800; text-transform:uppercase;">Unit Price</th>
                            <th class="lang-sw" style="padding:8px 14px; text-align:right; font-size:10px; color:#94a3b8; font-weight:800; text-transform:uppercase;">Jumla</th>
                            <th class="lang-en" style="display:none; padding:8px 14px; text-align:right; font-size:10px; color:#94a3b8; font-weight:800; text-transform:uppercase;">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsRows}
                    </tbody>
                </table>
            </div>
        `;
    });

    let modal = document.getElementById('myBudgetBookModal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'myBudgetBookModal';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.85); z-index:60000; display:flex; align-items:flex-start; justify-content:center; padding:20px; overflow-y:auto;';
    
    modal.innerHTML = `
        <div style="background:white; border-radius:12px; max-width:1000px; width:100%; box-shadow:0 20px 50px rgba(0,0,0,0.5); position:relative; margin: 20px auto; overflow:hidden;">
            
            <div class="no-print" style="background:#1e293b; padding:16px 24px; display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #cbd5e1;">
                <div style="color:white; font-size:14px; font-weight:600;">📄 Preview Mode</div>
                <div style="display:flex; gap:12px; align-items:center;">
                    
                    <div style="display:flex; background:#334155; border-radius:8px; padding:4px; margin-right:16px;">
                        <button id="btnLangSw" onclick="toggleBookLanguage('sw')" style="padding:8px 16px; border:none; border-radius:6px; font-weight:800; font-size:12px; cursor:pointer; background:#0f172a; color:white; transition:0.2s;">🇹🇿 Kiswahili</button>
                        <button id="btnLangEn" onclick="toggleBookLanguage('en')" style="padding:8px 16px; border:none; border-radius:6px; font-weight:800; font-size:12px; cursor:pointer; background:transparent; color:#94a3b8; transition:0.2s;">🇬🇧 English</button>
                    </div>

                    <button onclick="printBudgetBook()" style="padding:10px 20px; background:#16a34a; color:white; border:none; border-radius:8px; font-weight:700; cursor:pointer; display:flex; align-items:center; gap:6px; box-shadow:0 4px 12px rgba(22,163,74,0.3);">
                        🖨️ Print / Save as PDF
                    </button>
                    <button onclick="document.getElementById('myBudgetBookModal').remove()" style="padding:10px 20px; background:#ef4444; color:white; border:none; border-radius:8px; font-weight:700; cursor:pointer;">
                        ✕ Close
                    </button>
                </div>
            </div>

            <div id="budgetBookPrintArea" style="padding:50px 60px; background:white;">
                
                <div style="text-align:center; border-bottom:4px double #0f172a; padding-bottom:25px; margin-bottom:30px;">
                    <img src="assets/makdc-logo.jpg" alt="Logo" style="height:90px; margin-bottom:15px;">
                    <h1 style="font-size:26px; font-weight:900; color:#0f172a; margin:0; font-family: 'Times New Roman', serif; letter-spacing:1px;">MAK DC INVESTMENT COMPANY LTD</h1>
                    <h2 class="lang-sw" style="font-size:18px; font-weight:700; color:#334155; margin:10px 0 5px 0; text-transform:uppercase; letter-spacing:2px;">KITABU RASMI CHA BAJETI YA IDARA</h2>
                    <h2 class="lang-en" style="display:none; font-size:18px; font-weight:700; color:#334155; margin:10px 0 5px 0; text-transform:uppercase; letter-spacing:2px;">OFFICIAL DEPARTMENTAL BUDGET BOOK</h2>
                    
                    <div style="font-size:14px; margin-top:15px; color:#475569; font-weight:600;">
                        <span class="lang-sw">Idara:</span><span class="lang-en" style="display:none;">Department:</span>
                        <span style="color:#0f172a;">${esc(alloc.department)}</span>
                        &nbsp;|&nbsp; 
                        <span class="lang-sw">Kipindi:</span><span class="lang-en" style="display:none;">Period:</span>
                        <span style="color:#0f172a;">${esc(b.period)}</span>
                        &nbsp;|&nbsp; 
                        <span class="lang-sw">Mwaka:</span><span class="lang-en" style="display:none;">Year:</span>
                        <span style="color:#0f172a;">${b.year || '—'}</span>
                    </div>
                </div>

                <div style="margin-bottom:35px; background:#f8fafc; padding:30px; border-radius:10px; border-left:6px solid #0f172a; box-shadow:0 4px 15px rgba(0,0,0,0.02); page-break-inside:avoid;">
                    
                    <div class="lang-sw">
                        <h3 style="font-size:16px; font-weight:900; color:#0f172a; margin-bottom:15px; text-transform:uppercase; letter-spacing:1px;">Muhtasari wa Bajeti</h3>
                        <p style="font-size:14px; line-height:1.8; margin-bottom:15px; text-align:justify; color:#334155;">
                            Hiki ni Kitabu Rasmi cha Bajeti kwa ajili ya idara ya <strong>${esc(alloc.department)}</strong> kwa kipindi cha <strong>${esc(b.period)}</strong>. Kitabu hiki kinaeleza kwa kina jinsi kiasi cha <strong>TSh ${Number(alloc.ceilingAmount).toLocaleString()}</strong> kilichotengwa na Menejimenti kwa ajili ya idara hii kimetumika. 
                        </p>
                        <p style="font-size:14px; line-height:1.8; margin-bottom:15px; text-align:justify; color:#334155;">
                            Bajeti hii imeandaliwa kwa kuzingatia mahitaji halisi ya uendeshaji wa idara ili kuhakikisha kuwa malengo ya kimkakati yanafikiwa kwa wakati. Jumla ya matumizi yaliyopendekezwa na kupitishwa ni <strong>TSh ${totalItemsCost.toLocaleString()}</strong>. Kiasi hiki kimetumika katika shughuli mbalimbali muhimu zikiwemo safari za kikazi, ununuzi wa vifaa vya ofisi, na uendeshaji wa jumla. 
                        </p>
                        <p style="font-size:14px; line-height:1.8; text-align:justify; color:#334155;">
                            Tunatarajia kuwa utekelezaji wa bajeti hii utaleta tija na kuongeza ufanisi katika utendaji kazi wa kila siku. Hati hii imesainiwa na kupelekwa kwa Ofisi ya Mkurugenzi Mtendaji (CEO) kwa ajili ya uhakiki wa mwisho na matumizi.
                        </p>
                    </div>

                    <div class="lang-en" style="display:none;">
                        <h3 style="font-size:16px; font-weight:900; color:#0f172a; margin-bottom:15px; text-transform:uppercase; letter-spacing:1px;">Executive Summary</h3>
                        <p style="font-size:14px; line-height:1.8; margin-bottom:15px; text-align:justify; color:#334155;">
                            This document serves as the Official Budget Book for the <strong>${esc(alloc.department)}</strong> for the period of <strong>${esc(b.period)}</strong>. It provides a detailed breakdown of how the allocated ceiling of <strong>TSh ${Number(alloc.ceilingAmount).toLocaleString()}</strong> is being utilized to support the department's operational needs.
                        </p>
                        <p style="font-size:14px; line-height:1.8; margin-bottom:15px; text-align:justify; color:#334155;">
                            The budget has been carefully prepared to align with the strategic goals of the company. The total proposed and approved expenditure amounts to <strong>TSh ${totalItemsCost.toLocaleString()}</strong>. These funds are allocated to essential activities including field operations, procurement of necessary office supplies, and general administrative operations.
                        </p>
                        <p style="font-size:14px; line-height:1.8; text-align:justify; color:#334155;">
                            We anticipate that the execution of this budget will significantly improve efficiency and productivity within the department. This document is hereby submitted for final review and utilization by the Office of the Chief Executive Officer (CEO).
                        </p>
                    </div>
                </div>

                <div class="lang-sw">
                    <h3 style="font-size:16px; font-weight:900; color:#0f172a; margin-bottom:20px; border-bottom:2px solid #cbd5e1; padding-bottom:8px; text-transform:uppercase; letter-spacing:1px;">Mgawanyo wa Kina wa Matumizi</h3>
                </div>
                <div class="lang-en" style="display:none;">
                    <h3 style="font-size:16px; font-weight:900; color:#0f172a; margin-bottom:20px; border-bottom:2px solid #cbd5e1; padding-bottom:8px; text-transform:uppercase; letter-spacing:1px;">Detailed Breakdown of Expenses</h3>
                </div>
                
                ${activitiesHtml || '<p style="text-align:center; color:#64748b; padding:20px;">Hakuna data ya matumizi.</p>'}

                <div style="margin-top:20px; background:#01579B; border-radius:10px; padding:20px 30px; display:flex; justify-content:space-between; align-items:center; page-break-inside:avoid;">
                    <div>
                        <div class="lang-sw" style="font-size:12px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:1px;">Jumla Kuu ya Matumizi Yote</div>
                        <div class="lang-en" style="display:none; font-size:12px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:1px;">Overall Grand Total</div>
                    </div>
                    <div style="font-size:28px; font-weight:900; color:#2ecc71; font-family:'Courier New', monospace;">
                        TSh ${totalItemsCost.toLocaleString()}
                    </div>
                </div>

                <div style="display:flex; justify-content:space-between; margin-top:80px; page-break-inside:avoid;">
                    <div style="text-align:center; width:250px;">
                        <div class="lang-sw" style="font-size:12px; font-weight:bold; color:#475569; margin-bottom:50px;">Imeandaliwa Na:</div>
                        <div class="lang-en" style="display:none; font-size:12px; font-weight:bold; color:#475569; margin-bottom:50px;">Prepared By:</div>
                        <div style="border-bottom:2px solid #000; height:30px;"></div>
                        <div style="font-size:13px; font-weight:bold; margin-top:10px;">${esc(b.createdBy || 'Manager')}</div>
                        <div class="lang-sw" style="font-size:11px; color:#64748b;">(Meneja)</div>
                        <div class="lang-en" style="display:none; font-size:11px; color:#64748b;">(Manager)</div>
                    </div>
                    <div style="text-align:center; width:250px;">
                        <div class="lang-sw" style="font-size:12px; font-weight:bold; color:#475569; margin-bottom:50px;">Imeidhinishwa Na:</div>
                        <div class="lang-en" style="display:none; font-size:12px; font-weight:bold; color:#475569; margin-bottom:50px;">Approved By:</div>
                        <div style="border-bottom:2px solid #000; height:30px;"></div>
                        <div style="font-size:13px; font-weight:bold; margin-top:10px;">CEO</div>
                        <div class="lang-sw" style="font-size:11px; color:#64748b;">(Mkurugenzi Mtendaji)</div>
                        <div class="lang-en" style="display:none; font-size:11px; color:#64748b;">(Chief Executive Officer)</div>
                    </div>
                </div>

                <div style="text-align:center; margin-top:60px; font-size:10px; color:#94a3b8; border-top:1px solid #e2e8f0; padding-top:15px;">
                    <span class="lang-sw">Hati hii imetengenezwa na mfumo wa kompyuta. Ilizalishwa tarehe ${new Date().toLocaleString()}.</span>
                    <span class="lang-en" style="display:none;">This is a computer-generated document. Generated on ${new Date().toLocaleString()}.</span>
                    <br>MAK DC Investment Company LTD &copy; ${new Date().getFullYear()}
                </div>

            </div>
        </div>
    `;

    document.body.appendChild(modal);
    window.currentBookLang = 'sw';
}

function toggleBookLanguage(lang) {
    window.currentBookLang = lang;
    
    const swElements = document.querySelectorAll('#myBudgetBookModal .lang-sw');
    const enElements = document.querySelectorAll('#myBudgetBookModal .lang-en');
    
    const btnSw = document.getElementById('btnLangSw');
    const btnEn = document.getElementById('btnLangEn');

    if (lang === 'sw') {
        swElements.forEach(el => {
            el.style.display = (el.tagName === 'TD' || el.tagName === 'TH') ? 'table-cell' : (el.tagName === 'TR' ? 'table-row' : 'block');
        });
        enElements.forEach(el => el.style.display = 'none');
        
        if(btnSw) { btnSw.style.background = '#0f172a'; btnSw.style.color = 'white'; }
        if(btnEn) { btnEn.style.background = 'transparent'; btnEn.style.color = '#94a3b8'; }
    } else {
        swElements.forEach(el => el.style.display = 'none');
        enElements.forEach(el => {
            el.style.display = (el.tagName === 'TD' || el.tagName === 'TH') ? 'table-cell' : (el.tagName === 'TR' ? 'table-row' : 'block');
        });
        
        if(btnEn) { btnEn.style.background = '#0f172a'; btnEn.style.color = 'white'; }
        if(btnSw) { btnSw.style.background = 'transparent'; btnSw.style.color = '#94a3b8'; }
    }
}

function printBudgetBook() {
    const printContents = document.getElementById('budgetBookPrintArea').innerHTML;
    const lang = window.currentBookLang || 'sw';

    const printWindow = window.open('', '_blank', 'width=900,height=800');
    
    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Budget Book - MAK DC</title>
            <style>
                @page { size: A4 portrait; margin: 15mm; }
                body { font-family: 'Inter', Arial, sans-serif; color: #0f172a; background: white; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                .no-print, button, .action-bar { display: none !important; }
                .lang-sw { display: ${lang === 'sw' ? 'block' : 'none'} !important; }
                .lang-en { display: ${lang === 'en' ? 'block' : 'none'} !important; }
                td.lang-sw, th.lang-sw { display: ${lang === 'sw' ? 'table-cell' : 'none'} !important; }
                td.lang-en, th.lang-en { display: ${lang === 'en' ? 'table-cell' : 'none'} !important; }
                .activity-card { page-break-inside: avoid; margin-bottom: 20px !important; }
                table { width: 100% !important; max-width: 100% !important; border-collapse: collapse !important; }
                img { max-width: 100%; height: auto; }
            </style>
        </head>
        <body>
            ${printContents}
        </body>
        </html>
    `);

    setTimeout(() => {
        printWindow.document.close();
        printWindow.focus();
        printWindow.print();
    }, 500);
}

async function openBudgetBookForDept(budgetId) {
    try {
        const budget = await API.getMasterBudgetById(budgetId);
        if (!budget) {
            showToast('⚠ Budget not found', 'error');
            return;
        }

        const user = Auth.getUser();
        const myDept = user?.department || user?.departmentName;
        const myAllocation = budget.allocations.find(a => a.department === myDept);

        if (!myAllocation) {
            showToast('❌ You have no allocation in this budget', 'error');
            return;
        }

        const tempBudgetData = { ...budget, myAllocation };
        await openMyDeptBudgetBook(tempBudgetData);

    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    }
}// ================================================================
// 🆕 PROCUREMENT KPI DASHBOARD
// 🎨 RANGI: #01579B (Dark Green) + #f59e0b (Gold)
// ================================================================
let isLoadingProcurementKpis = false;
let allProcurementKpisData = [];
let currentUpdateProcurementKpiId = null;
let currentProcurementKpiData = null;

// ===== LOAD KPIs =====
async function loadProcurementKpis() {
    const container = document.getElementById('procurementKpiContainer');
    const periodLabel = document.getElementById('procurementKpiPeriodLabel');
    if (!container) return;

    if (isLoadingProcurementKpis) return;
    isLoadingProcurementKpis = true;

    // Jaza miezi kama bado
    const periodSelect = document.getElementById('filterProcurementKpiPeriod');
    if (periodSelect && periodSelect.options.length === 0) {
        populateProcurementKpiPeriodSelector();
    }

    const selectedPeriod = periodSelect?.value;
    const now = new Date();
    const currentPeriod = selectedPeriod || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    container.innerHTML = `
        <div style="text-align: center; padding: 50px; color: #64748b;">
            <div style="font-size: 40px; margin-bottom: 10px; opacity: 0.5;">⏳</div>
            <div style="font-weight: 700;">Loading targets for ${currentPeriod}...</div>
        </div>`;

    try {
        const user = Auth.getUser();
        const empId = user.userId || user.id;
        
        if (!empId) throw new Error("User ID not found in session.");

        const kpis = await API.getEmployeeKpis({ 
            employeeId: Number(empId), 
            period: currentPeriod,
            status: 'released'
        });

        let rawData = kpis || [];

        // Kichujio cha Usalama (Frontend Filter)
        const myFullName = (user.fullName || '').toLowerCase().trim();
        allProcurementKpisData = rawData.filter(kpi => {
            if (kpi.employeeName) {
                return kpi.employeeName.toLowerCase().trim() === myFullName;
            }
            if (kpi.employeeId) {
                return String(kpi.employeeId) === String(empId);
            }
            return true;
        });

        if (allProcurementKpisData.length === 0) {
            periodLabel.textContent = 'No Targets';
            container.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #64748b;">
                    <div style="font-size: 40px; margin-bottom: 10px;">🎯</div>
                    <div style="font-size: 16px; font-weight: 800; color: #475569;">No Targets Assigned</div>
                    <div style="font-size: 13px; color: #64748b; margin-top: 4px;">CEO has not assigned any KPIs for <strong>${currentPeriod}</strong>.</div>
                </div>
            `;
            return;
        }

        periodLabel.textContent = allProcurementKpisData[0].periodLabel || currentPeriod;
        renderProcurementKpiTable(allProcurementKpisData);

    } catch (err) {
        console.error("KPI Load Error:", err);
        container.innerHTML = `<div style="text-align: center; padding: 40px; color: #dc2626;">❌ Failed to load KPIs: ${err.message}</div>`;
    } finally {
        isLoadingProcurementKpis = false; 
    }
}

// ===== RENDER TABLE =====
function renderProcurementKpiTable(kpis) {
    const container = document.getElementById('procurementKpiContainer');
    if (!container) return;

    if (kpis.length === 0) {
        container.innerHTML = `<div style="text-align: center; padding: 40px; color: #64748b;">No targets match your search.</div>`;
        return;
    }

    // 🎨 RANGI ZA PROCUREMENT
    const PRIMARY = '#01579B';
    const ACCENT = '#f59e0b';

    let rowsHtml = '';

    kpis.forEach((kpi) => {
        let percentage = 0;
        let statusColor = '#64748b'; 
        let statusText = 'Pending';
        let bgStatus = '#f1f5f9';
        let isOver = false;

        if (kpi.actualValue !== null && kpi.actualValue !== undefined) {
            if (kpi.metricType === 'WASTE_PERCENT') {
                percentage = kpi.actualValue <= kpi.targetValue ? 100 : (kpi.targetValue / kpi.actualValue) * 100;
            } else {
                percentage = (kpi.actualValue / kpi.targetValue) * 100;
            }
            percentage = Math.round(percentage);
            
            if (percentage > 100) {
                isOver = true;
                statusColor = ACCENT;
                bgStatus = 'rgba(245,158,11,0.15)';
                statusText = `🔥 Over (${percentage}%)`;
            } else if (percentage >= 100) {
                statusColor = '#16a34a'; bgStatus = '#f0fdf4'; statusText = 'Achieved';
            } else if (percentage >= 80) {
                statusColor = '#f59e0b'; bgStatus = '#fffbeb'; statusText = 'On Track';
            } else {
                statusColor = '#dc2626'; bgStatus = '#fef2f2'; statusText = 'Below Target';
            }
        }
        
        const barWidth = Math.min(percentage, 100);
        const valText = kpi.actualValue !== null ? kpi.actualValue.toLocaleString() : '—';
        const tarText = kpi.targetValue ? kpi.targetValue.toLocaleString() : '—';

        // Historia kutoka kwenye notes
        let historyHtml = '';
        if (kpi.notes && kpi.notes.includes('[')) {
            const historyLines = kpi.notes.split('\n').filter(l => l.includes('['));
            const recentHistory = historyLines.slice(-3).reverse();
            historyHtml = `
                <div style="margin-top: 8px; background: #f8fafc; padding: 8px 12px; border-radius: 8px; border-left: 3px solid ${PRIMARY};">
                    <div style="font-size: 9px; font-weight: 800; color: ${PRIMARY}; text-transform: uppercase; margin-bottom: 4px;">📅 Recent Progress Log</div>
                    ${recentHistory.map(line => `<div style="font-size: 11px; color: #475569; margin-bottom: 2px;">${esc(line.trim())}</div>`).join('')}
                </div>
            `;
        }

        rowsHtml += `
            <tr style="border-bottom: 1px solid #f1f5f9; transition: background 0.2s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='white'">
                <td style="padding: 16px; font-weight: 800; color: #1e293b; font-size: 14px;">
                    ${kpi.metricLabel}
                    ${historyHtml}
                </td>
                <td style="padding: 16px; text-align: center;">
                    <div style="display: inline-flex; align-items: center; gap: 8px; background: #f8fafc; padding: 4px 12px; border-radius: 8px; border: 1px solid #e2e8f0;">
                        <span style="font-size: 13px; font-weight: 800; color: #64748b;">${tarText}</span>
                        <span style="color: #cbd5e1; font-size: 14px;">➔</span>
                        <span style="font-size: 13px; font-weight: 900; color: ${statusColor};">${valText}</span>
                        <span style="font-size: 10px; font-weight: 700; color: #94a3b8; margin-left: 2px;">${kpi.metricUnit}</span>
                    </div>
                </td>
                <td style="padding: 16px; width: 200px;">
                    <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: 800; color: #334155; margin-bottom: 6px;">
                        <span>Progress</span>
                        <span style="color: ${statusColor};">${percentage}%</span>
                    </div>
                    <div style="width: 100%; height: 6px; background: #e2e8f0; border-radius: 3px; overflow: hidden;">
                        <div style="width: ${barWidth}%; height: 100%; background: ${statusColor}; border-radius: 3px;"></div>
                    </div>
                </td>
                <td style="padding: 16px; text-align: right;">
                    <span style="display: inline-block; padding: 4px 10px; border-radius: 12px; background: ${bgStatus}; color: ${statusColor}; font-size: 10px; font-weight: 800; text-transform: uppercase;">
                        ${statusText}
                    </span>
                </td>
                <td style="padding: 16px; text-align: center;">
                    <button onclick="openUpdateProcurementActualModal(${kpi.id}, '${kpi.metricLabel}', '${kpi.metricUnit}', ${kpi.actualValue || 0}, ${kpi.targetValue || 0}, \`${(kpi.notes || '').replace(/`/g, '\\`')}\`)" 
                            style="padding: 6px 12px; background: rgba(1,87,155,0.1); color: ${PRIMARY}; border: 1px solid rgba(1,87,155,0.2); border-radius: 6px; font-weight: 700; font-size: 11px; cursor: pointer; font-family: inherit;">
                        ✏️ Update
                    </button>
                </td>
            </tr>
        `;
    });

    container.innerHTML = `
        <div style="overflow-x: auto;">
            <table style="width: 100%; border-collapse: collapse; text-align: left;">
                <thead style="background: #f8fafc; border-bottom: 2px solid #e2e8f0;">
                    <tr>
                        <th style="padding: 14px 16px; font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Metric</th>
                        <th style="padding: 14px 16px; font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 1px; text-align: center;">Target ➔ Actual</th>
                        <th style="padding: 14px 16px; font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Completion</th>
                        <th style="padding: 14px 16px; font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 1px; text-align: right;">Status</th>
                        <th style="padding: 14px 16px; font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 1px; text-align: center;">Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>
        </div>
    `;
}

// ===== FILTER =====
function filterProcurementKpis() {
    const searchTerm = (document.getElementById('searchProcurementKpi')?.value || '').toLowerCase().trim();
    const statusFilter = document.getElementById('filterProcurementKpiStatus')?.value || '';

    const filteredData = allProcurementKpisData.filter(kpi => {
        const matchName = kpi.metricLabel.toLowerCase().includes(searchTerm);
        
        let matchStatus = true;
        if (statusFilter) {
            let percentage = 0;
            let statusKey = 'pending';
            if (kpi.actualValue !== null && kpi.actualValue !== undefined) {
                if (kpi.metricType === 'WASTE_PERCENT') {
                    percentage = kpi.actualValue <= kpi.targetValue ? 100 : (kpi.targetValue / kpi.actualValue) * 100;
                } else {
                    percentage = (kpi.actualValue / kpi.targetValue) * 100;
                }
                percentage = Math.round(percentage);
                if (percentage >= 100) statusKey = 'achieved';
                else if (percentage >= 80) statusKey = 'ontrack';
                else statusKey = 'below';
            }
            matchStatus = statusKey === statusFilter;
        }

        return matchName && matchStatus;
    });

    renderProcurementKpiTable(filteredData);
}

// ===== PERIOD SELECTOR =====
function populateProcurementKpiPeriodSelector() {
    const select = document.getElementById('filterProcurementKpiPeriod');
    if (!select) return;

    const now = new Date();
    const currentYear = now.getFullYear();
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

    let options = '';

    for (let year = currentYear; year >= currentYear - 1; year--) {
        for (let m = 11; m >= 0; m--) {
            const monthValue = `${year}-${String(m + 1).padStart(2, '0')}`;
            const label = `${monthNames[m]} ${year}`;
            const isCurrent = (year === currentYear && m === now.getMonth());
            
            options += `<option value="${monthValue}" ${isCurrent ? 'selected' : ''}>${label}</option>`;
        }
    }

    select.innerHTML = options;
}

// ===== UPDATE ACTUAL MODAL =====
function openUpdateProcurementActualModal(kpiId, metricLabel, metricUnit, currentActual, targetValue, historyNotes) {
    currentUpdateProcurementKpiId = kpiId;
    currentProcurementKpiData = { currentActual, targetValue, metricUnit };
    
    document.getElementById('procurementUaKpiName').textContent = metricLabel;
    document.getElementById('procurementUaKpiUnit').textContent = metricUnit;
    document.getElementById('procurementUaTargetDisplay').textContent = `${Number(targetValue).toLocaleString()} ${metricUnit}`;
    document.getElementById('procurementUaIncrementValue').value = '';
    document.getElementById('procurementUaNotes').value = '';
    document.getElementById('procurementUaLivePreview').style.display = 'none';
    
    // Historia
    const historyContainer = document.getElementById('procurementUaHistory');
    if (historyNotes && historyNotes.includes('[')) {
        const historyLines = historyNotes.split('\n').filter(l => l.includes('[')).reverse();
        historyContainer.innerHTML = historyLines.map(line => `
            <div style="font-size: 11.5px; color: #475569; padding: 6px 0; border-bottom: 1px dashed #e2e8f0;">
                ${line}
            </div>
        `).join('');
    } else {
        historyContainer.innerHTML = `<div style="font-size: 12px; color: #94a3b8; font-style: italic;">No history yet.</div>`;
    }

    document.getElementById('procurementUaStatus').className = 'status-msg';
    document.getElementById('procurementUaStatus').textContent = '';
    
    const btn = document.getElementById('procurementUaSaveBtn');
    btn.disabled = false;
    btn.textContent = '🚀 Save Progress';

    document.getElementById('updateProcurementActualModal').classList.add('show');
}

function updateProcurementPreviewTotal() {
    const increment = parseFloat(document.getElementById('procurementUaIncrementValue').value) || 0;
    const previewDiv = document.getElementById('procurementUaLivePreview');
    const display = document.getElementById('procurementUaNewTotalDisplay');

    if (increment > 0) {
        const newTotal = currentProcurementKpiData.currentActual + increment;
        display.textContent = `${newTotal.toLocaleString()} ${currentProcurementKpiData.metricUnit}`;
        previewDiv.style.display = 'block';
    } else {
        previewDiv.style.display = 'none';
    }
}

async function saveProcurementActualValue() {
    const statusDiv = document.getElementById('procurementUaStatus');
    const saveBtn = document.getElementById('procurementUaSaveBtn');
    const incrementValue = parseFloat(document.getElementById('procurementUaIncrementValue').value);
    const notes = document.getElementById('procurementUaNotes').value.trim();

    if (isNaN(incrementValue) || incrementValue <= 0) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Please enter a valid number greater than 0.';
        return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = '⏳ Saving...';
    saveBtn.style.opacity = '0.7';

    try {
        await API.updateEmployeeKpi(currentUpdateProcurementKpiId, { 
            incrementValue: incrementValue,
            notes: notes 
        });

        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Progress saved successfully!';

        setTimeout(() => {
            closeModal('updateProcurementActualModal');
            loadProcurementKpis();
        }, 800);

    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
        saveBtn.disabled = false;
        saveBtn.textContent = '🚀 Save Progress';
        saveBtn.style.opacity = '1';
    }
}
// ================================================================
// MAIL SYSTEM — PROCUREMENT DASHBOARD
// ================================================================

let allMailUsers = [];
let mailListCache = {};
let mailListCacheTime = {};
const MAIL_CACHE_TTL = 30000;
let selectedSendTo = [];
let selectedCC = [];
let currentMailAttachments = [];
let currentMailBoxType = 'inbox';
let cachedMailList = [];
let currentMailId = null;

// ================= 1. LOAD BADGES =================
async function loadMailBadges() {
    try {
        const counts = await API.getMailUnreadCount().catch(() => null);
        
        if (counts) {
            if(document.getElementById('inboxBadge')) document.getElementById('inboxBadge').textContent = counts.inbox || 0;
            if(document.getElementById('pendingBadge')) document.getElementById('pendingBadge').textContent = counts.pending || 0;
            if(document.getElementById('minutesBadge')) document.getElementById('minutesBadge').textContent = counts.minutes || 0;
            
            if(document.getElementById('mailHeaderBadge')) {
                const total = (counts.inbox || 0) + (counts.pending || 0);
                const badge = document.getElementById('mailHeaderBadge');
                if (total > 0) {
                    badge.textContent = total;
                    badge.style.display = 'flex';
                } else {
                    badge.style.display = 'none';
                }
            }
        }
    } catch (err) { 
        console.error('Badge error:', err); 
    }
}

// ================= 2. SWITCH MAILBOX =================
async function switchMailBox(type) {
    currentMailBoxType = type;
    closeMailDetailView(); 
    
    const titles = {
        'inbox': 'Inbox', 'pending': 'Pending Actions', 'minutes': 'Minutes',
        'sent': 'Sent Messages', 'drafts': 'Drafts', 'starred': 'Starred', 'documents': 'Attachments'
    };
    document.getElementById('mailListTitle').textContent = titles[type] || 'Inbox';

    // Reset active states
    const navIds = ['inbox', 'pending', 'minutes', 'sent', 'drafts', 'starred', 'documents'];
    navIds.forEach(nav => {
        const btn = document.getElementById(`mail-nav-${nav}`);
        if (btn) btn.classList.remove('active');
    });
    
    // Set active state
    const activeBtn = document.getElementById(`mail-nav-${type}`);
    if (activeBtn) activeBtn.classList.add('active');

    await loadMailboxMessages(type);
}

// ================= 3. LOAD MESSAGES =================
async function loadMailboxMessages(type) {
    const container = document.getElementById('mailListContainer');

    const now = Date.now();
    if (mailListCache[type] && (now - (mailListCacheTime[type] || 0) < MAIL_CACHE_TTL)) {
        cachedMailList = mailListCache[type];
        renderMailList(cachedMailList);
        return;
    }

    container.innerHTML = `<div style="text-align: center; padding: 60px; color: #64748b;"><div style="font-size: 40px; margin-bottom: 10px; opacity: 0.5;">⏳</div><div style="font-weight: 700;">Fetching messages...</div></div>`;

    try {
        const messages = await API.getMailboxMessages(type);
        cachedMailList = messages || [];

        mailListCache[type] = cachedMailList;
        mailListCacheTime[type] = now;

        if (cachedMailList.length === 0) {
            container.innerHTML = `<div class="mail-empty"><div class="mail-empty-icon">📭</div><div class="mail-empty-title">No Messages Found</div><div class="mail-empty-desc">Your ${type} is empty.</div></div>`;
            return;
        }
        renderMailList(cachedMailList);
    } catch (err) {
        console.error('Mail load error:', err);
        container.innerHTML = `<div style="text-align: center; padding: 40px; background: #fef2f2; border-radius: 12px; color: #b91c1c;"><div style="font-size: 30px; margin-bottom: 10px;">❌</div><div style="font-weight: 800;">Failed to load messages</div><div style="font-size: 13px;">${err.message}</div></div>`;
    }
}

// ================= 4. RENDER MAIL LIST =================
function renderMailList(messages) {
    const container = document.getElementById('mailListContainer');
    const countEl = document.getElementById('mailListCount');
    
    if (countEl) countEl.textContent = `${messages.length} message${messages.length !== 1 ? 's' : ''}`;
    
    if (messages.length === 0) {
        container.innerHTML = `
            <div class="mail-empty">
                <div class="mail-empty-icon">📭</div>
                <div class="mail-empty-title">No Messages</div>
                <div class="mail-empty-desc">Your ${currentMailBoxType} is empty.</div>
            </div>
        `;
        return;
    }

    container.innerHTML = messages.map(msg => {
        const isUnread = msg.status === 'unread';
        const isClosed = msg.status === 'closed';
        const isPending = msg.status === 'pending' || (msg.assignedTo && msg.assignedTo.length > 0 && !isClosed);
        
        const displayName = currentMailBoxType === 'sent' 
            ? (msg.receiverName || 'Unknown')
            : (msg.senderName || 'Unknown');
        const prefix = currentMailBoxType === 'sent' ? 'To: ' : '';
        
        const dateStr = msg.createdAt 
            ? new Date(msg.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
            : '';
            
        const initials = (displayName || 'U').substring(0, 2).toUpperCase();
        
        const colors = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#14b8a6'];
        const colorIndex = displayName.length % colors.length;
        const avatarColor = colors[colorIndex];

        let badges = '';
        if (msg.isMinute) {
            badges += `<span style="font-size: 9px; font-weight: 900; padding: 2px 6px; border-radius: 4px; background: rgba(139,92,246,0.15); color: #7c3aed; letter-spacing: 0.5px;">📝 MINUTE</span>`;
        }
        if (isClosed) {
            badges += `<span style="font-size: 9px; font-weight: 900; padding: 2px 6px; border-radius: 4px; background: rgba(100,116,139,0.15); color: #475569; letter-spacing: 0.5px;">🔒 CLOSED</span>`;
        } else if (isPending) {
            badges += `<span style="font-size: 9px; font-weight: 900; padding: 2px 6px; border-radius: 4px; background: rgba(245,158,11,0.15); color: #b45309; letter-spacing: 0.5px;">⏳ IN PROGRESS</span>`;
        }
        if (msg.isStarred) {
            badges += `<span style="font-size: 14px;">⭐</span>`;
        }
        
        return `
            <div class="mail-item ${isUnread ? 'unread' : ''}" onclick="viewMailDetail('${msg.id}')" 
                 style="display: flex; gap: 16px; padding: 16px 20px; background: white; border: 1.5px solid #e2e8f0; border-radius: 14px; margin-bottom: 10px; cursor: pointer; transition: all 0.2s; position: relative; align-items: flex-start;">
                
                <div style="width: 46px; height: 46px; border-radius: 12px; background: ${avatarColor}15; color: ${avatarColor}; display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 900; flex-shrink: 0; border: 1.5px solid ${avatarColor}30;">
                    ${initials}
                </div>

                <div style="flex: 1; min-width: 0;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; gap: 10px;">
                        <div style="font-size: 14.5px; font-weight: ${isUnread ? '900' : '700'}; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                            ${prefix}${esc(displayName)}
                        </div>
                        <div style="font-size: 11px; font-weight: 800; color: #94a3b8; flex-shrink: 0; background: #f1f5f9; padding: 3px 8px; border-radius: 6px;">
                            ${dateStr}
                        </div>
                    </div>
                    
                    <div style="font-size: 14px; font-weight: ${isUnread ? '800' : '600'}; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 6px;">
                        ${esc(msg.subject || '(No Subject)')}
                    </div>
                    
                    <div style="font-size: 13px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.5;">
                        ${esc((msg.body || '').substring(0, 120))}${(msg.body || '').length > 120 ? '...' : ''}
                    </div>
                </div>

                <div style="display: flex; flex-direction: column; align-items: flex-end; justify-content: center; gap: 6px; flex-shrink: 0; margin-left: 8px;">
                    ${badges}
                    ${isUnread ? '<div style="width: 8px; height: 8px; border-radius: 50%; background: #2ecc71; box-shadow: 0 0 0 3px rgba(46, 204, 113, 0.2);"></div>' : ''}
                </div>
            </div>
        `;
    }).join('');
}

// ================= 5. FILTER MAIL LIST =================
let mailFilterTimeout;
function filterMailList() {
    clearTimeout(mailFilterTimeout);
    mailFilterTimeout = setTimeout(() => {
        const query = (document.getElementById('mailSearchInput')?.value || '').toLowerCase().trim();

        if (!query) {
            renderMailList(cachedMailList);
            return;
        }

        const filtered = cachedMailList.filter(msg =>
            (msg.subject && msg.subject.toLowerCase().includes(query)) ||
            (msg.senderName && msg.senderName.toLowerCase().includes(query)) ||
            (msg.receiverName && msg.receiverName.toLowerCase().includes(query)) ||
            (msg.body && msg.body.toLowerCase().includes(query))
        );

        renderMailList(filtered);
    }, 300);
}
// ================= 6. VIEW MAIL DETAIL =================
async function viewMailDetail(id) {
    currentMailId = id;
    document.getElementById('mailListView').style.display = 'none';
    document.getElementById('mailDetailView').style.display = 'flex';
    
    const backLabel = document.getElementById('mailBackLabel');
    if (backLabel) backLabel.textContent = document.getElementById('mailListTitle')?.textContent || 'Inbox';
    
    const body = document.getElementById('mailDetailBody');
    
    // Onyesha loading kwanza
    body.innerHTML = `
        <div style="text-align: center; padding: 60px; color: var(--gray-500);">
            <div style="font-size: 40px; margin-bottom: 10px; opacity: 0.5;">⏳</div>
            <div style="font-weight: 700;">Loading message...</div>
        </div>
    `;

    try {
        // ✅ Vuta data KABLA ya kutumia `msg`
        let msg = await API.getInternalMailById(id); 
        if (!msg) {
            body.innerHTML = `<div style="color: var(--red); text-align: center; padding: 40px; font-weight: 800;">❌ Message not found.</div>`;
            return;
        }
        
        if (!window.mailCache) window.mailCache = {};
        window.mailCache[id] = msg;

        // Mark as read (background)
        if (currentMailBoxType === 'inbox' && msg.status === 'unread') {
            (async () => {
                try {
                    await API.markMailAsRead(id);
                    loadMailBadges();
                    msg.status = 'read';
                } catch (e) { console.warn('Mark read error:', e); }
            })();
        }
        
        const isClosed = msg.status === 'closed' || msg.status === 'draft';
        
        // Hesabu attachments zote (Za mwanzo + Za majibu/attend/close)
        let totalAtts = 0;
        if (msg.attachments && Array.isArray(msg.attachments)) {
            totalAtts += msg.attachments.length;
        }
        if (msg.attendance && Array.isArray(msg.attendance)) {
            msg.attendance.forEach(att => {
                if (att.attachments && Array.isArray(att.attachments)) {
                    totalAtts += att.attachments.length;
                }
            });
        }

        // Kitufe cha Attachments
        const attButton = `
            <button class="btn-attachments-glow" onclick="openAttachmentsModal('${id}')">
                📎 Attachments (${totalAtts})
            </button>
        `;

        let actionButtons = `
            ${attButton}
            <div style="width: 1px; height: 20px; background: #cbd5e1; margin: 0 8px;"></div>
            <button class="btn-act-reply" onclick="openReplyModal('${id}')">↩️ Reply</button>
        `;
        
        if (!isClosed) {
            actionButtons += `
                <button class="btn-act-attend" onclick="openAttendModal('${id}')">✅ Attend & Assign</button>
                <button class="btn-act-close" onclick="closeCurrentMail()">🔒 Close Workflow</button>
            `;
        } else {
            actionButtons += `<div style="padding: 8px 14px; background: #f5f3ff; color: #6d28d9; border: 1px solid #ede9fe; border-radius: 8px; font-weight: 800; font-size: 12px; display: inline-flex; align-items: center;">🔒 Closed</div>`;
        }

        const detailActions = document.querySelector('.mail-detail-actions');
        if (detailActions) {
            detailActions.innerHTML = `
                ${actionButtons}
                <div style="width: 1px; height: 20px; background: #cbd5e1; margin: 0 8px;"></div>
                <button id="btnStarMail" class="mail-icon-btn" onclick="toggleStarCurrentMail()" title="Star">⭐</button>
                <button id="btnArchiveMail" class="mail-icon-btn" onclick="toggleArchiveCurrentMail()" title="Archive">📁</button>
                <button id="btnDeleteMail" class="mail-icon-btn danger" onclick="deleteCurrentMail()" title="Delete">🗑️</button>
            `;
        }

        // ✅ Render LAYOUT MPYA (2 Columns) — inatumia classes zilizopo kwenye CSS
        body.innerHTML = `
            <div class="mail-detail-modern">
                
                <!-- ================= LEFT: WORKFLOW PANEL ================= -->
                <div class="md-workflow-panel">
                    <div class="md-wf-header">
                        <div class="md-wf-header-icon">🔄</div>
                        <div class="md-wf-header-title">
                            <h3>Workflow History</h3>
                            <p>Actions & assignments</p>
                        </div>
                    </div>
                    <div class="md-wf-body">
                        ${renderWorkflowChain(msg)}
                    </div>
                </div>

                <!-- ================= RIGHT: MESSAGE PANEL ================= -->
                <div class="md-message-panel">
                    <div class="md-msg-header">
                        <h2 class="md-msg-subject">${esc(msg.subject || '(No Subject)')}</h2>
                        
                        <div class="md-msg-meta-row">
                            <div class="md-msg-avatar">${(msg.senderName || 'U').substring(0, 2).toUpperCase()}</div>
                            <div class="md-msg-sender-info">
                                <div class="md-msg-sender-name">${esc(msg.senderName || 'Unknown')}</div>
                                <div class="md-msg-receiver">
                                    To: <strong>${esc(msg.receiverName || '—')}</strong>
                                    <span class="md-msg-status ${msg.status}">${(msg.status || '').toUpperCase()}</span>
                                </div>
                            </div>
                            <div class="md-msg-date">
                                📅 ${new Date(msg.createdAt).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                            </div>
                        </div>
                    </div>
                    
                    <div class="md-msg-body">
                        ${esc(msg.body || '')}
                    </div>
                </div>
            </div>
        `;

    } catch (err) {
        console.error('View Mail Error:', err);
        body.innerHTML = `<div style="color: var(--red); text-align: center; padding: 40px; font-weight: 800;">❌ Failed to load: ${esc(err.message)}</div>`;
    }
}
// ================= 7. RENDER ATTACHMENTS =================
function renderAttachmentsUI(attachments) {
    let fileListHtml = '';

    attachments.forEach((att, index) => {
        const ext = (att.name || '').split('.').pop().toLowerCase();
        const isPdf = ext === 'pdf';
        const isImage = ['jpg','jpeg','png','gif','webp'].includes(ext);
        const icon = isPdf ? '📕' : isImage ? '🖼️' : '📄';

        fileListHtml += `
            <div class="doc-file-btn" style="display: flex; justify-content: space-between; align-items: center; padding: 16px; background: white; border: 1.5px solid #e2e8f0; border-radius: 10px; margin-bottom: 10px;">
                <div style="display: flex; align-items: center; gap: 12px; overflow: hidden;">
                    <span style="font-size: 24px;">${icon}</span>
                    <div style="min-width: 0;">
                        <div style="font-weight: 800; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${esc(att.name)}</div>
                        <div style="font-size: 11px; color: #64748b; margin-top: 2px;">Click to download</div>
                    </div>
                </div>
                <button onclick="downloadMailAttachment('${att.data}', '${esc(att.name)}')" style="padding: 8px 16px; background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; border-radius: 8px; font-weight: 800; font-size: 12px; cursor: pointer; display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                    ⬇️ Download
                </button>
            </div>
        `;
    });

    document.getElementById('docFileListContainer').innerHTML = fileListHtml;
}
function openAttachmentsModal(id) {
    const msg = window.mailCache[id];
    if (!msg) {
        modernToast('Error', 'Message data not found.', 'error');
        return;
    }

    let allFiles = [];

    if (msg.attachments && Array.isArray(msg.attachments) && msg.attachments.length > 0) {
        msg.attachments.forEach(att => {
            allFiles.push({ ...att, source: 'Original Message' });
        });
    }

    if (msg.attendance && Array.isArray(msg.attendance) && msg.attendance.length > 0) {
        msg.attendance.forEach(att => {
            if (att.attachments && Array.isArray(att.attachments) && att.attachments.length > 0) {
                att.attachments.forEach(file => {
                    allFiles.push({ ...file, source: `Reply by ${att.userName}` });
                });
            }
        });
    }

    let modal = document.getElementById('viewAttachmentsModal');
    if (modal) modal.remove();

    let filesHtml = '';
    
    if (allFiles.length === 0) {
        filesHtml = `
            <div style="text-align:center; padding: 30px; color:#94a3b8;">
                <div style="font-size: 50px; margin-bottom: 10px; opacity: 0.3;">📭</div>
                <div style="font-weight:800; font-size: 15px; color:#475569;">No attachments found</div>
                <div style="font-size:12px; margin-top:4px;">Files attached to this message will appear here.</div>
            </div>
        `;
    } else {
        filesHtml = allFiles.map(att => {
            const ext = (att.name || '').split('.').pop().toLowerCase();
            const icon = ext === 'pdf' ? '📕' : ['jpg','jpeg','png','gif'].includes(ext) ? '🖼️' : '📄';
            const sizeStr = att.size ? (att.size / 1024).toFixed(1) + ' KB' : 'Unknown size';
            
            return `
                <div style="display:flex; justify-content:space-between; align-items:center; background:white; border:1.5px solid #e2e8f0; padding:14px 18px; border-radius:12px; margin-bottom:10px; transition: all 0.2s; box-shadow: 0 2px 8px rgba(0,0,0,0.02);">
                    <div style="display:flex; align-items:center; gap:14px;">
                        <div style="width: 40px; height: 40px; background: #f8fafc; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 20px;">
                            ${icon}
                        </div>
                        <div>
                            <div style="font-weight:800; color:#0f172a; font-size:14px;">${esc(att.name)}</div>
                            <div style="font-size:11px; color:#64748b; margin-top:2px;">${sizeStr} • <span style="color:#0288D1; font-weight:800;">${esc(att.source)}</span></div>
                        </div>
                    </div>
                    <button onclick="downloadMailAttachment('${att.data}', '${esc(att.name)}')" style="padding:8px 16px; background:#f0fdf4; color:#0288D1; border:1.5px solid #bbf7d0; border-radius:8px; font-weight:800; cursor:pointer; font-size:12px; display:flex; align-items:center; gap:6px; transition: all 0.2s;">
                        ⬇️ Download
                    </button>
                </div>
            `;
        }).join('');
    }

    document.body.insertAdjacentHTML('beforeend', `
        <div class="modal-overlay show" id="viewAttachmentsModal" style="z-index: 9000;">
            <div class="modal-box" style="max-width: 550px; padding: 0; border-radius: 20px; overflow: hidden; box-shadow: 0 25px 80px rgba(0,0,0,0.3);">
                <div style="background: linear-gradient(135deg, #0a1929, #0f2942); padding: 24px 28px; display: flex; justify-content: space-between; align-items: center; color: white; border-bottom: 3px solid #f59e0b;">
                    <div style="display:flex; align-items:center; gap:12px;">
                        <div style="width: 42px; height: 42px; background: rgba(245,158,11,0.15); border: 1px solid rgba(245,158,11,0.3); border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 20px;">📎</div>
                        <div>
                            <h3 style="margin: 0; font-size: 18px; font-weight: 900;">Attachments</h3>
                            <div style="font-size: 12px; color: rgba(255,255,255,0.7); margin-top: 2px;">${allFiles.length} file(s) attached</div>
                        </div>
                    </div>
                    <button onclick="document.getElementById('viewAttachmentsModal').remove()" style="background: rgba(255,255,255,0.1); border: none; color: white; width: 34px; height: 34px; border-radius: 50%; font-size: 18px; cursor: pointer; transition: 0.2s;" onmouseover="this.style.background='#dc2626'" onmouseout="this.style.background='rgba(255,255,255,0.1)'">✕</button>
                </div>
                <div style="padding: 24px 28px; max-height: 60vh; overflow-y: auto; background: #f8fafc;">
                    ${filesHtml}
                </div>
                <div style="padding: 18px 28px; background: white; border-top: 1.5px solid #e2e8f0; display:flex; justify-content:flex-end;">
                    <button onclick="document.getElementById('viewAttachmentsModal').remove()" style="padding: 12px 28px; background: #f1f5f9; color: #475569; border: 1.5px solid #e2e8f0; border-radius: 10px; font-weight: 800; cursor: pointer; font-family: inherit; transition: all 0.2s;">Close Window</button>
                </div>
            </div>
        </div>
    `);
}
function downloadMailAttachment(fileData, fileName) {
    if (!fileData) return modernToast('Error', 'File data is missing', 'error');
    
    const a = document.createElement('a');
    a.href = fileData;
    a.download = fileName || 'attachment';
    document.body.appendChild(a);
    a.click();
    a.remove();
    
    modernToast('⬇️ Downloading', fileName + ' is downloading...', 'info');
}

function showNoDocState() {
    const listC = document.getElementById('docFileListContainer');
    if (listC) listC.innerHTML = `
        <div style="text-align:center; padding:40px; color:var(--gray-400); border:1.5px dashed #cbd5e1; border-radius:12px;">
            <div style="font-size:40px; margin-bottom:10px; opacity:0.5;">📭</div>
            <div style="font-weight:700;">No attachments</div>
        </div>`;
}
// ================= 8. CLOSE DETAIL VIEW =================
function closeMailDetailView() {
    document.getElementById('mailListView').style.display = 'flex';
    document.getElementById('mailDetailView').style.display = 'none';
    currentMailId = null;
}
// ================= 9. RENDER WORKFLOW CHAIN (NEW STRIPE-STYLE) =================
function renderWorkflowChain(msg) {
    const attendance = msg.attendance || [];
    
    if (attendance.length === 0) {
        return `
            <div class="md-tl-empty">
                <div class="md-tl-empty-icon">📭</div>
                <div class="md-tl-empty-title">No Workflow Yet</div>
                <div class="md-tl-empty-desc">Actions will appear here.</div>
            </div>`;
    }

    const sorted = [...attendance].sort((a, b) => 
        new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
    );

    return `
        <div class="md-timeline">
            ${sorted.map((att) => {
                const action = (att.action || 'attended').toLowerCase();
                const userName = att.userName || 'System';
                const userRole = att.userRole || att.role || 'User';
                const initials = userName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
                const timeStr = formatTimeAgo(att.createdAt);
                
                // Determine action class
                let actionClass = 'attended';
                let actionLabel = 'Attended';
                if (action.includes('created') || action === 'send') { 
                    actionClass = 'created'; actionLabel = 'Created'; 
                } else if (action.includes('assign')) { 
                    actionClass = 'assigned'; actionLabel = 'Assigned'; 
                } else if (action.includes('close')) { 
                    actionClass = 'closed'; actionLabel = 'Closed'; 
                }

                // Assigned To
                let assignHtml = '';
                if (att.assignedTo && att.assignedTo.length > 0) {
                    const names = att.assignedNames && att.assignedNames.length > 0 
                        ? att.assignedNames : ['Unknown'];
                    assignHtml = `
                        <div class="md-tl-assign-pill">
                            ➡️ Assigned to: <strong>${names.map(n => esc(n)).join(', ')}</strong>
                        </div>`;
                }

                // Attachments
                let attHtml = '';
                if (att.attachments && att.attachments.length > 0) {
                    attHtml = `<div class="md-tl-attachments">`;
                    att.attachments.forEach(file => {
                        attHtml += `
                            <button onclick="downloadMailAttachment('${file.data}', '${esc(file.name)}')" class="md-tl-attach-btn">
                                📎 ${esc(file.name)}
                            </button>`;
                    });
                    attHtml += `</div>`;
                }

                return `
                    <div class="md-tl-item ${actionClass}">
                        <div class="md-tl-header">
                            <div class="md-tl-user-block">
                                <div class="md-tl-avatar">${initials}</div>
                                <div class="md-tl-user-info">
                                    <div class="md-tl-name">${esc(userName)}</div>
                                    <div class="md-tl-role">${esc(userRole)}</div>
                                </div>
                            </div>
                            <div style="text-align:right;">
                                <div class="md-tl-action-badge ${actionClass}">${actionLabel}</div>
                                <div class="md-tl-time">${timeStr}</div>
                            </div>
                        </div>

                        ${att.comment ? `<div class="md-tl-comment">${esc(att.comment)}</div>` : ''}
                        ${assignHtml}
                        ${attHtml}
                    </div>
                `;
            }).join('')}
        </div>
    `;
}
// ================= 10. HELPERS =================
function getActionIcon(action) {
    const map = {
        'created': '📝', 'attended': '✅', 'assigned': '➡️',
        'closed': '🔒', 'rejected': '❌', 'replied': '↩️', 'forwarded': '📤'
    };
    return map[action] || '💬';
}

function getActionLabel(action) {
    const map = {
        'created': 'Created', 'attended': 'Attended', 'assigned': 'Assigned',
        'closed': 'Closed', 'rejected': 'Rejected', 'replied': 'Replied', 'forwarded': 'Forwarded'
    };
    return map[action] || 'Action';
}

function formatTimeAgo(dateStr) {
    if (!dateStr) return '—';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return '—';
    
    const now = new Date();
    const diffMs = now - date;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMs / 3600000);
    const diffDay = Math.floor(diffMs / 86400000);
    
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHr < 24) return `${diffHr}h ago`;
    if (diffDay < 7) return `${diffDay}d ago`;
    
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getCurrentHandler(msg) {
    if (msg.status === 'closed') return null;
    
    if (msg.assignedTo && msg.assignedTo.length > 0) {
        if (msg.assignedNames && msg.assignedNames.length > 0) {
            return { name: msg.assignedNames[0], isPending: true };
        }
    }
    
    if (msg.receiverName) {
        return { name: msg.receiverName, isPending: msg.status === 'unread' };
    }
    
    return null;
}

function renderCurrentHandlerPill(msg) {
    const handler = getCurrentHandler(msg);
    if (!handler) return '';
    
    return `
        <div class="current-handler-pill">
            <span class="pulse"></span>
            <span>📌 Currently with: <strong>${esc(handler.name)}</strong></span>
        </div>
    `;
}

// ================= 11. COMPOSE MAIL =================
async function openComposeMailModal() {
    selectedSendTo = [];
    selectedCC = [];
    currentMailAttachments = [];
    
    document.getElementById('mailType').value = 'information';
    document.getElementById('mailPriority').value = 'normal';
    document.getElementById('mailSubject').value = '';
    document.getElementById('mailBody').value = '';
    document.getElementById('mailAttachList').innerHTML = '';
    
    renderTags('sendTo');
    renderTags('cc');
    
    document.getElementById('composeMailModal').classList.add('show');

    // 🆕 Rekebisha hapa: Weka try...catch
    if (allMailUsers.length === 0) {
        try {
            const users = await API.getUsers();
            const currentUser = Auth.getUser();
            allMailUsers = (users || []).filter(u => u.id !== currentUser.userId && u.role !== 'SuperAdmin');
        } catch (err) {
            console.error("Failed to load users:", err);
            // 🆕 Onyesha taarifa kwa mtumiaji
            showToast('⚠ Imeshindwa kupata orodha ya watumiaji. Unaweza kuandika jina mwenyewe.', 'warning');
        }
    }

    setupMailSearch('sendTo');
    setupMailSearch('cc');
}
function closeComposeModal() {
    document.getElementById('composeMailModal').classList.remove('show');
}

function setupMailSearch(type) {
    const input = document.getElementById(`${type}Input`);
    const dropdown = document.getElementById(`${type}Dropdown`);

    const newInput = input.cloneNode(true);
    input.parentNode.replaceChild(newInput, input);

    newInput.addEventListener('focus', () => {
        dropdown.classList.add('show');
        renderDropdown(type, '');
    });

    newInput.addEventListener('input', function() {
        dropdown.classList.add('show');
        renderDropdown(type, this.value.toLowerCase().trim());
    });

    newInput.addEventListener('blur', function() {
        setTimeout(() => { dropdown.classList.remove('show'); }, 200);
    });
}

function renderDropdown(type, query) {
    const dropdown = document.getElementById(`${type}Dropdown`);
    const selected = type === 'sendTo' ? selectedSendTo : selectedCC;

    let filtered = allMailUsers.filter(u => !selected.find(s => s.id === u.id));
    
    if (query) {
        filtered = filtered.filter(u =>
            (u.fullName && u.fullName.toLowerCase().includes(query)) ||
            (u.role && u.role.toLowerCase().includes(query)) ||
            (u.department && u.department.toLowerCase().includes(query))
        );
    }

    if (filtered.length === 0) {
        dropdown.innerHTML = `<div class="ms-empty">No users found${query ? ` for "${esc(query)}"` : ''}</div>`;
        return;
    }

    dropdown.innerHTML = filtered.map(user => {
        const initials = user.fullName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
        const roleLabel = user.role || user.department || 'User';
        
        return `
            <div class="ms-user" onmousedown="event.preventDefault(); addTag('${user.id}', '${type}')">
                <div class="ms-avatar">${initials}</div>
                <div class="ms-user-info">
                    <div class="ms-user-name">${esc(user.fullName)}</div>
                    <div class="ms-user-role">${esc(roleLabel)}</div>
                </div>
            </div>
        `;
    }).join('');
}

function addTag(userId, type) {
    const user = allMailUsers.find(u => String(u.id) === String(userId));
    if (!user) return;

    if (type === 'sendTo') {
        if (!selectedSendTo.find(u => u.id === userId)) {
            selectedSendTo.push(user);
            renderTags('sendTo');
        }
    } else {
        if (!selectedCC.find(u => u.id === userId)) {
            selectedCC.push(user);
            renderTags('cc');
        }
    }

    document.getElementById(`${type}Input`).value = '';
    document.getElementById(`${type}Dropdown`).classList.remove('show');
    document.getElementById(`${type}Input`).focus();
}

function removeTag(userId, type) {
    if (type === 'sendTo') {
        selectedSendTo = selectedSendTo.filter(u => u.id !== userId);
        renderTags('sendTo');
    } else {
        selectedCC = selectedCC.filter(u => u.id !== userId);
        renderTags('cc');
    }
}

function renderTags(type) {
    const box = document.getElementById(`${type}Box`);
    const input = document.getElementById(`${type}Input`);
    const selected = type === 'sendTo' ? selectedSendTo : selectedCC;

    box.querySelectorAll('.ms-tag').forEach(tag => tag.remove());

    selected.forEach(user => {
        const tag = document.createElement('div');
        tag.className = 'ms-tag';
        tag.innerHTML = `
            ${esc(user.fullName.split(' ')[0])}
            <button class="rm" onclick="event.stopPropagation(); removeTag('${user.id}', '${type}')">✕</button>
        `;
        box.insertBefore(tag, input);
    });
}

function handleMailAttachments(event) {
    const files = Array.from(event.target.files);
    const list = document.getElementById('mailAttachList');

    files.forEach(file => {
        if (file.size > 10 * 1024 * 1024) {
            modernToast('Too Large', `${file.name} is too large (max 10MB)`, 'error');
            return;
        }
        if (currentMailAttachments.find(f => f.name === file.name && f.size === file.size)) return;
        currentMailAttachments.push(file);
    });

    list.innerHTML = currentMailAttachments.map((file, index) => `
        <div class="mc-attach-chip">
            <span>📎</span>
            <span>${file.name}</span>
            <button onclick="event.stopPropagation(); removeMailAttachment(${index})" class="rm">✕</button>
        </div>
    `).join('');
    event.target.value = '';
}

function removeMailAttachment(index) {
    currentMailAttachments.splice(index, 1);
    document.getElementById('mailAttachList').innerHTML = currentMailAttachments.map((file, idx) => `
        <div class="mc-attach-chip"><span>📎</span><span>${file.name}</span><button onclick="event.stopPropagation(); removeMailAttachment(${idx})" class="rm">✕</button></div>
    `).join('');
}

async function sendMail() {
    const subject = document.getElementById('mailSubject').value.trim();
    const body = document.getElementById('mailBody').value.trim();
    const type = document.getElementById('mailType').value;
    const priority = document.getElementById('mailPriority').value;
    const btn = document.querySelector('#composeMailModal button[onclick="sendMail()"]');
    
    if (selectedSendTo.length === 0) return modernToast('Error', 'Please select at least one recipient', 'error');
    if (!subject) return modernToast('Error', 'Please enter a subject', 'error');
    if (!body) return modernToast('Error', 'Please write a message', 'error');

    const originalBtn = btn.innerHTML;
    btn.innerHTML = '⏳ Sending...'; btn.disabled = true;

    try {
        const attachmentPromises = currentMailAttachments.map(file => new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = e => resolve({ name: file.name, type: file.type, size: file.size, data: e.target.result });
            reader.readAsDataURL(file);
        }));
        const attachmentData = await Promise.all(attachmentPromises);

        const payload = {
            receivers: selectedSendTo.map(u => u.id),
            cc: selectedCC.map(u => u.id),
            subject, body, type, priority,
            attachments: attachmentData,
            isMinute: false
        };

        await API.sendInternalMail(payload);

        Object.keys(mailListCache).forEach(k => delete mailListCache[k]);

        modernToast('✅ Sent', 'Message sent successfully!', 'success');
        closeModal('composeMailModal');
        loadMailBadges();
        if (currentMailBoxType === 'sent') loadMailboxMessages('sent');
        
    } catch (err) {
        modernToast('Error', err.message, 'error');
        btn.innerHTML = originalBtn; btn.disabled = false;
    }
}

async function saveMailDraft() {
    const subject = document.getElementById('mailSubject').value.trim();
    const body = document.getElementById('mailBody').value.trim();
    
    if (!subject && !body) {
        return modernToast('Error', 'Write something to save as draft', 'error');
    }

    try {
        const attachmentPromises = currentMailAttachments.map(file => new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = e => resolve({ name: file.name, type: file.type, size: file.size, data: e.target.result });
            reader.readAsDataURL(file);
        }));
        const attachmentData = await Promise.all(attachmentPromises);

        const payload = {
            receivers: selectedSendTo.map(u => u.id),
            cc: selectedCC.map(u => u.id),
            subject: subject || '(No Subject)', 
            body,
            type: document.getElementById('mailType').value,
            priority: document.getElementById('mailPriority').value,
            attachments: attachmentData,
            isMinute: false
        };

        await API.saveMailDraft(payload);
        modernToast('💾 Saved', 'Message saved to drafts!', 'success');
        closeComposeModal();
        
        if (currentMailBoxType === 'drafts') loadMailboxMessages('drafts');
    } catch (err) {
        modernToast('Error', err.message, 'error');
    }
}

// ================= 12. MINUTE COMPOSE =================
let currentMinuteAttachments = [];

async function openMinuteComposeModal() {
    document.getElementById('minuteSubject').value = '';
    document.getElementById('minuteBody').value = '';
    currentMinuteAttachments = [];
    document.getElementById('minuteAttachList').innerHTML = '';
    
    const select = document.getElementById('minuteAssignTo');
    select.innerHTML = '<option value="">-- Select Person --</option>';
    
    // 🆕 Rekebisha hapa: Weka try...catch
    if (allMailUsers.length === 0) {
        try {
            const users = await API.getUsers();
            const curUser = Auth.getUser();
            allMailUsers = (users || []).filter(u => u.id !== curUser.userId && u.role !== 'SuperAdmin');
        } catch (err) {
            console.error("Failed to load users:", err);
            showToast('⚠ Imeshindwa kupata orodha ya watumiaji.', 'warning');
        }
    }
    
    allMailUsers.forEach(u => {
        select.insertAdjacentHTML('beforeend', `<option value="${u.id}">${u.fullName} (${u.role})</option>`);
    });

    document.getElementById('minuteComposeModal').classList.add('show');
}
function handleMinuteAttachments(event) {
    const files = Array.from(event.target.files);
    const list = document.getElementById('minuteAttachList');

    files.forEach(file => {
        if (file.size > 25 * 1024 * 1024) {
            modernToast('Too Large', `${file.name} is too large (max 25MB)`, 'error');
            return;
        }
        if (currentMinuteAttachments.find(f => f.name === file.name && f.size === file.size)) return;
        currentMinuteAttachments.push(file);
    });

    list.innerHTML = currentMinuteAttachments.map((file, index) => `
        <div class="mc-attach-chip"><span>📎</span><span>${file.name}</span><button onclick="event.stopPropagation(); removeMinuteAttachment(${index})" class="rm">✕</button></div>
    `).join('');
    event.target.value = '';
}

function removeMinuteAttachment(index) {
    currentMinuteAttachments.splice(index, 1);
    document.getElementById('minuteAttachList').innerHTML = currentMinuteAttachments.map((file, idx) => `
        <div class="mc-attach-chip"><span>📎</span><span>${file.name}</span><button onclick="event.stopPropagation(); removeMinuteAttachment(${idx})" class="rm">✕</button></div>
    `).join('');
}

async function sendMinute() {
    const subject = document.getElementById('minuteSubject').value.trim();
    const assignToId = document.getElementById('minuteAssignTo').value;
    const body = document.getElementById('minuteBody').value.trim();
    
    if (!subject || !assignToId || !body) return modernToast('Error', 'Please fill all required fields', 'error');

    const btn = document.querySelector('#minuteComposeModal button[onclick="sendMinute()"]');
    const originalBtn = btn.innerHTML;
    btn.innerHTML = '⏳ Creating...'; btn.disabled = true;

    try {
        const attachmentPromises = currentMinuteAttachments.map(file => new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = e => resolve({ name: file.name, type: file.type, size: file.size, data: e.target.result });
            reader.readAsDataURL(file);
        }));
        const attachmentData = await Promise.all(attachmentPromises);

        const payload = {
            receivers: [parseInt(assignToId)],
            subject, body, attachments: attachmentData,
            type: 'minute', isMinute: true,
            assignedTo: [parseInt(assignToId)]
        };

        await API.sendInternalMail(payload);
        
        modernToast('✅ Created', 'Minute assigned successfully!', 'success');
        closeModal('minuteComposeModal');
        loadMailBadges();
        if (currentMailBoxType === 'minutes') loadMailboxMessages('minutes');
        
    } catch (err) {
        modernToast('Error', err.message, 'error');
        btn.innerHTML = originalBtn; btn.disabled = false;
    }
}

// ================= 13. ATTEND MODAL =================
let currentAttendAttachments = [];

async function openAttendModal(mailId) {
    let modal = document.getElementById('attendMailModal');
    if (modal) modal.classList.remove('show');
    
    let msg = window.mailCache && window.mailCache[mailId] ? window.mailCache[mailId] : null;
    
    const subjectEl = document.getElementById('attendMailSubject');
    if (subjectEl) subjectEl.textContent = msg ? esc(msg.subject || '(No Subject)') : 'Message';

    document.getElementById('attendComment').value = '';
    document.getElementById('attendAttachList').innerHTML = '';
    currentAttendAttachments = [];

    const select = document.getElementById('attendAssignTo');
    select.innerHTML = '<option value="">-- No assignment, just comment --</option>';
    
    try {
        let users = allMailUsers;
        if (!users || users.length === 0) {
            users = await API.getUsers();
            const curUser = Auth.getUser();
            allMailUsers = (users || []).filter(u => u.id !== curUser.userId && u.role !== 'SuperAdmin');
        }
        
        allMailUsers.forEach(u => {
            select.insertAdjacentHTML('beforeend', `<option value="${u.id}">${esc(u.fullName)} • ${esc(u.role || u.department || 'User')}</option>`);
        });
    } catch (err) { console.warn(err); }

    document.getElementById('attendMailModal').classList.add('show');
}

function handleAttendAttachments(event) {
    const files = Array.from(event.target.files);
    const list = document.getElementById('attendAttachList');

    files.forEach(file => {
        if (file.size > 10 * 1024 * 1024) {
            modernToast('Too Large', `${file.name} ni kubwa mno (Max 10MB)`, 'error');
            return;
        }
        if (currentAttendAttachments.find(f => f.name === file.name && f.size === file.size)) return;
        currentAttendAttachments.push(file);
    });

    list.innerHTML = currentAttendAttachments.map((file, index) => `
        <div class="mail-attachment-item">
            <span>📎</span>
            <span style="font-weight:600; color:#334155;">${file.name}</span>
            <button onclick="event.stopPropagation(); removeAttendAttachment(${index})" class="remove-attach">✕</button>
        </div>
    `).join('');
    
    event.target.value = '';
}

function removeAttendAttachment(index) {
    currentAttendAttachments.splice(index, 1);
    document.getElementById('attendAttachList').innerHTML = currentAttendAttachments.map((file, idx) => `
        <div class="mail-attachment-item">
            <span>📎</span>
            <span style="font-weight:600; color:#334155;">${file.name}</span>
            <button onclick="event.stopPropagation(); removeAttendAttachment(${idx})" class="remove-attach">✕</button>
        </div>
    `).join('');
}

async function submitAttend(mailId) {
    if (!mailId) mailId = currentMailId;

    const commentInput = document.getElementById('attendComment');
    const comment = (commentInput?.value || '').trim();
    const assignToVal = document.getElementById('attendAssignTo')?.value;
    const assignTo = assignToVal ? [parseInt(assignToVal)] : [];
    const btn = document.getElementById('attendSubmitBtn');

    if (!comment && assignTo.length === 0) {
        modernToast('Required', 'Tafadhali andika maoni au chagua mtu wa kumsuluhisha.', 'warning');
        commentInput?.focus();
        return;
    }

    const originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '⏳ Processing...';
    btn.style.opacity = '0.7';

    try {
        let attachmentData = [];
        if (currentAttendAttachments.length > 0) {
            const promises = currentAttendAttachments.map(file => new Promise(resolve => {
                const reader = new FileReader();
                reader.onload = e => resolve({ name: file.name, type: file.type, size: file.size, data: e.target.result });
                reader.readAsDataURL(file);
            }));
            attachmentData = await Promise.all(promises);
        }

        await API.attendMail(mailId, { comment, assignTo, attachments: attachmentData });

        modernToast('✅ Success', assignTo.length > 0 ? 'Maoni yamewekwa na ujumbe umeelekezwa.' : 'Maoni yamewekwa.', 'success');

        document.getElementById('attendMailModal')?.classList.remove('show');

        if (window.mailCache && window.mailCache[mailId]) delete window.mailCache[mailId];
        Object.keys(mailListCache).forEach(k => delete mailListCache[k]);

        await viewMailDetail(mailId);
        loadMailBadges();
        if (currentMailBoxType) loadMailboxMessages(currentMailBoxType);

    } catch (err) {
        console.error('Attend error:', err);
        modernToast('Failed', err.message || 'Haikuweza kutuma.', 'error');
        btn.disabled = false;
        btn.innerHTML = originalHtml;
        btn.style.opacity = '1';
    }
}

// ================= 14. CLOSE WORKFLOW =================
let currentCloseAttachments = [];

async function closeCurrentMail() {
    if (!currentMailId) return;
    
    let modal = document.getElementById('closeWorkflowModal');
    if (modal) modal.classList.remove('show');
    
    let msg = window.mailCache && window.mailCache[currentMailId] ? window.mailCache[currentMailId] : null;
    
    const subjectEl = document.getElementById('closeMailSubject');
    if (subjectEl) subjectEl.textContent = msg ? esc(msg.subject || '(No Subject)') : 'Message';

    document.getElementById('closeComment').value = '';
    document.getElementById('closeAttachList').innerHTML = '';
    currentCloseAttachments = [];

    const select = document.getElementById('closeAssignTo');
    select.innerHTML = '<option value="">-- No assignment, just close --</option>';
    
    try {
        let users = allMailUsers;
        if (!users || users.length === 0) {
            users = await API.getUsers();
            const curUser = Auth.getUser();
            allMailUsers = (users || []).filter(u => u.id !== curUser.userId && u.role !== 'SuperAdmin');
        }
        
        allMailUsers.forEach(u => {
            select.insertAdjacentHTML('beforeend', `<option value="${u.id}">${esc(u.fullName)} • ${esc(u.role || u.department || 'User')}</option>`);
        });
    } catch (err) { console.warn(err); }

    document.getElementById('closeWorkflowModal').classList.add('show');
}

function handleCloseAttachments(event) {
    const files = Array.from(event.target.files);
    const list = document.getElementById('closeAttachList');

    files.forEach(file => {
        if (file.size > 10 * 1024 * 1024) {
            modernToast('Too Large', `${file.name} ni kubwa mno (Max 10MB)`, 'error');
            return;
        }
        if (currentCloseAttachments.find(f => f.name === file.name && f.size === file.size)) return;
        currentCloseAttachments.push(file);
    });

    list.innerHTML = currentCloseAttachments.map((file, index) => `
        <div class="mail-attachment-item">
            <span>📎</span>
            <span style="font-weight:600; color:#334155;">${file.name}</span>
            <button onclick="event.stopPropagation(); removeCloseAttachment(${index})" class="remove-attach">✕</button>
        </div>
    `).join('');
    
    event.target.value = '';
}

function removeCloseAttachment(index) {
    currentCloseAttachments.splice(index, 1);
    document.getElementById('closeAttachList').innerHTML = currentCloseAttachments.map((file, idx) => `
        <div class="mail-attachment-item">
            <span>📎</span>
            <span style="font-weight:600; color:#334155;">${file.name}</span>
            <button onclick="event.stopPropagation(); removeCloseAttachment(${idx})" class="remove-attach">✕</button>
        </div>
    `).join('');
}

async function submitCloseWorkflow() {
    const commentInput = document.getElementById('closeComment');
    const comment = (commentInput?.value || '').trim();
    const assignToVal = document.getElementById('closeAssignTo')?.value;
    const assignTo = assignToVal ? [parseInt(assignToVal)] : [];
    const btn = document.getElementById('closeSubmitBtn');

    if (!comment) {
        modernToast('Required', 'Tafadhali andika kile kilichofanyika kabla ya kufunga.', 'warning');
        commentInput?.focus();
        return;
    }

    const originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '⏳ Closing...';
    btn.style.opacity = '0.7';

    try {
        let attachmentData = [];
        if (currentCloseAttachments.length > 0) {
            const promises = currentCloseAttachments.map(file => new Promise(resolve => {
                const reader = new FileReader();
                reader.onload = e => resolve({ name: file.name, type: file.type, size: file.size, data: e.target.result });
                reader.readAsDataURL(file);
            }));
            attachmentData = await Promise.all(promises);
        }

        await API.closeMail(currentMailId, { comment, assignTo, attachments: attachmentData });

        modernToast('✅ Success', 'Workflow imefungwa kikamilifu.', 'success');

        document.getElementById('closeWorkflowModal')?.classList.remove('show');

        if (window.mailCache && window.mailCache[currentMailId]) delete window.mailCache[currentMailId];
        Object.keys(mailListCache).forEach(k => delete mailListCache[k]);

        await viewMailDetail(currentMailId);
        loadMailBadges();
        if (currentMailBoxType) loadMailboxMessages(currentMailBoxType);

    } catch (err) {
        console.error('Close error:', err);
        modernToast('Failed', err.message || 'Haikuweza kufunga.', 'error');
        btn.disabled = false;
        btn.innerHTML = originalHtml;
        btn.style.opacity = '1';
    }
}

// ================= 15. REPLY =================
async function openReplyModal(originalId) {
    const msg = await API.getInternalMailById(originalId);
    if (!msg) return;

    let modal = document.getElementById('replyMailModal');
    if (modal) modal.remove();

    document.body.insertAdjacentHTML('beforeend', `
        <div class="modal-overlay show" id="replyMailModal">
            <div class="modal-box" style="max-width: 600px; padding: 0; overflow: hidden; border-radius: 16px;">
                <div style="background: linear-gradient(135deg, #01579B, #0277BD); padding: 20px 24px; color: white; display: flex; justify-content: space-between; align-items: center;">
                    <h3 style="margin: 0; font-size: 18px; font-weight: 800;">↩️ Reply: ${esc(msg.subject)}</h3>
                    <button onclick="document.getElementById('replyMailModal').remove()" style="background: rgba(255,255,255,0.15); border: none; color: white; width: 32px; height: 32px; border-radius: 50%; font-size: 18px; cursor: pointer;">✕</button>
                </div>
                <div style="padding: 24px; background: #f8fafc;">
                    <textarea id="replyBody" rows="6" placeholder="Write your reply here..." style="width: 100%; padding: 14px; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 14px; font-family: inherit; resize: vertical;"></textarea>
                </div>
                <div style="padding: 16px 24px; background: white; border-top: 1px solid #e2e8f0; display: flex; justify-content: flex-end; gap: 10px;">
                    <button onclick="document.getElementById('replyMailModal').remove()" style="padding: 10px 20px; background: #f1f5f9; color: #475569; border: 1.5px solid #cbd5e1; border-radius: 8px; font-weight: 700; cursor: pointer;">Cancel</button>
                    <button onclick="submitReply('${originalId}')" style="padding: 10px 24px; background: linear-gradient(135deg, #01579B, #0277BD); color: white; border: none; border-radius: 8px; font-weight: 800; cursor: pointer;">📤 Send Reply</button>
                </div>
            </div>
        </div>
    `);
}

async function submitReply(originalId) {
    const body = document.getElementById('replyBody').value.trim();
    if (!body) return modernToast('Error', 'Reply body is required', 'error');

    const btn = document.querySelector(`#replyMailModal button[onclick="submitReply('${originalId}')"]`);
    const originalBtn = btn.innerHTML;
    btn.innerHTML = '⏳ Sending...'; btn.disabled = true;

    try {
        await API.replyInternalMail(originalId, { body, attachments: [] });

        Object.keys(mailListCache).forEach(k => delete mailListCache[k]);

        if (window.mailCache && window.mailCache[originalId]) {
            delete window.mailCache[originalId];
        }

        modernToast('✅ Sent', 'Reply sent successfully!', 'success');
        document.getElementById('replyMailModal').remove();
        loadMailBadges();
        if (currentMailId == originalId) viewMailDetail(originalId);
    } catch (err) {
        modernToast('Error', err.message, 'error');
        btn.innerHTML = originalBtn; btn.disabled = false;
    }
}

// ================= 16. STAR / ARCHIVE / DELETE =================
async function toggleStarCurrentMail() {
    if (!currentMailId) return;
    try {
        const res = await API.starMail(currentMailId);
        document.getElementById('btnStarMail').textContent = res.isStarred ? '⭐' : '☆';
        modernToast('Star Updated', res.isStarred ? 'Message starred' : 'Star removed', 'success');
        loadMailboxMessages(currentMailBoxType);
    } catch (err) { modernToast('Error', err.message, 'error'); }
}

async function toggleArchiveCurrentMail() {
    if (!currentMailId) return;
    try {
        const res = await API.archiveMail(currentMailId);
        document.getElementById('btnArchiveMail').textContent = res.isArchived ? '📂' : '📁';
        modernToast('Archived', res.isArchived ? 'Message archived' : 'Message unarchived', 'success');
        loadMailboxMessages(currentMailBoxType);
    } catch (err) { modernToast('Error', err.message, 'error'); }
}

async function deleteCurrentMail() {
    if (!currentMailId) return;
    const res = await modernConfirm({ title: '🗑️ Delete Message?', message: 'This will move the message to trash.', type: 'danger', okText: '🗑️ Delete', cancelText: 'Cancel' });
    if (!res.confirmed) return;
    try {
        await API.deleteMail(currentMailId);
        modernToast('Deleted', 'Message moved to trash.', 'success');
        closeMailDetailView();
        loadMailboxMessages(currentMailBoxType);
        loadMailBadges();
    } catch (err) { modernToast('Error', err.message, 'error'); }
}

// ================= 17. REFRESH =================
function refreshCurrentMailbox() {
    if (!currentMailBoxType) return;
    delete mailListCache[currentMailBoxType];
    delete mailListCacheTime[currentMailBoxType];
    loadMailboxMessages(currentMailBoxType);
    modernToast('🔄 Refreshed', `${currentMailBoxType} reloaded.`, 'info');
}

// ================= 18. POLLING =================
setInterval(() => {
    if (typeof switchSidebarTab !== 'undefined' && document.getElementById('tab-mail-center')?.classList.contains('active')) {
        loadMailBadges();
    }
}, 30000);
(function hookMailCenter() {
    const _orig = window.switchSidebarTab;
    if (typeof _orig !== 'function' || _orig.__mailHooked) return;
    const wrapped = function(tabId, event) {
        const result = _orig.call(this, tabId, event);
        if (tabId === 'tab-mail-center') {
            if (!document.getElementById('tab-mail-center').classList.contains('active')) {
                switchMailBox('inbox');
            }
        }
        return result;
    };
    wrapped.__mailHooked = true;
    window.switchSidebarTab = wrapped;
})();
// ================================================================
// 🆕 MY SUBMITTED REPORTS (Procurement)
// ================================================================
async function loadMySubmittedReports() {
    const container = document.getElementById('mySubmittedReportsContainer');
    if (!container) return;

    container.innerHTML = '<div style="text-align:center; padding:40px; color:var(--gray-400);">⏳ Loading your reports...</div>';

    try {
        const user = Auth.getUser();
        const allReports = await API.getDepartmentReports();
        
        // Chuja kwa kutumia ID ya mtumiaji au jina lake
        const myReports = (allReports || []).filter(r => 
            r.submittedById === user.userId || 
            r.submittedBy === user.fullName
        ).sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)); 

        if (myReports.length === 0) {
            container.innerHTML = `
                <div style="text-align:center; padding:60px 20px; color:var(--gray-400);">
                    <span style="font-size:56px; display:block; margin-bottom:14px; opacity:0.6;">📭</span>
                    <div style="font-size:16px; font-weight:800; color:var(--gray-600);">No Reports Submitted Yet</div>
                    <div style="font-size:13px; margin-top:6px;">Reports you submit to the CEO will appear here.</div>
                </div>`;
            return;
        }

        container.innerHTML = myReports.map(r => {
            const dateStr = new Date(r.submittedAt).toLocaleDateString('en-GB', { 
                day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' 
            });

            const isUnread = r.status === 'unread';
            const statusBg = isUnread ? 'rgba(245,158,11,0.15)' : 'rgba(34,197,94,0.15)';
            const statusColor = isUnread ? '#b45309' : '#15803d';
            const statusText = isUnread ? '🆕 Unread by CEO' : '✅ Reviewed by CEO';

            return `
                <div style="background: white; border: 1.5px solid var(--gray-200); border-left: 4px solid #f59e0b; border-radius: 12px; padding: 20px; margin-bottom: 12px; transition: all 0.2s; box-shadow: 0 2px 8px rgba(0,0,0,0.02);" onmouseover="this.style.boxShadow='0 8px 24px rgba(0,0,0,0.06)'" onmouseout="this.style.boxShadow='0 2px 8px rgba(0,0,0,0.02)'">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; flex-wrap: wrap; gap: 10px;">
                        <div>
                            <div style="font-size: 16px; font-weight: 800; color: #01579B; margin-bottom: 4px;">${esc(r.title)}</div>
                            <div style="font-size: 12px; color: var(--gray-500); display: flex; gap: 12px; flex-wrap: wrap;">
                                <span>📅 ${dateStr}</span>
                                <span>🏢 ${esc(r.department)}</span>
                                <span>📆 Period: ${esc(r.period)}</span>
                            </div>
                        </div>
                        <span style="font-size: 10px; font-weight: 800; padding: 4px 10px; border-radius: 10px; background: ${statusBg}; color: ${statusColor}; text-transform: uppercase;">
                            ${statusText}
                        </span>
                    </div>
                    <div style="font-size: 13px; color: var(--gray-600); line-height: 1.6; background: var(--gray-50); padding: 12px; border-radius: 8px; border-left: 3px solid #01579B; margin-bottom: 12px;">
                        <div style="font-size: 10px; font-weight: 800; color: var(--gray-500); text-transform: uppercase; margin-bottom: 4px;">Summary</div>
                        ${esc(r.summary).substring(0, 200)}${r.summary && r.summary.length > 200 ? '...' : ''}
                    </div>
                    <button onclick="viewMySubmittedReport(${r.id})" style="padding: 8px 16px; background: #f59e0b; color: #01579B; border: none; border-radius: 6px; font-weight: 800; font-size: 12px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; transition: 0.2s;" onmouseover="this.style.background='#d97706'" onmouseout="this.style.background='#f59e0b'">
                        👁️ View Full Report
                    </button>
                </div>
            `;
        }).join('');

    } catch (err) {
        console.error('Load my reports error:', err);
        container.innerHTML = `<div style="text-align:center; padding:40px; color:#dc2626;">❌ Failed to load reports: ${esc(err.message)}</div>`;
    }
}

// ================================================================
// 🆕 VIEW MY SUBMITTED REPORT (Modal - Procurement Theme)
// ================================================================
async function viewMySubmittedReport(id) {
    try {
        const allReports = await API.getDepartmentReports();
        const report = allReports.find(r => r.id === id);

        if (!report) {
            showToast('Report not found', 'error');
            return;
        }

        let modal = document.getElementById('viewMyReportModal');
        if (!modal) {
            document.body.insertAdjacentHTML('beforeend', `
                <div class="modal-overlay" id="viewMyReportModal" style="z-index: 10000; background: rgba(0,0,0,0.7); backdrop-filter: blur(4px);">
                    <div class="modal-box" style="max-width: 800px; padding: 0; overflow: hidden; max-height: 92vh; display: flex; flex-direction: column; border-radius: 12px; background: white;">
                        <div style="background: linear-gradient(135deg, #01579B 0%, #065f46 100%); border-bottom: 3px solid #f59e0b; padding: 16px 24px; color: white; display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
                            <div style="font-size: 16px; font-weight: 700;">📄 Report Details</div>
                            <button onclick="closeModal('viewMyReportModal')" style="background: rgba(255,255,255,0.1); border: none; color: white; width: 36px; height: 36px; border-radius: 6px; font-size: 18px; cursor: pointer;">✕</button>
                        </div>
                        <div id="viewMyReportBody" style="padding: 32px; overflow-y: auto; flex: 1;"></div>
                    </div>
                </div>
            `);
            modal = document.getElementById('viewMyReportModal');
        }

        const dateStr = new Date(report.submittedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
        let metricsHtml = '';
        
        if (report.metrics && Object.keys(report.metrics).length > 0) {
            metricsHtml = `
                <div style="margin-top: 20px; background: #f8fafc; padding: 16px; border-radius: 10px; border: 1px solid #e2e8f0;">
                    <h4 style="font-size: 12px; font-weight: 800; color: #f59e0b; text-transform: uppercase; margin-top: 0; margin-bottom: 12px;">📊 Key Metrics</h4>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                        ${Object.entries(report.metrics).map(([key, value]) => `
                            <div style="background: white; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0;">
                                <div style="font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 800;">${esc(key)}</div>
                                <div style="font-size: 15px; font-weight: 800; color: #01579B; margin-top: 4px;">${esc(value)}</div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        document.getElementById('viewMyReportBody').innerHTML = `
            <div style="margin-bottom: 24px; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px;">
                <h1 style="font-size: 22px; font-weight: 900; color: #01579B; margin: 0 0 8px 0;">${esc(report.title)}</h1>
                <div style="display: flex; gap: 16px; font-size: 13px; color: #64748b; font-weight: 600;">
                    <span>📅 ${dateStr}</span>
                    <span>🏢 ${esc(report.department)}</span>
                    <span>📆 ${esc(report.period)}</span>
                </div>
            </div>
            
            <div style="margin-bottom: 24px;">
                <h4 style="font-size: 12px; font-weight: 800; color: #f59e0b; text-transform: uppercase; margin-top: 0; margin-bottom: 8px;">📝 Executive Narrative</h4>
                <div style="font-size: 14px; line-height: 1.8; color: #334155; white-space: pre-wrap;">${esc(report.summary)}</div>
            </div>

            ${metricsHtml}

            <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #94a3b8;">
                Submitted by: <strong>${esc(report.submittedBy)}</strong>
            </div>
        `;

        modal.classList.add('show');
    } catch (err) {
        console.error('View my report error:', err);
        showToast('Failed to load report details', 'error');
    }
}
// ================================================================
// 🆕 SUBMIT REPORT TO CEO (Procurement)
// ================================================================
function openSubmitReportModal() {
    // Kama Master Report haijapakiwa, tunaionya
    if (!currentMasterReport) {
        showToast('⚠ Tafadhali generate Master Report kwanza kabla ya kutuma.', 'warning');
        return;
    }

    let modal = document.getElementById('submitReportModal');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', `
            <div class="modal-overlay" id="submitReportModal" style="z-index: 10000;">
                <div class="modal-box" style="max-width: 700px; padding: 0; overflow: hidden; border-radius: 16px; display: flex; flex-direction: column; max-height: 92vh;">
                    
                    <!-- Header -->
                    <div style="background: linear-gradient(135deg, #01579B 0%, #065f46 100%); border-bottom: 3px solid #f59e0b; padding: 20px 24px; color: white; display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
                        <div style="font-size: 16px; font-weight: 800; display: flex; align-items: center; gap: 8px;">
                            <span style="font-size: 20px;">📤</span> Send Report to CEO
                        </div>
                        <button onclick="closeModal('submitReportModal')" style="background: rgba(255,255,255,0.15); border: none; color: white; width: 32px; height: 32px; border-radius: 50%; font-size: 16px; cursor: pointer;">✕</button>
                    </div>

                    <!-- Body -->
                    <div style="padding: 24px; overflow-y: auto; flex: 1;">
                        <div id="submitReportStatus" class="status-msg" style="display:none; margin-bottom: 16px;"></div>
                        
                        <!-- Title & Period -->
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px;">
                            <div>
                                <label style="font-size: 11px; font-weight: 800; color: var(--gray-700); text-transform: uppercase; letter-spacing: 1px;">Report Title *</label>
                                <input type="text" id="repTitle" placeholder="e.g., Procurement Report - Nov 2026" style="width: 100%; padding: 10px 14px; border: 1.5px solid var(--gray-300); border-radius: 8px; font-size: 13px; font-family: inherit; margin-top: 6px;">
                            </div>
                            <div>
                                <label style="font-size: 11px; font-weight: 800; color: var(--gray-700); text-transform: uppercase; letter-spacing: 1px;">Period *</label>
                                <input type="text" id="repPeriod" placeholder="e.g., November 2026" style="width: 100%; padding: 10px 14px; border: 1.5px solid var(--gray-300); border-radius: 8px; font-size: 13px; font-family: inherit; margin-top: 6px;">
                            </div>
                        </div>

                        <!-- Narrative (Maelezo ya Ziada) -->
                        <div style="margin-bottom: 16px;">
                            <label style="font-size: 11px; font-weight: 800; color: var(--gray-700); text-transform: uppercase; letter-spacing: 1px;">Executive Narrative (Maelezo ya Ziada) *</label>
                            <textarea id="repNarrative" placeholder="Write your report here..." style="width: 100%; padding: 12px 14px; border: 1.5px solid var(--gray-300); border-radius: 8px; font-size: 13px; font-family: inherit; margin-top: 6px; min-height: 150px; resize: vertical; line-height: 1.6;"></textarea>
                            <div style="font-size: 10px; color: var(--gray-400); margin-top: 4px;">This will be the main content of your report.</div>
                        </div>

                        <!-- Metrics (Takwimu za Ziada) -->
                        <div style="margin-bottom: 16px;">
                            <label style="font-size: 11px; font-weight: 800; color: var(--gray-700); text-transform: uppercase; letter-spacing: 1px;">Key Metrics (Optional)</label>
                            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 6px;">
                                <input type="text" id="metricProcCount" placeholder="Procurement Requests" style="width: 100%; padding: 10px 14px; border: 1.5px solid var(--gray-300); border-radius: 8px; font-size: 13px; font-family: inherit;">
                                <input type="text" id="metricProcValue" placeholder="Total Proc. Value (TSh)" style="width: 100%; padding: 10px 14px; border: 1.5px solid var(--gray-300); border-radius: 8px; font-size: 13px; font-family: inherit;">
                                <input type="text" id="metricStockValue" placeholder="Store Value (TSh)" style="width: 100%; padding: 10px 14px; border: 1.5px solid var(--gray-300); border-radius: 8px; font-size: 13px; font-family: inherit;">
                                <input type="text" id="metricAssetValue" placeholder="Asset Value (TSh)" style="width: 100%; padding: 10px 14px; border: 1.5px solid var(--gray-300); border-radius: 8px; font-size: 13px; font-family: inherit;">
                            </div>
                        </div>
                    </div>

                    <!-- Footer -->
                    <div style="padding: 16px 24px; background: var(--gray-50); border-top: 1px solid var(--gray-200); display: flex; justify-content: flex-end; gap: 12px; flex-shrink: 0;">
                        <button onclick="closeModal('submitReportModal')" style="padding: 10px 20px; background: white; border: 1px solid var(--gray-300); color: var(--gray-700); border-radius: 8px; font-weight: 700; cursor: pointer; font-family: inherit;">Cancel</button>
                        <button onclick="submitProcurementReportToCEO(this)" style="padding: 10px 24px; background: linear-gradient(135deg, #01579B, #065f46); color: white; border: none; border-radius: 8px; font-weight: 700; cursor: pointer; font-family: inherit; box-shadow: 0 4px 12px rgba(1,87,155,0.3);">📤 Submit Report</button>
                    </div>
                </div>
            </div>
        `);
        modal = document.getElementById('submitReportModal');
    }

    // ============================================================
    // JAZA DATA KUTOKA KWENYE MASTER REPORT ILIYOPO
    // ============================================================
    const d = currentMasterReport;
    
    // 1. Title & Period
    const periodText = document.getElementById('masterPeriodType')?.value === 'custom' 
        ? 'Custom Range' 
        : (document.getElementById('masterPeriodType')?.value || 'Monthly');
    
    document.getElementById('repTitle').value = `Procurement Report - ${periodText}`;
    document.getElementById('repPeriod').value = document.getElementById('reportDateBadge')?.textContent.replace('📅 ', '') || new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

    // 2. Narrative (Tunachukua ile iliyojengwa na loadMasterReport)
    document.getElementById('repNarrative').value = document.getElementById('reportNarrativeText')?.innerText || '';

    // 3. Metrics (Tunachukua kutoka kwenye currentMasterReport)
    document.getElementById('metricProcCount').value = d.procRequests?.length || 0;
    document.getElementById('metricProcValue').value = `TSh ${(d.totalProcValue || 0).toLocaleString()}`;
    document.getElementById('metricStockValue').value = `TSh ${(d.stockItems?.reduce((s, i) => s + (Number(i.quantity) * Number(i.unit_price)), 0) || 0).toLocaleString()}`;
    document.getElementById('metricAssetValue').value = `TSh ${(d.assets?.reduce((s, a) => s + Number(a.current_value || 0), 0) || 0).toLocaleString()}`;

    document.getElementById('submitReportStatus').style.display = 'none';
    modal.classList.add('show');
}

async function submitProcurementReportToCEO(btn) {
    const statusDiv = document.getElementById('submitReportStatus');
    const title = document.getElementById('repTitle').value.trim();
    const period = document.getElementById('repPeriod').value.trim();
    const narrative = document.getElementById('repNarrative').value.trim();
    const user = Auth.getUser();

    if (!title || !period || !narrative) {
        statusDiv.style.display = 'block';
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Please fill in Title, Period, and Narrative.';
        return;
    }

    const metrics = {
        procurementRequests: document.getElementById('metricProcCount').value.trim(),
        totalProcurementValue: document.getElementById('metricProcValue').value.trim(),
        storeValue: document.getElementById('metricStockValue').value.trim(),
        assetValue: document.getElementById('metricAssetValue').value.trim()
    };

    const originalText = btn.innerHTML;
    btn.innerHTML = '⏳ Submitting...';
    btn.disabled = true;

    try {
        await API.submitDepartmentReport({
            department: user.department || 'Procurement',
            title: title,
            period: period,
            summary: narrative,
            metrics: metrics
        });

        statusDiv.style.display = 'block';
        statusDiv.className = 'status-msg success';
        statusDiv.style.background = '#f0fdf4';
        statusDiv.style.color = '#15803d';
        statusDiv.textContent = '✓ Report submitted successfully to CEO!';
        
        setTimeout(() => {
            closeModal('submitReportModal');
            showToast('Report sent to CEO successfully!', 'success');
        }, 1500);

    } catch (err) {
        statusDiv.style.display = 'block';
        statusDiv.className = 'status-msg error';
        statusDiv.style.background = '#fef2f2';
        statusDiv.style.color = '#dc2626';
        statusDiv.textContent = '⚠ ' + err.message;
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}