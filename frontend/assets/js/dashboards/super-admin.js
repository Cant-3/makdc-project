// ================================================================
// MAK DC INVESTMENT — SUPER ADMIN DASHBOARD (FIXED)
// ================================================================

// ================================================================
// STATE
// ================================================================
let currentUser = null;
let usersCache = [];
let currentContentKey = null;
let currentContentValue = '';
let currentProfilePic = null;
let currentLeaderId = null;
let currentProductId = null;
let currentTestimonialId = null;
let currentNewsId = null;
let currentProjectId = null;
let currentHeroId = null;
let currentStatId = null;

// ================================================================
// INITIALIZE DASHBOARD (FAST PRIORITY LOADING)
// ================================================================
document.addEventListener('DOMContentLoaded', async function() {
    if (!Auth.requireSuperAdmin()) return;

    currentUser = Auth.getUser();
    updateUserInfo();
    renderUserDropdown();

    // 1. Tanguliza Users na Leadership kwanza (nyepesi na muhimu)
    await Promise.all([
        loadUsers().catch(err => console.warn('Users load:', err)),
        loadLeadership().catch(err => console.warn('Leadership load:', err))
    ]);

    // 2. Kisha pakia Overview na Audit Logs
    await Promise.all([
        loadOverview().catch(err => console.warn('Overview load:', err)),
        loadAuditLogs().catch(err => console.warn('Audit logs load:', err))
    ]);
});
// ================================================================
// 🆕 LIVE CLOCK
// ================================================================
function startLiveClock() {
    const clockEl = document.getElementById('liveClock');
    const dateEl = document.getElementById('liveDate');
    if (!clockEl || !dateEl) return;

    setInterval(() => {
        const now = new Date();
        clockEl.textContent = now.toLocaleTimeString('en-GB');
        dateEl.textContent = now.toLocaleDateString('en-GB', { 
            weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' 
        }).toUpperCase();
    }, 1000);
}

// ================================================================
// 🆕 UPDATE USER INFO
// ================================================================
function updateUserInfo() {
    if (!currentUser) return;

    const initials = currentUser.fullName
        .split(' ')
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

    setEl('sidebarUserName', currentUser.fullName);
    setEl('sidebarUserAvatar', initials);
    
    const welcomeName = document.getElementById('welcomeName');
    if (welcomeName) welcomeName.textContent = currentUser.fullName;

    setEl('headerUserName', currentUser.fullName);
    setEl('headerUserAvatar', initials);

    startLiveClock();
}

// ================================================================
// 🆕 LOAD OVERVIEW (MAIN DASHBOARD LOGIC) — FAST & NON-BLOCKING
// ================================================================
async function loadOverview() {
    try {
        const trendRange = document.getElementById('trendRange');
        const days = parseInt(trendRange?.value) || 7;

        const withTimeout = (p, fallback) => Promise.race([
            Promise.resolve(p).catch(() => fallback),
            new Promise(r => setTimeout(() => r(fallback), 4000))
        ]);

        const [logs, liveAnalytics, systemTrend, moduleActivity] = await Promise.all([
            withTimeout(API.getAuditLogs(), []),
            withTimeout(API.getLiveAnalytics(), null),
            withTimeout(API.getSystemUsageTrend(days), null),
            withTimeout(API.getModuleActivity(days), null)
        ]);

        // 1. Render Recent Activity
        const safeLogs = Array.isArray(logs) ? logs : (logs?.logs || logs?.data || []);
        renderLiveActivity(safeLogs);

        // 2. Render Live Analytics (Live Traffic)
        if (liveAnalytics) {
            renderLiveAnalytics(liveAnalytics);
        } else {
            renderLiveAnalytics({
                onlineNow: usersCache.filter(u => u.status === 'Active').length || 1,
                todayVisitors: safeLogs.length || 0,
                locations: [{ city: 'Makete / Njombe, TZ', count: 1, flag: '🇹🇿' }],
                devices: { mobile: 35, desktop: 60, tablet: 5 }
            });
        }

        // 3. Render System Usage Chart
        if (systemTrend && systemTrend.labels && systemTrend.labels.length > 0) {
            renderSystemUsageChart(systemTrend);
        } else {
            renderSystemUsageChart({
                labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                logins: [0, 0, 0, 0, 0, 0, safeLogs.filter(l => /login/i.test(l.action || '')).length],
                actions: [0, 0, 0, 0, 0, 0, safeLogs.length]
            });
        }

        // 4. Render Module Activity Chart
        if (moduleActivity && moduleActivity.labels && moduleActivity.labels.length > 0) {
            renderModuleActivityChart(moduleActivity);
        } else {
            renderModuleActivityChart({
                labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                users: [0, 0, 0, 0, 0, 0, usersCache.length],
                leadership: [0, 0, 0, 0, 0, 0, leadersCache.length],
                projects: [0, 0, 0, 0, 0, 0, 0]
            });

        }
    } catch (err) {
        console.error('Overview load error:', err);
    }
}

// ================================================================
// 🆕 RENDER SYSTEM USAGE CHART (Line)
// ================================================================
function renderSystemUsageChart(data) {
    const ctx = document.getElementById('systemUsageChart');
    if (!ctx) return;
    
    // Destroy previous chart kama ipo
    if (window._systemUsageChart) window._systemUsageChart.destroy();
    
    window._systemUsageChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.labels,
            datasets: [
                {
                    label: 'Logins',
                    data: data.logins,
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    tension: 0.5,
                    fill: true,
                    borderWidth: 3,
                    pointBackgroundColor: '#3b82f6',
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2,
                    pointRadius: 5
                },
                {
                    label: 'System Actions',
                    data: data.actions,
                    borderColor: '#d4af37',
                    backgroundColor: 'rgba(212, 175, 55, 0.1)',
                    tension: 0.5,
                    fill: true,
                    borderWidth: 3,
                    pointBackgroundColor: '#d4af37',
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2,
                    pointRadius: 5
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'top', labels: { color: '#334155', font: { weight: 'bold' }, usePointStyle: true, boxWidth: 8 } }
            },
            scales: {
                y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { color: '#64748b' } },
                x: { grid: { display: false }, ticks: { color: '#64748b' } }
            }
        }
    });
}

// ================================================================
// RENDER MODULE ACTIVITY (CLEAN EXECUTIVE LINE CHART)
// ================================================================
function renderModuleActivityChart(data) {
    const canvas = document.getElementById('moduleActivityChart');
    if (!canvas) return;

    if (window._moduleActivityChart) window._moduleActivityChart.destroy();

    const labels = data.labels || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const mkSet = (label, arr, color, bg) => ({
        label,
        data: arr || [],
        borderColor: color,
        backgroundColor: bg,
        tension: 0.45,
        fill: true,
        borderWidth: 2.5,
        pointRadius: 4,
        pointBackgroundColor: color,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2
    });

    window._moduleActivityChart = new Chart(canvas, {
        type: 'line',
        data: {
            labels,
            datasets: [
                mkSet('Users', data.users, '#0288D1', 'rgba(2, 136, 209, 0.08)'),
                mkSet('Leadership', data.leadership, '#d4af37', 'rgba(212, 175, 55, 0.08)'),
                mkSet('Products', data.products, '#16a34a', 'rgba(22, 163, 74, 0.06)'),
                mkSet('Projects & News', data.projects, '#8b5cf6', 'rgba(139, 92, 246, 0.06)')
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top',
                    labels: { color: '#334155', font: { weight: 'bold', size: 11 }, usePointStyle: true, boxWidth: 8 }
                }
            },
            scales: {
                y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { color: '#64748b', stepSize: 1, precision: 0 } },
                x: { grid: { display: false }, ticks: { color: '#64748b' } }
            }
        }
    });
}

// ================================================================
// RENDER LIVE ANALYTICS (CLEAN LOCATION & ONLINE STATUS)
// ================================================================
function renderLiveAnalytics(data) {
    const onlineEl = document.getElementById('onlineNowCount');
    const visitorsEl = document.getElementById('todayVisitorsCount');
    if (onlineEl) onlineEl.textContent = Math.max(1, Number(data.onlineNow || 0));
    if (visitorsEl) visitorsEl.textContent = data.todayVisitors || 0;

    // Locations (Badilisha "Unknown" kuwa "Makete, Tanzania")
    const locContainer = document.getElementById('locationTrafficContainer');
    if (locContainer) {
        const rawLocs = (data.locations && data.locations.length)
            ? data.locations
            : [{ city: 'Makete, Tanzania', count: 1, flag: '🇹🇿' }];

        const cleanLocs = rawLocs.map(l => ({
            city: (!l.city || /^unknown$/i.test(l.city.trim())) ? 'Makete, Tanzania' : l.city,
            flag: (!l.city || /^unknown$/i.test(l.city.trim())) ? '🇹🇿' : (l.flag || '🌍'),
            count: l.count || 1
        }));

        const maxCount = Math.max(...cleanLocs.map(l => l.count), 1);
        locContainer.innerHTML = cleanLocs.map(loc => {
            const percentage = Math.round((loc.count / maxCount) * 100);
            return `
                <div style="margin-bottom: 10px;">
                    <div style="display: flex; justify-content: space-between; font-size: 12px; font-weight: 700; color: #334155; margin-bottom: 4px;">
                        <span>${loc.flag} ${esc(loc.city)}</span>
                        <span>${loc.count}</span>
                    </div>
                    <div style="height: 6px; background: #f1f5f9; border-radius: 3px; overflow: hidden;">
                        <div style="width: ${percentage}%; height: 100%; background: linear-gradient(90deg, #0288D1, #d4af37); border-radius: 3px;"></div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // Devices
    const deviceBar = document.getElementById('deviceBreakdownBar');
    const deviceLabels = document.getElementById('deviceLabels');
    if (deviceBar && deviceLabels && data.devices) {
        const { mobile = 0, desktop = 100, tablet = 0 } = data.devices;
        deviceBar.innerHTML = `
            <div style="width: ${mobile}%; background: #d4af37;"></div>
            <div style="width: ${desktop}%; background: #0288D1;"></div>
            <div style="width: ${tablet}%; background: #8b5cf6;"></div>
        `;
        deviceLabels.innerHTML = `
            <span style="color: #b45309; font-weight:700;">📱 Mobile ${mobile}%</span>
            <span style="color: #01579B; font-weight:700;">💻 Desktop ${desktop}%</span>
            <span style="color: #7c3aed; font-weight:700;">📟 Tablet ${tablet}%</span>
        `;
    }
}

// ================================================================
// RENDER LIVE ACTIVITY FEED (HUMAN-READABLE, NO DUPLICATE API LOGS)
// ================================================================
function renderLiveActivity(logs) {
    const container = document.getElementById('liveActivityFeed');
    if (!container) return;

    // Ondoa nakala rudufu za kiufundi zenye "api:" mwanzoni
    const cleanLogs = (logs || []).filter(l => !/^api:/i.test((l.action || '').trim()));

    if (cleanLogs.length === 0) {
        container.innerHTML = '<div style="text-align: center; color: #94a3b8; font-size: 13px; padding: 20px;">No recent activities.</div>';
        return;
    }

    const recent = cleanLogs.slice(0, 6);

    container.innerHTML = recent.map((log) => {
        const meta = typeof formatAuditAction === 'function'
            ? formatAuditAction(log.action)
            : { label: log.action || 'System Activity', icon: '🔄', color: '#0288D1' };

        const timeStr = log.createdAt ? new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now';
        const dateStr = log.createdAt ? new Date(log.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '';

        const matched = usersCache.find(u => String(u.id) === String(log.userId));
        const userName = matched ? matched.fullName : (log.userName || (log.userId ? `User #${log.userId}` : 'System'));

        return `
            <div style="position: relative; margin-bottom: 18px; padding-left: 10px;">
                <div style="position: absolute; left: -28px; top: 3px; width: 13px; height: 13px; border-radius: 50%; background: ${meta.color}; border: 3px solid #ffffff; box-shadow: 0 0 0 3px ${meta.color}28;"></div>
                <div style="font-size: 13px; font-weight: 800; color: #0f172a; text-transform: capitalize;">${meta.icon} ${esc(meta.label)}</div>
                <div style="font-size: 11px; color: #64748b; margin-top: 3px; font-weight: 600; display: flex; align-items: center; gap: 6px;">
                    <span>👤 ${esc(userName)}</span>
                    <span>•</span>
                    <span>${dateStr} ${timeStr}</span>
                </div>
            </div>
        `;
    }).join('');
}


function renderUserDropdown() {
    if (!currentUser) return;

    const initials = currentUser.fullName
        .split(' ')
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

    setEl('udName', currentUser.fullName);
    setEl('udRole', `🦸 ${currentUser.title || 'Super Administrator'}`);

    const udAvatar = document.getElementById('udAvatar');
    if (udAvatar) {
        if (currentUser.profilePic) {
            udAvatar.innerHTML = `<img src="${currentUser.profilePic}" alt="Profile">`;
        } else {
            udAvatar.innerHTML = `<span>${initials}</span>`;
        }
    }

    setEl('udpName', currentUser.fullName);
    setEl('udpRole', `🦸 ${currentUser.title || 'Super Administrator'}`);
    setEl('udpEmail', currentUser.email || '—');
    setEl('udpPhone', currentUser.phone || '—');
    setEl('udpTitle', currentUser.title || 'System Owner');

    const udpPic = document.getElementById('udpPic');
    if (udpPic) {
        if (currentUser.profilePic) {
            udpPic.innerHTML = `<img src="${currentUser.profilePic}" alt="Profile">`;
        } else {
            udpPic.innerHTML = `<span>${initials}</span>`;
        }
    }

    const sidebarAvatar = document.getElementById('sidebarUserAvatar');
    if (sidebarAvatar) {
        if (currentUser.profilePic) {
            sidebarAvatar.innerHTML = `<img src="${currentUser.profilePic}" alt="Profile">`;
        } else {
            sidebarAvatar.textContent = initials;
        }
    }
}

// ================================================================
// ESCAPE HTML
// ================================================================
function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// ================================================================
// TAB SWITCHING
// ================================================================
function switchTab(tabName) {
    closeAllMailModals();
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });

    const targetTab = document.getElementById(`tab-${tabName}`);
    if (targetTab) targetTab.classList.add('active');

    document.querySelectorAll('.sidebar-nav a').forEach(link => {
        link.classList.remove('active');
    });
    const activeLink = document.querySelector(`.sidebar-nav a[onclick*="${tabName}"]`);
    if (activeLink) activeLink.classList.add('active');

    loadTabData(tabName);
}

function loadTabData(tabName) {
    switch(tabName) {
        case 'overview': loadOverview(); break;
        case 'users': loadUsers(); break;
        case 'password-requests': loadPasswordRequests(); break;
        case 'leadership': loadLeadership(); break;
        case 'content': loadSiteContent(); break;
        case 'audit': loadAuditLogs(); break;
        case 'about-us-manager': loadAboutUsContent(); break;
    }
}

// ================================================================
// SITE CONTENT SUB-TABS
// ================================================================
function switchContentSubTab(subtab, btnElement) {
    document.querySelectorAll('.content-subtab').forEach(el => {
        el.classList.remove('active');
    });

    document.querySelectorAll('.subtab-btn').forEach(btn => {
        btn.classList.remove('active');
    });

    const target = document.getElementById(`content-subtab-${subtab}`);
    if (target) target.classList.add('active');

    if (btnElement) btnElement.classList.add('active');

    switch(subtab) {
        case 'general': 
            loadSiteContent(); 
            break;
        case 'testimonials': 
            loadTestimonials(); 
            break;
        case 'news': 
            loadNews(); 
            break;
        case 'projects': 
            loadProjects(); 
            break;
        case 'hero': 
            loadHeroSlides();
            loadStats();
            break;
    }
}

// ================================================================
// 🆕 EXPORT USERS TO CSV (Excel) - FIXED
// ================================================================
async function exportUsersToCSV() {
    try {
        const users = await API.getUsers();

        if (!users || users.length === 0) {
            Toast.error('No users to export');
            return;
        }

        const headers = [
            'No', 'Full Name', 'Employee ID', 'Email', 
            'Phone', 'Role', 'Department', 'Status'
        ];

        const rows = users.map((user, index) => [
            index + 1,
            user.fullName || '',
            user.employeeId || '',
            user.email || '',
            user.phone || '',
            user.role || '',
            user.department || '',
            user.status || ''
        ]);

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        ].join('\n');

        const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        
        // HAPA NDIPO KOSA LILIKUWA: Ilikuwa haijakamilika
        link.href = url;
        link.setAttribute('download', 'MAK-DC-Users.csv'); 
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url); 
        
        Toast.success('Users exported successfully!');

    } catch (err) {
        console.error('Export error:', err);
        Toast.error('Failed to export users');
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

// ================================================================
// LOAD SITE CONTENT (MODERN EXECUTIVE VIEW + FILTER + PREVIEW)
// ================================================================
let siteContentCache = [];
let siteContentCat = 'all';

async function loadSiteContent() {
    const container = document.getElementById('contentContainer');
    if (!container) return;

    container.innerHTML = '<div class="loading-state">⏳ Loading content...</div>';

    try {
        const raw = await API.getSiteContent();
        const map = siteContentToMap(raw);
        siteContentCache = Object.entries(map);

        if (siteContentCache.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">🎨</span>
                    <div class="empty-title">No Website Content Found</div>
                    <div class="empty-desc" style="max-width:440px;margin:6px auto 18px;">
                        Jaza maudhui yote ya msingi ya tovuti yako (Hero, Who We Are, Vision, Mission, Values, Contacts) kwa kubofya mara moja.
                    </div>
                    <button type="button" onclick="seedDefaultSiteContent()" style="padding:11px 22px;border-radius:10px;border:none;background:linear-gradient(135deg,#0288D1,#01579B);color:#fff;font-weight:800;font-size:13px;cursor:pointer;box-shadow:0 6px 18px rgba(2,136,209,.25);">
                        📥 Import Default Website Content
                    </button>
                </div>
            `;
            return;
        }

        renderSiteContentTable();
    } catch (err) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">❌</span>
                <div class="empty-title">Failed to Load Content</div>
                <div class="empty-desc">${esc(err.message)}</div>
            </div>
        `;
    }
}

function setSiteContentCat(cat) {
    siteContentCat = cat;
    renderSiteContentTable();
}

function renderSiteContentTable() {
    const container = document.getElementById('contentContainer');
    if (!container) return;

    const q = (document.getElementById('scSearchInput')?.value || '').toLowerCase().trim();
    const cats = ['all', 'hero', 'about', 'home', 'contact', 'uongozi'];

    const filtered = siteContentCache.filter(([key, val]) => {
        const prefix = key.split('_')[0];
        if (siteContentCat !== 'all' && prefix !== siteContentCat) return false;
        if (q && !key.toLowerCase().includes(q) && !String(val || '').toLowerCase().includes(q)) return false;
        return true;
    });

    const toolbar = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 18px;background:#f8fafc;border-bottom:1px solid #e2e8f0;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${cats.map(c => `
                    <button type="button" onclick="setSiteContentCat('${c}')" style="padding:6px 13px;border-radius:99px;border:1.5px solid ${siteContentCat === c ? '#01579B' : '#cbd5e1'};background:${siteContentCat === c ? '#01579B' : '#fff'};color:${siteContentCat === c ? '#fff' : '#475569'};font-size:11.5px;font-weight:800;text-transform:uppercase;cursor:pointer;">
                        ${c === 'all' ? `All (${siteContentCache.length})` : c}
                    </button>
                `).join('')}
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <input type="search" id="scSearchInput" value="${esc(q)}" oninput="renderSiteContentTable()" placeholder="🔍 Search key or text..." style="padding:7px 12px;border:1.5px solid #cbd5e1;border-radius:9px;font-size:12.5px;min-width:200px;">
                <button type="button" onclick="seedDefaultSiteContent()" style="padding:7px 13px;border-radius:9px;border:1px solid #bae6fd;background:#f0f9ff;color:#01579B;font-size:12px;font-weight:800;cursor:pointer;">📥 Sync Defaults</button>
            </div>
        </div>
    `;

    if (filtered.length === 0) {
        container.innerHTML = toolbar + `
            <div class="empty-state">
                <span class="empty-icon">🔍</span>
                <div class="empty-title">No Matching Content</div>
                <div class="empty-desc">Hakuna kipengele kinacholingana na chaguo hili.</div>
            </div>
        `;
        return;
    }

    container.innerHTML = toolbar + `
        <table class="data-table">
            <thead>
                <tr>
                    <th>Section</th>
                    <th>Content Key</th>
                    <th>Display Value / Preview</th>
                    <th style="text-align:right;">Action</th>
                </tr>
            </thead>
            <tbody>
                ${filtered.map(([key, value]) => {
                    const section = key.split('_')[0];
                    const strVal = String(value || '');
                    const isImg = strVal.startsWith('data:image/') || /^https?:\/\/.+\.(jpg|jpeg|png|webp|gif)/i.test(strVal);
                    const isJson = strVal.startsWith('{') || strVal.startsWith('[');

                    const previewHtml = isImg
                        ? `<img src="${esc(strVal)}" alt="${esc(key)}" style="height:42px;width:72px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;">`
                        : isJson
                            ? `<span style="font-family:monospace;font-size:11.5px;color:#64748b;background:#f1f5f9;padding:3px 8px;border-radius:6px;">{ Structured JSON Data }</span>`
                            : `<div style="max-width:440px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#1e293b;font-size:13px;">${esc(strVal.replace(/<[^>]+>/g, ' '))}</div>`;

                    return `
                        <tr>
                            <td><span class="status-badge role-badge" style="text-transform:uppercase;">${esc(section)}</span></td>
                            <td>
                                <div style="font-family:monospace;font-size:12px;font-weight:800;color:#01579B;">${esc(key)}</div>
                                <div style="font-size:11px;color:#64748b;text-transform:capitalize;">${esc(key.replace(/_/g, ' '))}</div>
                            </td>
                            <td>${previewHtml}</td>
                            <td style="text-align:right;">
                                <button type="button" class="btn-icon edit" onclick="openEditContent('${esc(key)}')" title="Edit">✏</button>
                            </td>
                        </tr>
                    `;
                }).join('')}
            </tbody>
        </table>
    `;
}

// ================================================================
// LOAD AUDIT LOGS (MODERN HUMAN-READABLE EXECUTIVE VIEW)
// ================================================================
let auditLogsCache = [];
let auditFilterMode = 'all';

async function loadAuditLogs() {
    const container = document.getElementById('auditContainer');
    if (!container) return;

    container.innerHTML = '<div class="loading-state">⏳ Loading audit logs...</div>';

    try {
        const raw = await API.getAuditLogs();
        const list = Array.isArray(raw) ? raw : (raw?.logs || raw?.data || []);

        // Ondoa logi rudufu za kiufundi (mfano API:LOGIN:AUTH inapokuwa pamoja na LOGIN)
        auditLogsCache = list.filter(l => !/^API:LOGIN:AUTH$/i.test((l.action || '').trim()));
        renderAuditLogs();
    } catch (err) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">❌</span>
                <div class="empty-title">Failed to Load Audit Logs</div>
                <div class="empty-desc">${esc(err.message)}</div>
            </div>
        `;
    }
}

function setAuditFilter(mode) {
    auditFilterMode = mode;
    renderAuditLogs();
}

function formatAuditAction(action) {
    const a = String(action || '').toLowerCase();
    if (a.includes('activate')) return { label: 'Account Activated', icon: '✅', bg: '#dcfce7', color: '#15803d' };
    if (a.includes('login')) return { label: 'Signed In', icon: '🔐', bg: '#e0f2fe', color: '#01579B' };
    if (a.includes('create_user')) return { label: 'Created User Account', icon: '👤', bg: '#dcfce7', color: '#15803d' };
    if (a.includes('update_user')) return { label: 'Updated User Account', icon: '✏️', bg: '#fef3c7', color: '#b45309' };
    if (a.includes('password')) return { label: 'Changed Password', icon: '🔑', bg: '#fef3c7', color: '#b45309' };
    if (a.includes('delete')) return { label: action.replace(/^api:/i, '').replace(/[_:]+/g, ' '), icon: '🗑️', bg: '#fee2e2', color: '#b91c1c' };
    if (a.includes('create')) return { label: action.replace(/^api:/i, '').replace(/[_:]+/g, ' '), icon: '➕', bg: '#dcfce7', color: '#15803d' };
    if (a.includes('update')) return { label: action.replace(/^api:/i, '').replace(/[_:]+/g, ' '), icon: '🖊️', bg: '#fef3c7', color: '#b45309' };
    return { label: action.replace(/^api:/i, '').replace(/[_:]+/g, ' '), icon: '📋', bg: '#f1f5f9', color: '#334155' };
}

function renderAuditLogs() {
    const container = document.getElementById('auditContainer');
    if (!container) return;

    const q = (document.getElementById('auditSearchInput')?.value || '').toLowerCase().trim();

    const filtered = auditLogsCache.filter(log => {
        const act = (log.action || '').toLowerCase();
        if (auditFilterMode === 'login' && !act.includes('login')) return false;
        if (auditFilterMode === 'users' && !act.includes('user') && !act.includes('activate') && !act.includes('password')) return false;
        if (auditFilterMode === 'delete' && !act.includes('delete')) return false;

        if (q) {
            const u = usersCache.find(x => String(x.id) === String(log.userId));
            const hay = `${u?.fullName || ''} ${u?.role || ''} ${log.action || ''} ${log.entityType || ''} ${log.entityId || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const toolbar = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 18px;background:#f8fafc;border-bottom:1px solid #e2e8f0;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" onclick="setAuditFilter('all')" style="padding:6px 13px;border-radius:99px;border:1.5px solid ${auditFilterMode === 'all' ? '#01579B' : '#cbd5e1'};background:${auditFilterMode === 'all' ? '#01579B' : '#fff'};color:${auditFilterMode === 'all' ? '#fff' : '#475569'};font-size:12px;font-weight:700;cursor:pointer;">All (${auditLogsCache.length})</button>
                <button type="button" onclick="setAuditFilter('login')" style="padding:6px 13px;border-radius:99px;border:1.5px solid ${auditFilterMode === 'login' ? '#01579B' : '#cbd5e1'};background:${auditFilterMode === 'login' ? '#01579B' : '#fff'};color:${auditFilterMode === 'login' ? '#fff' : '#475569'};font-size:12px;font-weight:700;cursor:pointer;">🔐 Logins</button>
                <button type="button" onclick="setAuditFilter('users')" style="padding:6px 13px;border-radius:99px;border:1.5px solid ${auditFilterMode === 'users' ? '#01579B' : '#cbd5e1'};background:${auditFilterMode === 'users' ? '#01579B' : '#fff'};color:${auditFilterMode === 'users' ? '#fff' : '#475569'};font-size:12px;font-weight:700;cursor:pointer;">👥 Accounts &amp; Security</button>
                <button type="button" onclick="setAuditFilter('delete')" style="padding:6px 13px;border-radius:99px;border:1.5px solid ${auditFilterMode === 'delete' ? '#dc2626' : '#cbd5e1'};background:${auditFilterMode === 'delete' ? '#dc2626' : '#fff'};color:${auditFilterMode === 'delete' ? '#fff' : '#475569'};font-size:12px;font-weight:700;cursor:pointer;">🗑️ Deletions</button>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
                <input type="search" id="auditSearchInput" value="${esc(q)}" oninput="renderAuditLogs()" placeholder="🔍 Search user or action..." style="padding:7px 12px;border:1.5px solid #cbd5e1;border-radius:9px;font-size:12.5px;min-width:210px;">
                <button type="button" onclick="loadAuditLogs()" style="padding:7px 12px;border:1px solid #cbd5e1;background:#fff;border-radius:9px;font-size:12px;font-weight:700;cursor:pointer;">🔄</button>
            </div>
        </div>
    `;

    if (filtered.length === 0) {
        container.innerHTML = toolbar + `
            <div class="empty-state">
                <span class="empty-icon">📋</span>
                <div class="empty-title">No Matching Audit Logs</div>
                <div class="empty-desc">Hakuna kumbukumbu zinazolingana na chaguo hili.</div>
            </div>
        `;
        return;
    }

    container.innerHTML = toolbar + `
        <table class="data-table">
            <thead>
                <tr>
                    <th>Time</th>
                    <th>Performed By</th>
                    <th>Activity / Action</th>
                    <th>Target Record</th>
                    <th>Source / IP</th>
                </tr>
            </thead>
            <tbody>
                ${filtered.map(log => {
                    const matchedUser = usersCache.find(u => String(u.id) === String(log.userId));
                    const actorName = matchedUser ? matchedUser.fullName : (log.userName || (log.userId ? `User #${log.userId}` : 'System'));
                    const actorRole = matchedUser ? matchedUser.role : 'Automated';
                    const initials = actorName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
                    const meta = formatAuditAction(log.action);
                    const rawIp = (log.ipAddress || '').replace('::ffff:', '');
                    const displayIp = (rawIp === '::1' || rawIp === '127.0.0.1') ? 'Localhost' : (rawIp || '—');
                    const d = log.createdAt ? new Date(log.createdAt) : null;
                    const timeStr = d ? `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} · ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '—';

                    return `
                        <tr>
                            <td style="font-size:12px;color:#475569;white-space:nowrap;">${timeStr}</td>
                            <td>
                                <div style="display:flex;align-items:center;gap:9px;">
                                    <div style="width:32px;height:32px;border-radius:50%;background:#e0f2fe;color:#01579B;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:11.5px;flex-shrink:0;">${esc(initials)}</div>
                                    <div>
                                        <div style="font-weight:700;font-size:13px;color:#0f172a;">${esc(actorName)}</div>
                                        <div style="font-size:11px;color:#64748b;">${esc(actorRole)}</div>
                                    </div>
                                </div>
                            </td>
                            <td>
                                <span style="display:inline-flex;align-items:center;gap:5px;padding:4px 11px;border-radius:99px;background:${meta.bg};color:${meta.color};font-size:11.5px;font-weight:800;text-transform:capitalize;">
                                    ${meta.icon} ${esc(meta.label)}
                                </span>
                            </td>
                            <td style="font-size:12.5px;color:#334155;">
                                <strong style="text-transform:capitalize;">${esc(log.entityType || 'System')}</strong>
                                ${log.entityId && log.entityId !== 'n/a' ? `<span style="font-family:monospace;background:#f1f5f9;padding:2px 6px;border-radius:5px;margin-left:4px;font-size:11px;">#${esc(log.entityId)}</span>` : ''}
                            </td>
                            <td style="font-family:monospace;font-size:12px;color:#64748b;">${esc(displayIp)}</td>
                        </tr>
                    `;
                }).join('')}
            </tbody>
        </table>
    `;
}

async function seedDefaultSiteContent() {
    if (!confirm('Ingiza maudhui ya msingi yanayoendana na tovuti yako (Hero, Who We Are, Vision, Mission, Values, Contacts)?')) return;

    const defaults = [
        { key: 'company_name', value: 'MAK DC Investment Company Limited', category: 'general' },
        { key: 'company_subtitle', value: 'Quality service is our priority', category: 'general' },
        { key: 'hero_badge', value: 'Welcome to MAK DC Investment Company Limited', category: 'hero' },
        { key: 'hero_title', value: 'Quality Services Is Our Priority.', category: 'hero' },
        { key: 'hero_subtitle', value: "A trusted partner in quality concrete blocks, building materials, and services that support Tanzania's sustainable growth.", category: 'hero' },
        { key: 'about_company_name', value: 'MAK DC Investment Company Limited', category: 'about' },
        { key: 'about_company_subtitle', value: 'Together, we are building a stronger future and creating infrastructure that will serve generations to come...', category: 'about' },
        { key: 'about_description', value: '<p>MAK DC Investment Company Limited is a Special Purpose Vehicle (SPV) established by Makete District Council — a trusted partner in quality concrete blocks, building materials, and services that support Tanzania\'s sustainable growth.</p>', category: 'about' },
        { key: 'about_vision', value: "To become Tanzania's most trusted and innovative construction materials company, delivering excellence that builds stronger communities and sustainable futures.", category: 'about' },
        { key: 'about_mission', value: 'To provide high-quality construction materials and dependable services that empower builders, contractors, and communities to achieve their goals with confidence.', category: 'about' },
        { key: 'about_values', value: 'Quality, integrity, innovation, and customer focus. We are committed to excellence in every block we make and every service we deliver.', category: 'about' },
        { key: 'home_feature_1', value: 'Quality concrete blocks & building materials', category: 'home' },
        { key: 'home_feature_2', value: 'Trusted by builders & contractors', category: 'home' },
        { key: 'home_feature_3', value: 'Reliable delivery & customer-focused', category: 'home' },
        { key: 'contact_address', value: 'Makete District Council SPV, Makete, Njombe, Tanzania', category: 'contact' },
        { key: 'contact_phone', value: '+255 754 123 456', category: 'contact' },
        { key: 'contact_phone_2', value: '+255 655 123 456', category: 'contact' },
        { key: 'contact_email', value: 'info@makdc.co.tz', category: 'contact' },
        { key: 'contact_hours', value: 'Mon - Sat: 8:00 AM - 6:00 PM', category: 'contact' },
        { key: 'about_stat_1_number', value: '2025', category: 'about' },
        { key: 'about_stat_1_label', value: 'Mwaka wa Kuanzishwa', category: 'about' },
        { key: 'about_stat_1_desc', value: 'Kampuni ilianzishwa kufuatia mwongozo wa Serikali wa SPV.', category: 'about' },
        { key: 'about_stat_2_number', value: '9+', category: 'about' },
        { key: 'about_stat_2_label', value: 'Miradi ya Kimkakati', category: 'about' },
        { key: 'about_stat_2_desc', value: 'Miradi inayolenga kuongeza mapato na huduma kwa wananchi.', category: 'about' },
        { key: 'about_stat_3_number', value: '100%', category: 'about' },
        { key: 'about_stat_3_label', value: 'Uadilifu na Ubora', category: 'about' },
        { key: 'about_stat_3_desc', value: 'Tunajitolea kutoa huduma bora kwa viwango vya kimataifa.', category: 'about' }
    ];
    try {
        const existing = siteContentToMap(await API.getSiteContent());
        let added = 0;
        for (const item of defaults) {
            if (!existing[item.key]) {
                await API.updateSiteContent(item.key, item.value);
                added++;
            }
        }
        Toast.success(added ? `✅ Maudhui ${added} yameingizwa na kuoanishwa na tovuti!` : 'Maudhui yote tayari yapo.');
        loadSiteContent();
        loadAboutUsContent();
    } catch (err) {
        Toast.error('Imeshindwa kuingiza maudhui: ' + err.message);
    }
}

// ================================================================
// USER MANAGEMENT
// ================================================================
function openAddUserModal() {
    ['newUserName', 'newUserEmail', 'newUserDepartment',
     'newUserPhone', 'newUserEmployeeId'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    setEl('newUserRole', '');

    const status = document.getElementById('addUserStatus');
    if (status) {
        status.className = 'status-msg';
        status.textContent = '';
    }

    showModal('addUserModal');
}

async function saveNewUser() {
    const statusDiv = document.getElementById('addUserStatus');

    const userData = {
        fullName: document.getElementById('newUserName').value.trim(),
        email: document.getElementById('newUserEmail').value.trim(),
        role: document.getElementById('newUserRole').value,
        department: document.getElementById('newUserDepartment').value.trim(),
        phone: document.getElementById('newUserPhone').value.trim(),
        employeeId: document.getElementById('newUserEmployeeId').value.trim()
    };

    if (!userData.fullName || !userData.email || !userData.role) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Please fill all required fields';
        return;
    }

    const saveBtn = document.querySelector('#addUserModal .btn-submit');
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '⏳ Creating...'; }

    try {
        const res = await API.createUser(userData);
        const sent = res?.emailSent !== false;
        statusDiv.className = sent ? 'status-msg success' : 'status-msg error';
        statusDiv.textContent = sent
            ? `✓ User created. Activation email sent to ${userData.email}`
            : '⚠ User created, but the email could not be sent. Use the 📧 button to resend.';

        setTimeout(() => {
            closeModal('addUserModal');
            loadUsers();
            if (sent) Toast.success('User created. Activation email sent!');
            else Toast.warning('User created, but the activation email failed. Use "Resend".');
        }, sent ? 1200 : 2200);
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
    } finally {
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '💾 Save User'; }
    }
}
async function loadUsers(forceFresh = false) {
    const container = document.getElementById('usersContainer');
    if (!container) return;

    if (!forceFresh && usersCache.length > 0) {
        renderUsersTable(usersCache);
    } else {
        container.innerHTML = '<div class="loading-state">⏳ Loading users...</div>';
    }

    try {
        const raw = await API.get('/users');
        const users = Array.isArray(raw) ? raw : (raw?.users || raw?.data || []);
        usersCache = users;
        renderUsersTable(users);
    } catch (err) {
        if (!usersCache.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">❌</span>
                    <div class="empty-title">Failed to Load Users</div>
                    <div class="empty-desc">${esc(err.message)}</div>
                </div>
            `;
        }
    }
}

function renderUsersTable(users) {
    const container = document.getElementById('usersContainer');
    if (!container) return;

    setEl('navUsersBadge', users.length);

    if (!users || users.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">👥</span>
                <div class="empty-title">No Users Found</div>
                <div class="empty-desc">Click "Add User" to create one.</div>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>#</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Department</th>
                    <th>Status</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${users.map((user, index) => {
                    const isPending = user.status === 'Pending';
                    const statusHtml = isPending
                        ? `<span class="status-badge pending" style="background:rgba(245,158,11,0.15);color:#b45309;">⏳ Pending Activation</span>`
                        : `<span class="status-badge ${esc((user.status || 'active').toLowerCase())}">${esc(user.status || 'Active')}</span>`;

                    return `
                        <tr>
                            <td><strong>${String(index + 1).padStart(2, '0')}</strong></td>
                            <td>
                                <div style="font-weight:700;">${esc(user.fullName)}</div>
                                <div style="font-size:11px;color:#64748b;font-family:monospace;">${esc(user.employeeId || 'N/A')}</div>
                            </td>
                            <td>${esc(user.email)}</td>
                            <td><span class="status-badge role-badge">${esc(user.role)}</span></td>
                            <td>${esc(user.department || 'N/A')}</td>
                            <td>${statusHtml}</td>
                            <td style="white-space:nowrap;">
                                ${isPending ? `<button type="button" class="btn-icon" onclick="resendActivation(${user.id}, '${esc(user.email)}')" title="Resend activation email" style="background:rgba(245,158,11,0.12);color:#b45309;border:1px solid rgba(245,158,11,0.35);margin-right:4px;">📧</button>` : ''}
                                ${user.status === 'Active' ? `<button type="button" class="btn-icon" onclick="sendResetLink(${user.id})" title="Send password reset link" style="margin-right:4px;">🔑</button>` : ''}
                                <button type="button" class="btn-icon view" onclick="openViewUserModal(${user.id})" title="View Profile" style="background:rgba(59,130,246,0.1);color:#3b82f6;border:1px solid rgba(59,130,246,0.2);margin-right:4px;">👁️</button>
                                <button type="button" class="btn-icon edit" onclick="openEditUserModal(${user.id})" title="Edit">✏</button>
                                <button type="button" class="btn-icon delete" onclick="deleteUser(${user.id}, '${esc(user.fullName)}')" title="Delete">🗑</button>
                            </td>
                        </tr>
                    `;
                }).join('')}
            </tbody>
        </table>
    `;
}

// ================================================================
// VIEW USER PROFILE (INSTANT — ZERO NETWORK DELAY)
// ================================================================
function openViewUserModal(userId) {
    const user = usersCache.find(u => String(u.id) === String(userId));
    if (!user) {
        Toast.error('User not found');
        return;
    }

    setEl('viewUserName', user.fullName);
    setEl('viewUserEmail', user.email || '—');
    setEl('viewUserPhone', user.phone || '—');
    setEl('viewUserDept', user.department || '—');
    setEl('viewUserEmpId', user.employeeId || '—');

    const roleBadge = document.getElementById('viewUserRoleBadge');
    if (roleBadge) roleBadge.textContent = user.role || 'User';

    const statusEl = document.getElementById('viewUserStatus');
    if (statusEl) {
        if (user.status === 'Active') {
            statusEl.innerHTML = '✅ ACTIVE';
            statusEl.style.color = '#16a34a';
        } else if (user.status === 'Pending') {
            statusEl.innerHTML = '⏳ PENDING ACTIVATION';
            statusEl.style.color = '#b45309';
        } else {
            statusEl.innerHTML = '⏸ INACTIVE';
            statusEl.style.color = '#dc2626';
        }
    }

    const avatarEl = document.getElementById('viewUserAvatar');
    if (avatarEl) {
        if (user.profilePic) {
            avatarEl.innerHTML = `<img src="${user.profilePic}" style="width:100%;height:100%;object-fit:cover;">`;
        } else {
            const initials = (user.fullName || 'U').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
            avatarEl.innerHTML = `<span>${initials}</span>`;
        }
    }

    showModal('viewUserModal');
}

// ================================================================
// EDIT USER MODAL (INSTANT — ZERO NETWORK DELAY)
// ================================================================
function openEditUserModal(userId) {
    const user = usersCache.find(u => String(u.id) === String(userId));
    if (!user) {
        Toast.error('User not found');
        return;
    }

    setEl('editUserId', user.id);
    setEl('editUserName', user.fullName);
    setEl('editUserEmail', user.email);
    setEl('editUserPassword', '');

    let userRole = user.role;
    if (userRole === 'Super Admin' || userRole === 'superadmin') userRole = 'SuperAdmin';
    setEl('editUserRole', userRole);

    setEl('editUserDepartment', user.department || '');
    setEl('editUserPhone', user.phone || '');
    setEl('editUserEmployeeId', user.employeeId || '');

    const userStatus = ['Inactive', 'Pending'].includes(user.status) ? user.status : 'Active';
    setEl('editUserStatus', userStatus);

    const isPending = user.status === 'Pending';
    const emailInput = document.getElementById('editUserEmail');
    if (emailInput) {
        emailInput.readOnly = !isPending;
        emailInput.style.background = isPending ? '' : '#f1f5f9';
        emailInput.title = isPending ? '' : 'Email can only be changed while the account is Pending';
    }
    const statusSel = document.getElementById('editUserStatus');
    if (statusSel) statusSel.disabled = isPending;
    const emailHint = document.getElementById('editUserEmailHint');
    if (emailHint) {
        emailHint.textContent = isPending
            ? '⏳ Account not activated yet. If you change the email, a new activation link is sent to the new address.'
            : '';
        emailHint.style.display = isPending ? 'block' : 'none';
    }

    const status = document.getElementById('editUserStatusMsg');
    if (status) {
        status.className = 'status-msg';
        status.textContent = '';
    }

    showModal('editUserModal');
}

async function saveEditUser() {
    const statusDiv = document.getElementById('editUserStatusMsg');
    const userId = document.getElementById('editUserId').value;

    const data = {
        fullName: document.getElementById('editUserName').value.trim(),
        email: document.getElementById('editUserEmail').value.trim(),
        role: document.getElementById('editUserRole').value,
        department: document.getElementById('editUserDepartment').value.trim(),
        phone: document.getElementById('editUserPhone').value.trim(),
        employeeId: document.getElementById('editUserEmployeeId').value.trim()
    };

    const statusValue = document.getElementById('editUserStatus').value;
    if (statusValue !== 'Pending') data.status = statusValue;

    const password = document.getElementById('editUserPassword').value;
    if (password) data.password = password;

    if (!data.fullName || !data.email || !data.role) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Name, Email, and Role are required';
        return;
    }

    const saveBtn = document.querySelector('#editUserModal .btn-submit');
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '⏳ Updating...'; }

    try {
        const res = await API.updateUser(userId, data);
        const idx = usersCache.findIndex(u => String(u.id) === String(userId));
        if (idx >= 0) usersCache[idx] = { ...usersCache[idx], ...data };

        closeModal('editUserModal');
        renderUsersTable(usersCache);
        Toast.success(res?.message || 'User updated successfully!');
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
        Toast.error('Failed to update user');
    } finally {
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '💾 Update User'; }
    }
}

async function resendActivation(userId, email) {
    if (!confirm(`Send a new activation email to ${email}? The previous link will stop working.`)) return;

    try {
        const res = await API.post(`/users/${userId}/resend-activation`, {});
        Toast.success(res?.message || 'Activation email sent');
    } catch (err) {
        Toast.error('Failed: ' + err.message);
    }
}

async function deleteUser(userId, userName) {
    if (!confirm(`Delete user "${userName}"? This cannot be undone.`)) return;

    try {
        await API.deleteUser(userId);
        usersCache = usersCache.filter(u => String(u.id) !== String(userId));
        renderUsersTable(usersCache);
        Toast.success('User deleted successfully');
    } catch (err) {
        Toast.error('Failed to delete user: ' + err.message);
    }
}

// ================================================================
// SITE CONTENT MANAGEMENT
// ================================================================
async function openEditContent(key) {
    currentContentKey = key;

    try {
        const content = await API.getSiteContent();
        currentContentValue = content[key] || '';
    } catch (err) {
        currentContentValue = '';
    }

    setEl('editContentKey', key);
    setEl('editContentValue', currentContentValue);
    setEl('editContentCategory', key.split('_')[0]);

    const status = document.getElementById('editContentStatus');
    if (status) {
        status.className = 'status-msg';
        status.textContent = '';
    }

    showModal('editContentModal');
}

async function saveContentChanges() {
    const statusDiv = document.getElementById('editContentStatus');
    const newValue = document.getElementById('editContentValue').value.trim();

    if (!newValue) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Value cannot be empty';
        return;
    }

    try {
        await API.updateSiteContent(currentContentKey, newValue);
        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Content updated successfully!';

        setTimeout(() => {
            closeModal('editContentModal');
            loadSiteContent();
            Toast.success('Content updated!');
        }, 1000);
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
    }
}

// ================================================================
// ADD NEW CONTENT
// ================================================================
function openAddContentModal() {
    setEl('newContentKey', '');
    setEl('newContentValue', '');
    setEl('newContentCategory', '');

    const status = document.getElementById('addContentStatus');
    if (status) {
        status.className = 'status-msg';
        status.textContent = '';
    }

    showModal('addContentModal');
}

async function saveNewContent() {
    const statusDiv = document.getElementById('addContentStatus');

    const key = document.getElementById('newContentKey').value.trim();
    const textValue = document.getElementById('newContentValue').value.trim();
    const imageBase64 = document.getElementById('newContentImageBase64').value; // 🆕

    // 🆕 Kama kuna picha, tumia picha. Kama hakuna, tumia maandishi.
    const finalValue = imageBase64 ? imageBase64 : textValue;

    if (!key || !finalValue) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Key na Value (au Picha) zinahitajika';
        return;
    }

    if (!/^[a-z0-9_]+$/.test(key)) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Key iwe na herufi ndogo, namba, na underscore pekee';
        return;
    }

    const saveBtn = document.querySelector('#addContentModal .btn-submit');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '⏳ Saving...';
    }

    try {
        await API.updateSiteContent(key, finalValue); // Tumia finalValue

        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Content imeongezwa!';

        setTimeout(() => {
            closeModal('addContentModal');
            loadSiteContent();
            Toast.success('✅ Content imeongezwa!');
            // Safisha fomu
            document.getElementById('newContentImageBase64').value = '';
            document.getElementById('newContentImageName').textContent = 'Hakuna picha iliyochaguliwa';
        }, 800);

    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Save Content';
        }
    }
}
// ================================================================
// LEADERSHIP & BOARD MANAGEMENT
// Categories: ceo | management | board  (shown on uongozi.html)
// ================================================================
let leadersCache = [];
let leaderGroups = {};       // { leaderId: category }  (backup copy kept in site content: uongozi_groups)
let leaderFilter = 'all';

const LEADER_CATEGORY_LABELS = {
    ceo: '⭐ CEO',
    management: '👥 Management',
    board: '🏛️ Board'
};

const LEADERSHIP_SETTING_FIELDS = {
    uongozi_hero_badge: 'ls_hero_badge',
    uongozi_hero_title: 'ls_hero_title',
    uongozi_hero_subtitle: 'ls_hero_subtitle',
    uongozi_mgmt_tab: 'ls_mgmt_tab',
    uongozi_board_tab: 'ls_board_tab',
    uongozi_mgmt_title: 'ls_mgmt_title',
    uongozi_mgmt_subtitle: 'ls_mgmt_subtitle',
    uongozi_board_title: 'ls_board_title',
    uongozi_board_subtitle: 'ls_board_subtitle'
};

const DEFAULT_LEADERS = [
    {
        "fullName": "Eng. Michael John",
        "role": "Chief Executive Officer (CEO)",
        "photo": "https://images.unsplash.com/photo-1556157382-97eda2d62296?auto=format&fit=crop&q=80&w=400",
        "bio": "Eng. Michael John is a visionary leader with over 15 years of experience in the construction and manufacturing sector. He drives the company's strategic direction, ensuring innovation and operational excellence. Under his leadership, MAK DC has expanded its market share and embraced sustainable building practices.",
        "category": "ceo",
        "order": 1
    },
    {
        "fullName": "Sarah Mwakyusa",
        "role": "Head of Sales & Marketing",
        "photo": "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&q=80&w=400",
        "bio": "Sarah is a dynamic marketing strategist who leads our sales team with a customer-first approach. She has been instrumental in building strong relationships with contractors and developers, driving consistent revenue growth and expanding our brand presence across Tanzania.",
        "category": "management",
        "order": 2
    },
    {
        "fullName": "James Kimaro",
        "role": "Head of Operations",
        "photo": "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=400",
        "bio": "James oversees the entire supply chain, from production to delivery. His expertise in logistics and process optimization ensures that our clients receive high-quality materials on time, every time. He is committed to maintaining safety and efficiency in all operations.",
        "category": "management",
        "order": 3
    },
    {
        "fullName": "Grace Mushi",
        "role": "Head of Finance",
        "photo": "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?auto=format&fit=crop&q=80&w=400",
        "bio": "Grace is a seasoned financial expert responsible for the company's fiscal health. She manages budgets, investments, and financial planning, ensuring that MAK DC remains financially stable and capable of funding its growth initiatives.",
        "category": "management",
        "order": 4
    },
    {
        "fullName": "John Mwita",
        "role": "Chairman of the Board",
        "photo": "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=400",
        "bio": "John brings over 20 years of experience in the construction industry and strategic leadership. As Chairman, he guides the Board in setting the long-term vision and ensuring corporate governance. His mentorship has been pivotal in MAK DC's journey to becoming a trusted name in Tanzania.",
        "category": "board",
        "order": 5
    },
    {
        "fullName": "Amina Said",
        "role": "Managing Director",
        "photo": "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=400",
        "bio": "Amina oversees daily operations, ensuring that our commitment to quality and customer satisfaction is upheld across all departments. She bridges the gap between the Board's strategy and operational execution, fostering a culture of excellence and accountability.",
        "category": "board",
        "order": 6
    },
    {
        "fullName": "David Mushi",
        "role": "Finance Director",
        "photo": "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&q=80&w=400",
        "bio": "David manages the financial strategy and ensures the company's resources are used efficiently to drive growth and stability. He brings a wealth of experience in corporate finance and risk management, helping MAK DC make sound investment decisions.",
        "category": "board",
        "order": 7
    },
    {
        "fullName": "Grace Kimaro",
        "role": "Operations Director",
        "photo": "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&q=80&w=400",
        "bio": "Grace is responsible for the supply chain, logistics, and ensuring that all projects are executed smoothly from start to finish. She ensures operational efficiency and high standards across all MAK DC projects.",
        "category": "board",
        "order": 8
    }
];

function inferLeaderCategory(l) {
    const r = String(l.role || '').toLowerCase();
    if (/\b(ceo|chief executive)\b|mkurugenzi mtendaji/.test(r)) return 'ceo';
    if (/board|chairman|chairperson|director|mwenyekiti|bodi|mjumbe/.test(r)) return 'board';
    return 'management';
}

function getLeaderCategory(l) {
    const c = l.category || leaderGroups[l.id] || leaderGroups[String(l.id)];
    return LEADER_CATEGORY_LABELS[c] ? c : inferLeaderCategory(l);
}

function siteContentToMap(content) {
    const map = {};
    if (Array.isArray(content)) content.forEach(i => { map[i.key] = i.value; });
    else if (content && typeof content === 'object') Object.assign(map, content);
    return map;
}

async function loadLeaderSettingsMap() {
    try {
        const map = siteContentToMap(await API.getSiteContent());
        try { leaderGroups = JSON.parse(map.uongozi_groups || '{}') || {}; } catch (_) { leaderGroups = {}; }
        return map;
    } catch (err) {
        console.warn('Leadership settings not loaded:', err.message);
        leaderGroups = {};
        return {};
    }
}

async function persistLeaderGroups() {
    try {
        await API.updateSiteContent('uongozi_groups', JSON.stringify(leaderGroups));
    } catch (err) {
        console.warn('Could not save leader groups:', err.message);
    }
}

function sameId(a, b) { return String(a) === String(b); }

function leaderPayload(l, overrides = {}) {
    return {
        fullName: l.fullName,
        role: l.role,
        bio: l.bio || '',
        photo: l.photo || '',
        email: l.email || '',
        phone: l.phone || '',
        linkedin: l.linkedin || '',
        order: l.order || 0,
        isActive: l.isActive !== false,
        category: getLeaderCategory(l),
        ...overrides
    };
}

function leaderInitials(name) {
    return String(name || '?').trim().split(/\s+/).map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

async function loadLeadership() {
    const container = document.getElementById('leadershipContainer');
    if (!container) return;

    container.innerHTML = '<div class="loading-state">⏳ Loading leadership...</div>';

    try {
        const [leaders] = await Promise.all([API.getLeadershipAdmin(), loadLeaderSettingsMap()]);
        leadersCache = (leaders || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
        setEl('navLeadershipBadge', leadersCache.length);
        renderLeadership();
    } catch (err) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">❌</span>
                <div class="empty-title">Failed to Load Leadership</div>
                <div class="empty-desc">${esc(err.message)}</div>
            </div>
        `;
    }
}

function setLeaderFilter(cat) {
    leaderFilter = cat;
    document.querySelectorAll('#leadershipFilters .lead-chip').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.cat === cat);
    });
    renderLeadership();
}

function renderLeadership() {
    const container = document.getElementById('leadershipContainer');
    if (!container) return;

    // Stats
    const count = c => leadersCache.filter(l => getLeaderCategory(l) === c).length;
    const inactive = leadersCache.filter(l => l.isActive === false).length;
    const stats = document.getElementById('leadershipStats');
    if (stats) {
        stats.innerHTML = `
            <div class="lead-stat"><div class="num">${leadersCache.length}</div><div class="lbl">Total</div></div>
            <div class="lead-stat gold"><div class="num">${count('ceo')}</div><div class="lbl">CEO</div></div>
            <div class="lead-stat"><div class="num">${count('management')}</div><div class="lbl">Management</div></div>
            <div class="lead-stat"><div class="num">${count('board')}</div><div class="lbl">Board</div></div>
            <div class="lead-stat gold"><div class="num">${inactive}</div><div class="lbl">Hidden</div></div>
        `;
    }

    const list = leaderFilter === 'all'
        ? leadersCache
        : leadersCache.filter(l => getLeaderCategory(l) === leaderFilter);

    if (list.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">👔</span>
                <div class="empty-title">No Leaders Found</div>
                <div class="empty-desc">Click "Add Leader", or "Import Defaults" to load the existing CEO, Management and Board members.</div>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>#</th>
                    <th>Name</th>
                    <th>Group</th>
                    <th>Role</th>
                    <th>Order</th>
                    <th>Status</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${list.map((leader, index) => {
                    const cat = getLeaderCategory(leader);
                    const bio = leader.bio || '';
                    const active = leader.isActive !== false;
                    return `
                    <tr>
                        <td><strong>${String(index + 1).padStart(2, '0')}</strong></td>
                        <td>
                            <div class="lead-person">
                                <div class="lead-thumb">${leader.photo ? `<img src="${esc(leader.photo)}" alt="">` : esc(leaderInitials(leader.fullName))}</div>
                                <div>
                                    <div style="font-weight:700;">${esc(leader.fullName)}</div>
                                    <div style="font-size:11px;color:#64748b;">${esc(bio.slice(0, 50))}${bio.length > 50 ? '...' : ''}</div>
                                </div>
                            </div>
                        </td>
                        <td><span class="cat-badge ${cat}">${LEADER_CATEGORY_LABELS[cat]}</span></td>
                        <td><span class="status-badge role-badge">${esc(leader.role)}</span></td>
                        <td>
                            <span class="lead-order-cell">
                                ${leader.order || 0}
                                <span class="lead-order-btns">
                                    <button onclick="moveLeader('${leader.id}', -1)" title="Move up">▲</button>
                                    <button onclick="moveLeader('${leader.id}', 1)" title="Move down">▼</button>
                                </span>
                            </span>
                        </td>
                        <td>
                            <span class="status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Hidden'}</span>
                        </td>
                        <td>
                            <button class="btn-icon toggle" onclick="toggleLeaderActive('${leader.id}')" title="${active ? 'Hide from website' : 'Show on website'}">${active ? '👁' : '🚫'}</button>
                            <button class="btn-icon edit" onclick="openEditLeaderModal('${leader.id}')" title="Edit">✏</button>
                            <button class="btn-icon delete" onclick="deleteLeader('${leader.id}')" title="Delete">🗑</button>
                        </td>
                    </tr>`;
                }).join('')}
            </tbody>
        </table>
    `;
}

function openAddLeaderModal() {
    currentLeaderId = null;
    const cat = LEADER_CATEGORY_LABELS[leaderFilter] ? leaderFilter : 'management';
    const sameGroup = leadersCache.filter(l => getLeaderCategory(l) === cat);
    const nextOrder = sameGroup.reduce((m, l) => Math.max(m, l.order || 0), 0) + 1;

    setEl('leaderModalTitle', '➕ Add Leader');
    setEl('leaderFullName', '');
    setEl('leaderRole', '');
    setEl('leaderCategory', cat);
    setEl('leaderBio', '');
    setEl('leaderEmail', '');
    setEl('leaderPhone', '');
    setEl('leaderLinkedin', '');
    setEl('leaderOrder', nextOrder);
    setEl('leaderIsActive', 'true');
    removeLeaderPhoto();

    const status = document.getElementById('leaderStatus');
    if (status) { status.className = 'status-msg'; status.textContent = ''; }

    showModal('leaderModal');
}

async function openEditLeaderModal(id) {
    currentLeaderId = id;
    setEl('leaderModalTitle', '🖋️ Edit Leader');

    try {
        let leader = leadersCache.find(l => sameId(l.id, id));
        if (!leader) {
            const leaders = await API.getLeadershipAdmin();
            leader = (leaders || []).find(l => sameId(l.id, id));
        }
        if (!leader) { Toast.error('Leader not found'); return; }

        setEl('leaderFullName', leader.fullName);
        setEl('leaderRole', leader.role);
        setEl('leaderCategory', getLeaderCategory(leader));
        setEl('leaderBio', leader.bio || '');
        setEl('leaderEmail', leader.email || '');
        setEl('leaderPhone', leader.phone || '');
        setEl('leaderLinkedin', leader.linkedin || '');
        setEl('leaderOrder', leader.order || 0);
        setEl('leaderIsActive', leader.isActive !== false ? 'true' : 'false');
        setLeaderPhotoPreview(leader.photo || '');

        const status = document.getElementById('leaderStatus');
        if (status) { status.className = 'status-msg'; status.textContent = ''; }

        showModal('leaderModal');
    } catch (err) {
        Toast.error('Failed to load leader: ' + err.message);
    }
}

async function saveLeader() {
    const statusDiv = document.getElementById('leaderStatus');

    const data = {
        fullName: document.getElementById('leaderFullName').value.trim(),
        role: document.getElementById('leaderRole').value.trim(),
        category: document.getElementById('leaderCategory').value,
        bio: document.getElementById('leaderBio').value.trim(),
        photo: document.getElementById('leaderPhoto').value || '',
        email: document.getElementById('leaderEmail').value.trim(),
        phone: document.getElementById('leaderPhone').value.trim(),
        linkedin: document.getElementById('leaderLinkedin').value.trim(),
        order: parseInt(document.getElementById('leaderOrder').value) || 0,
        isActive: document.getElementById('leaderIsActive').value === 'true'
    };

    if (!data.fullName || !data.role) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Full Name and Role are required';
        return;
    }

    const saveBtn = document.querySelector('#leaderModal .btn-submit');
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '⏳ Saving...'; }

    try {
        let savedId = currentLeaderId;
        if (currentLeaderId) {
            await API.updateLeadership(currentLeaderId, data);
            Toast.success('✅ Leader updated!');
        } else {
            const res = await API.createLeadership(data);
            savedId = res?.id ?? res?.data?.id ?? res?.leader?.id ?? res?.leadership?.id ?? null;
            Toast.success('✅ Leader created!');
        }

        // Keep the category backup in sync (works even if the backend ignores "category")
        if (savedId !== null && savedId !== undefined && leaderGroups[savedId] !== data.category) {
            leaderGroups[savedId] = data.category;
            await persistLeaderGroups();
        }

        if (data.category === 'ceo' && data.isActive) {
            const otherCeo = leadersCache.some(l => !sameId(l.id, savedId) && l.isActive !== false && getLeaderCategory(l) === 'ceo');
            if (otherCeo) Toast.warning('There is another CEO — only the first one (by order) is shown at the top.');
        }

        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Saved successfully!';

        setTimeout(() => {
            closeModal('leaderModal');
            loadLeadership();
        }, 800);
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
        Toast.error('Failed to save');
    } finally {
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '💾 Save Leader'; }
    }
}

async function toggleLeaderActive(id) {
    const leader = leadersCache.find(l => sameId(l.id, id));
    if (!leader) return;
    const nextActive = leader.isActive === false;
    try {
        await API.updateLeadership(leader.id, leaderPayload(leader, { isActive: nextActive }));
        Toast.success(nextActive ? 'Leader is now visible on the website' : 'Leader hidden from the website');
        loadLeadership();
    } catch (err) {
        Toast.error('Failed: ' + err.message);
    }
}

async function moveLeader(id, direction) {
    const leader = leadersCache.find(l => sameId(l.id, id));
    if (!leader) return;
    const cat = getLeaderCategory(leader);
    const group = leadersCache.filter(l => getLeaderCategory(l) === cat);
    const idx = group.findIndex(l => sameId(l.id, id));
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= group.length) return;

    // Move the person in the list, then renumber the whole group 1..n
    const reordered = group.slice();
    [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
    const updates = reordered
        .map((l, i) => ({ l, order: i + 1 }))
        .filter(x => (x.l.order || 0) !== x.order);

    try {
        await Promise.all(updates.map(x => API.updateLeadership(x.l.id, leaderPayload(x.l, { order: x.order }))));
        loadLeadership();
    } catch (err) {
        Toast.error('Failed to reorder: ' + err.message);
    }
}

async function deleteLeader(id) {
    const leader = leadersCache.find(l => sameId(l.id, id));
    const name = leader ? leader.fullName : 'this leader';
    if (!confirm(`Delete leader "${name}"? This cannot be undone.`)) return;

    try {
        await API.deleteLeadership(id);
        Toast.success('Leader deleted successfully');
        if (leaderGroups[id] !== undefined) {
            delete leaderGroups[id];
            await persistLeaderGroups();
        }
        loadLeadership();
    } catch (err) {
        Toast.error('Failed to delete: ' + err.message);
    }
}

// Import the original CEO / Management / Board profiles (skips names that already exist)
async function seedDefaultLeadership() {
    if (!confirm('Import the default CEO, Management and Board profiles? Names that already exist will be skipped. You can edit or delete them afterwards.')) return;

    const existing = new Set(leadersCache.map(l => String(l.fullName || '').trim().toLowerCase()));
    let created = 0, failed = 0, groupsChanged = false;

    for (const item of DEFAULT_LEADERS) {
        if (existing.has(item.fullName.trim().toLowerCase())) continue;
        try {
            const res = await API.createLeadership({ ...item, email: '', phone: '', linkedin: '', isActive: true });
            const newId = res?.id ?? res?.data?.id ?? res?.leader?.id ?? res?.leadership?.id ?? null;
            if (newId !== null && newId !== undefined) { leaderGroups[newId] = item.category; groupsChanged = true; }
            created++;
        } catch (err) {
            failed++;
            console.warn('Import failed for', item.fullName, err.message);
        }
    }

    if (groupsChanged) await persistLeaderGroups();

    if (created) Toast.success(`✅ ${created} leader(s) imported`);
    else if (!failed) Toast.info('Nothing to import — all default leaders already exist');
    if (failed) Toast.error(`${failed} leader(s) failed to import`);
    loadLeadership();
}

// ---------- Page settings (texts shown on uongozi.html) ----------
async function openLeadershipSettings() {
    const map = await loadLeaderSettingsMap();
    Object.entries(LEADERSHIP_SETTING_FIELDS).forEach(([key, fieldId]) => {
        const el = document.getElementById(fieldId);
        if (el) el.value = map[key] || '';
    });
    const status = document.getElementById('leadershipSettingsStatus');
    if (status) { status.className = 'status-msg'; status.textContent = ''; }
    showModal('leadershipSettingsModal');
}

async function saveLeadershipSettings() {
    const status = document.getElementById('leadershipSettingsStatus');
    const saveBtn = document.querySelector('#leadershipSettingsModal .btn-submit');
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '⏳ Saving...'; }

    try {
        const current = siteContentToMap(await API.getSiteContent());
        const jobs = [];
        Object.entries(LEADERSHIP_SETTING_FIELDS).forEach(([key, fieldId]) => {
            const value = (document.getElementById(fieldId)?.value || '').trim();
            if (value && value !== (current[key] || '')) jobs.push(API.updateSiteContent(key, value));
        });
        await Promise.all(jobs);

        status.className = 'status-msg success';
        status.textContent = jobs.length ? `✓ ${jobs.length} setting(s) saved!` : '✓ Nothing changed';
        Toast.success('✅ Page settings saved');
        setTimeout(() => closeModal('leadershipSettingsModal'), 700);
    } catch (err) {
        status.className = 'status-msg error';
        status.textContent = '⚠ ' + err.message;
        Toast.error('Failed to save settings');
    } finally {
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '💾 Save Settings'; }
    }
}

function handleLeaderPhotoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
        Toast.error('Image too large (max 2MB)');
        event.target.value = '';
        return;
    }

    if (!file.type.startsWith('image/')) {
        Toast.error('Please select an image file');
        event.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const base64 = e.target.result;
        document.getElementById('leaderPhoto').value = base64;
        document.getElementById('leaderPhotoPreview').innerHTML = `<img src="${base64}" alt="Preview">`;
    };
    reader.readAsDataURL(file);
}

function removeLeaderPhoto() {
    document.getElementById('leaderPhoto').value = '';
    document.getElementById('leaderPhotoInput').value = '';
    document.getElementById('leaderPhotoPreview').innerHTML = '<span>📷</span>';
}

function setLeaderPhotoPreview(photo) {
    const preview = document.getElementById('leaderPhotoPreview');
    const hiddenInput = document.getElementById('leaderPhoto');

    if (photo) {
        preview.innerHTML = `<img src="${photo}" alt="Leader">`;
        hiddenInput.value = photo;
    } else {
        preview.innerHTML = '<span>📷</span>';
        hiddenInput.value = '';
    }
}

// ================================================================
// PRODUCTS MANAGEMENT
// ================================================================
async function loadProducts() {
    const container = document.getElementById('productsContainer');
    if (!container) return;

    container.innerHTML = '<div class="loading-state">⏳ Loading products...</div>';

    try {
        const products = await API.getProductsAdmin();

        if (!products || products.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">📦</span>
                    <div class="empty-title">No Products Found</div>
                    <div class="empty-desc">Click "Add Product" to create one.</div>
                </div>
            `;
            setEl('navProductsBadge', 0);
            return;
        }

        container.innerHTML = `
            <table class="data-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Product</th>
                        <th>Category</th>
                        <th>Price</th>
                        <th>Stock</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${products.map((p, index) => `
                        <tr>
                            <td><strong>${String(index + 1).padStart(2, '0')}</strong></td>
                            <td>
                                <div style="display:flex;align-items:center;gap:10px;">
                                    ${p.image
                                        ? `<img src="${p.image}" style="width:40px;height:40px;border-radius:8px;object-fit:cover;">`
                                        : `<div style="width:40px;height:40px;border-radius:8px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:18px;">📦</div>`
                                    }
                                    <div>
                                        <div style="font-weight:700;">${esc(p.name)}</div>
                                        <div style="font-size:11px;color:#64748b;">${esc(p.tag || '')}</div>
                                    </div>
                                </div>
                            </td>
                            <td><span class="status-badge role-badge">${esc(p.category || 'N/A')}</span></td>
                            <td><strong>TSh ${Number(p.price).toLocaleString()}</strong> <small style="color:#64748b;">${esc(p.unit)}</small></td>
                            <td>${p.stock}</td>
                            <td>
                                <span class="status-badge ${p.isActive ? 'active' : 'inactive'}">
                                    ${p.isActive ? 'Active' : 'Inactive'}
                                </span>
                            </td>
                            <td>
                                <button class="btn-icon edit" onclick="openEditProductModal(${p.id})" title="Edit">✏</button>
                                <button class="btn-icon delete" onclick="deleteProduct(${p.id}, '${esc(p.name)}')" title="Delete">🗑</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;

        setEl('navProductsBadge', products.length);
    } catch (err) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">❌</span>
                <div class="empty-title">Failed to Load Products</div>
                <div class="empty-desc">${esc(err.message)}</div>
            </div>
        `;
    }
}

function openAddProductModal() {
    currentProductId = null;
    setEl('productModalTitle', '➕ Add Product');
    setEl('productName', '');
    setEl('productDescription', '');
    setEl('productPrice', '');
    setEl('productUnit', 'per piece');
    setEl('productCategory', '');
    setEl('productTag', '');
    setEl('productStock', 0);
    setEl('productOrder', 0);
    setEl('productIsActive', 'true');
    removeProductPhoto();

    const status = document.getElementById('productStatus');
    if (status) {
        status.className = 'status-msg';
        status.textContent = '';
    }

    showModal('productModal');
}

async function openEditProductModal(id) {
    currentProductId = id;
    setEl('productModalTitle', '🖋️ Edit Product');

    try {
        const products = await API.getProductsAdmin();
        const product = products.find(p => p.id === id);

        if (!product) {
            Toast.error('Product not found');
            return;
        }

        setEl('productName', product.name);
        setEl('productDescription', product.description || '');
        setEl('productPrice', product.price);
        setEl('productUnit', product.unit);
        setEl('productCategory', product.category || '');
        setEl('productTag', product.tag || '');
        setEl('productStock', product.stock);
        setEl('productOrder', product.order);
        setEl('productIsActive', product.isActive ? 'true' : 'false');
        setProductPhotoPreview(product.image || '');

        const status = document.getElementById('productStatus');
        if (status) {
            status.className = 'status-msg';
            status.textContent = '';
        }

        showModal('productModal');
    } catch (err) {
        Toast.error('Failed to load product: ' + err.message);
    }
}

function handleProductPhotoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
        Toast.error('Image too large (max 2MB)');
        event.target.value = '';
        return;
    }

    if (!file.type.startsWith('image/')) {
        Toast.error('Please select an image file');
        event.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const base64 = e.target.result;
        document.getElementById('productImage').value = base64;
        document.getElementById('productPhotoPreview').innerHTML = `<img src="${base64}" alt="Preview">`;
    };
    reader.readAsDataURL(file);
}

function removeProductPhoto() {
    document.getElementById('productImage').value = '';
    document.getElementById('productPhotoInput').value = '';
    document.getElementById('productPhotoPreview').innerHTML = '<span>📦</span>';
}

function setProductPhotoPreview(photo) {
    const preview = document.getElementById('productPhotoPreview');
    const hiddenInput = document.getElementById('productImage');

    if (photo) {
        preview.innerHTML = `<img src="${photo}" alt="Product">`;
        hiddenInput.value = photo;
    } else {
        preview.innerHTML = '<span>📦</span>';
        hiddenInput.value = '';
    }
}

async function saveProduct() {
    const statusDiv = document.getElementById('productStatus');

    const data = {
        name: document.getElementById('productName').value.trim(),
        description: document.getElementById('productDescription').value.trim(),
        price: parseFloat(document.getElementById('productPrice').value) || 0,
        unit: document.getElementById('productUnit').value,
        category: document.getElementById('productCategory').value,
        tag: document.getElementById('productTag').value.trim(),
        image: document.getElementById('productImage').value || '',
        stock: parseInt(document.getElementById('productStock').value) || 0,
        order: parseInt(document.getElementById('productOrder').value) || 0,
        isActive: document.getElementById('productIsActive').value === 'true'
    };

    if (!data.name || !data.price) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Name and Price are required';
        return;
    }

    const saveBtn = document.querySelector('#productModal .btn-submit');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '⏳ Saving...';
    }

    try {
        if (currentProductId) {
            await API.updateProduct(currentProductId, data);
            Toast.success('✅ Product updated!');
        } else {
            await API.createProduct(data);
            Toast.success('✅ Product created!');
        }

        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Saved successfully!';

        setTimeout(() => {
            closeModal('productModal');
            loadProducts();
        }, 800);
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
        Toast.error('Failed to save');
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Save Product';
        }
    }
}

async function deleteProduct(id, name) {
    if (!confirm(`Delete product "${name}"? This cannot be undone.`)) return;

    try {
        await API.deleteProduct(id);
        Toast.success('Product deleted successfully');
        loadProducts();
    } catch (err) {
        Toast.error('Failed to delete: ' + err.message);
    }
}

// ================================================================
// TESTIMONIALS MANAGEMENT
// ================================================================
async function loadTestimonials() {
    const container = document.getElementById('testimonialsContainer');
    if (!container) return;

    container.innerHTML = '<div class="loading-state">⏳ Loading testimonials...</div>';

    try {
        const testimonials = await API.getTestimonialsAdmin();

        if (!testimonials || testimonials.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">⭐</span>
                    <div class="empty-title">No Testimonials Found</div>
                    <div class="empty-desc">Click "Add Testimonial" to create one.</div>
                </div>
            `;
            return;
        }

        // Panga: Zinazosubiri idhini (isActive === false) zikae juu kabisa
        const sorted = [...testimonials].sort((a, b) => Number(a.isActive) - Number(b.isActive));
        const pendingCount = sorted.filter(t => !t.isActive).length;

        const bannerHtml = pendingCount > 0 ? `
            <div style="background:rgba(245,158,11,0.12);border:1.5px solid rgba(245,158,11,0.35);border-left:4px solid #f59e0b;border-radius:10px;padding:12px 16px;margin:14px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                <div style="font-size:13px;color:#78350f;">
                    ⏳ Kuna pongezi <strong>${pendingCount}</strong> kutoka kwa wateja zinazosubiri uhakiki wako kabla hazijaonekana kwenye website.
                </div>
            </div>
        ` : '';

        container.innerHTML = `
            ${bannerHtml}
            <table class="data-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Customer</th>
                        <th>Message</th>
                        <th>Rating</th>
                        <th>Order</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${sorted.map((t, index) => `
                        <tr style="${!t.isActive ? 'background:rgba(245,158,11,0.05);' : ''}">
                            <td><strong>${String(index + 1).padStart(2, '0')}</strong></td>
                            <td>
                                <div style="display:flex;align-items:center;gap:10px;">
                                    ${t.photo 
                                        ? `<img src="${t.photo}" style="width:40px;height:40px;border-radius:50%;object-fit:cover;">`
                                        : `<div style="width:40px;height:40px;border-radius:50%;background:linear-gradient(135deg,#0f766e,#134e4a);color:white;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;">${(t.customerName || '?').charAt(0).toUpperCase()}</div>`
                                    }
                                    <div>
                                        <div style="font-weight:700;">${esc(t.customerName)}</div>
                                        <div style="font-size:11px;color:#64748b;">${esc(t.role || '—')}</div>
                                    </div>
                                </div>
                            </td>
                            <td style="max-width:300px;">
                                <div style="font-size:12px;color:#475569;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">
                                    ${esc(t.message)}
                                </div>
                            </td>
                            <td>
                                <span style="color:#d4af37;font-size:14px;">
                                    ${'⭐'.repeat(t.rating || 5)}
                                </span>
                            </td>
                            <td>${t.order}</td>
                            <td>
                                <span class="status-badge ${t.isActive ? 'active' : 'pending'}">
                                    ${t.isActive ? '✅ Published' : '⏳ Pending Review'}
                                </span>
                            </td>
                            <td style="white-space:nowrap;">
                                ${!t.isActive ? `<button class="btn-icon view" onclick="approveTestimonial(${t.id})" title="Approve & Publish to Website" style="margin-right:4px;">✔</button>` : ''}
                                <button class="btn-icon edit" onclick="openEditTestimonialModal(${t.id})" title="Edit">✏</button>
                                <button class="btn-icon delete" onclick="deleteTestimonial(${t.id}, '${esc(t.customerName)}')" title="Delete">🗑</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (err) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">❌</span>
                <div class="empty-title">Failed to Load Testimonials</div>
                <div class="empty-desc">${esc(err.message)}</div>
            </div>
        `;
    }
}

async function approveTestimonial(id) {
    try {
        const testimonials = await API.getTestimonialsAdmin();
        const t = (testimonials || []).find(x => x.id === id);
        if (!t) return;
        await API.updateTestimonial(id, { ...t, isActive: true });
        Toast.success('✅ Pongezi imeidhinishwa na sasa inaonekana kwenye website!');
        loadTestimonials();
    } catch (err) {
        Toast.error('Failed to approve: ' + err.message);
    }
}


function openAddTestimonialModal() {
    currentTestimonialId = null;
    setEl('testimonialModalTitle', '➕ Add Testimonial');
    setEl('testimonialName', '');
    setEl('testimonialRole', '');
    setEl('testimonialMessage', '');
    setEl('testimonialRating', '5');
    setEl('testimonialOrder', 0);
    setEl('testimonialIsActive', 'true');
    removeTestimonialPhoto();

    const status = document.getElementById('testimonialStatus');
    if (status) {
        status.className = 'status-msg';
        status.textContent = '';
    }

    showModal('testimonialModal');
}

async function openEditTestimonialModal(id) {
    currentTestimonialId = id;
    setEl('testimonialModalTitle', '🖋️ Edit Testimonial');

    try {
        const testimonials = await API.getTestimonialsAdmin();
        const t = testimonials.find(x => x.id === id);

        if (!t) {
            Toast.error('Testimonial not found');
            return;
        }

        setEl('testimonialName', t.customerName);
        setEl('testimonialRole', t.role || '');
        setEl('testimonialMessage', t.message);
        setEl('testimonialRating', String(t.rating || 5));
        setEl('testimonialOrder', t.order);
        setEl('testimonialIsActive', t.isActive ? 'true' : 'false');
        setTestimonialPhotoPreview(t.photo || '');

        const status = document.getElementById('testimonialStatus');
        if (status) {
            status.className = 'status-msg';
            status.textContent = '';
        }

        showModal('testimonialModal');
    } catch (err) {
        Toast.error('Failed to load: ' + err.message);
    }
}

async function saveTestimonial() {
    const statusDiv = document.getElementById('testimonialStatus');

    const data = {
        customerName: document.getElementById('testimonialName').value.trim(),
        role: document.getElementById('testimonialRole').value.trim(),
        message: document.getElementById('testimonialMessage').value.trim(),
        rating: parseInt(document.getElementById('testimonialRating').value) || 5,
        photo: document.getElementById('testimonialPhoto').value || '',
        order: parseInt(document.getElementById('testimonialOrder').value) || 0,
        isActive: document.getElementById('testimonialIsActive').value === 'true'
    };

    if (!data.customerName || !data.message) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Customer Name and Message are required';
        return;
    }

    const saveBtn = document.querySelector('#testimonialModal .btn-submit');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '⏳ Saving...';
    }

    try {
        if (currentTestimonialId) {
            await API.updateTestimonial(currentTestimonialId, data);
            Toast.success('✅ Testimonial updated!');
        } else {
            await API.createTestimonial(data);
            Toast.success('✅ Testimonial created!');
        }

        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Saved successfully!';

        setTimeout(() => {
            closeModal('testimonialModal');
            loadTestimonials();
        }, 800);
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
        Toast.error('Failed to save');
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Save Testimonial';
        }
    }
}

async function deleteTestimonial(id, name) {
    if (!confirm(`Delete testimonial from "${name}"? This cannot be undone.`)) return;

    try {
        await API.deleteTestimonial(id);
        Toast.success('Testimonial deleted');
        loadTestimonials();
    } catch (err) {
        Toast.error('Failed to delete: ' + err.message);
    }
}

function handleTestimonialPhotoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
        Toast.error('Image too large (max 2MB)');
        event.target.value = '';
        return;
    }

    if (!file.type.startsWith('image/')) {
        Toast.error('Please select an image file');
        event.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const base64 = e.target.result;
        document.getElementById('testimonialPhoto').value = base64;
        document.getElementById('testimonialPhotoPreview').innerHTML = `<img src="${base64}" alt="Preview">`;
    };
    reader.readAsDataURL(file);
}

function removeTestimonialPhoto() {
    document.getElementById('testimonialPhoto').value = '';
    document.getElementById('testimonialPhotoInput').value = '';
    document.getElementById('testimonialPhotoPreview').innerHTML = '<span>👤</span>';
}

function setTestimonialPhotoPreview(photo) {
    const preview = document.getElementById('testimonialPhotoPreview');
    const hiddenInput = document.getElementById('testimonialPhoto');

    if (photo) {
        preview.innerHTML = `<img src="${photo}" alt="Photo">`;
        hiddenInput.value = photo;
    } else {
        preview.innerHTML = '<span>👤</span>';
        hiddenInput.value = '';
    }
}

// ================================================================
// USER DROPDOWN
// ================================================================
function toggleUserDropdown(event) {
    if (event) event.stopPropagation();
    document.getElementById('userDropdownWrap')?.classList.toggle('open');
}

function closeUserDropdown() {
    document.getElementById('userDropdownWrap')?.classList.remove('open');
}

document.addEventListener('click', function(e) {
    const wrap = document.getElementById('userDropdownWrap');
    if (wrap && wrap.classList.contains('open') && !wrap.contains(e.target)) {
        wrap.classList.remove('open');
    }
});

// ================================================================
// LOGOUT
// ================================================================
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

// ================================================================
// EDIT PROFILE
// ================================================================
function openEditProfileModal() {
    if (!currentUser) currentUser = Auth.getUser();
    if (!currentUser) return;

    const initials = currentUser.fullName
        .split(' ')
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

    setInputValue('editProfileName', currentUser.fullName);
    setInputValue('editProfileTitle', currentUser.title || 'System Owner');
    setInputValue('editProfileEmail', currentUser.email);
    setInputValue('editProfilePhone', currentUser.phone || '');

    const preview = document.getElementById('editPicPreview');
    if (preview) {
        if (currentUser.profilePic) {
            preview.innerHTML = `<img src="${currentUser.profilePic}" alt="Profile">`;
        } else {
            preview.innerHTML = `<span>${initials}</span>`;
        }
    }
    currentProfilePic = currentUser.profilePic || null;

    const status = document.getElementById('editProfileStatus');
    if (status) {
        status.className = 'status-msg';
        status.textContent = '';
    }

    showModal('editProfileModal');
}

function setInputValue(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value || '';
}

function handleProfilePicUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
        Toast.error('Image too large (max 2MB)');
        return;
    }
    const reader = new FileReader();
    reader.onload = function(e) {
        currentProfilePic = e.target.result;
        const preview = document.getElementById('editPicPreview');
        if (preview) {
            preview.innerHTML = `<img src="${currentProfilePic}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
        }
    };
    reader.readAsDataURL(file);
}

function removeProfilePic() {
    currentProfilePic = null;
    if (!currentUser) return;
    const initials = currentUser.fullName
        .split(' ')
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
    const preview = document.getElementById('editPicPreview');
    if (preview) preview.innerHTML = `<span>${initials}</span>`;
}

async function saveUserProfile() {
    const statusDiv = document.getElementById('editProfileStatus');

    const fullName = document.getElementById('editProfileName')?.value.trim();
    const email = document.getElementById('editProfileEmail')?.value.trim();
    const phone = document.getElementById('editProfilePhone')?.value.trim();
    const title = document.getElementById('editProfileTitle')?.value.trim();

    if (!fullName || !email || !phone) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Full Name, Email, and Phone are required';
        return;
    }

    const saveBtn = document.querySelector('#editProfileModal .btn-submit');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '⏳ Saving...';
    }

    try {
        const payload = { fullName, email, phone, title };
        if (currentProfilePic !== currentUser.profilePic) {
            payload.profilePic = currentProfilePic;
        }

        const response = await API.updateOwnProfile(payload);
        currentUser = { ...currentUser, ...response.user };
        Auth.saveSession(Auth.getToken(), currentUser);

        updateUserInfo();
        renderUserDropdown();

        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Profile updated successfully!';
        Toast.success('✅ Profile saved!');

        setTimeout(() => closeModal('editProfileModal'), 1000);
    } catch (err) {
        console.error('Save profile error:', err);
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
        Toast.error('Failed to save profile');
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Save Changes';
        }
    }
}

// ================================================================
// MODAL HELPERS
// ================================================================
function showModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('show');
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove('show');
}

document.addEventListener('click', function(e) {
    if (e.target.classList.contains('modal-overlay')) {
        e.target.classList.remove('show');
    }
});

document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal-overlay.show').forEach(m => m.classList.remove('show'));
        document.querySelectorAll('.confirm-overlay.show').forEach(m => m.classList.remove('show'));
    }
});

// ================================================================
// SIDEBAR TOGGLE
// ================================================================
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    if (sidebar) sidebar.classList.toggle('collapsed');
}

// ================================================================
// NEWS MANAGEMENT
// ================================================================
async function loadNews() {
    const container = document.getElementById('newsContainer');
    if (!container) return;

    container.innerHTML = '<div class="loading-state">⏳ Loading news...</div>';

    try {
        const news = await API.getNewsAdmin();

        if (!news || news.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">📰</span>
                    <div class="empty-title">No News Found</div>
                    <div class="empty-desc">Click "Add News" to create one.</div>
                </div>
            `;
            return;
        }

        container.innerHTML = `
            <table class="data-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>News</th>
                        <th>Category</th>
                        <th>Published</th>
                        <th>Order</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${news.map((n, index) => `
                        <tr>
                            <td><strong>${String(index + 1).padStart(2, '0')}</strong></td>
                            <td>
                                <div style="display:flex;align-items:center;gap:10px;">
                                    ${n.image 
                                        ? `<img src="${n.image}" style="width:50px;height:50px;border-radius:8px;object-fit:cover;">`
                                        : `<div style="width:50px;height:50px;border-radius:8px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:22px;">📰</div>`
                                    }
                                    <div>
                                        <div style="font-weight:700;">${esc(n.title)}</div>
                                        <div style="font-size:11px;color:#64748b;">${esc((n.excerpt || n.content || '').slice(0, 60))}${(n.excerpt || n.content || '').length > 60 ? '...' : ''}</div>
                                    </div>
                                </div>
                            </td>
                            <td><span class="status-badge role-badge">${esc(n.category)}</span></td>
                            <td>${n.publishedAt ? new Date(n.publishedAt).toLocaleDateString() : '—'}</td>
                            <td>${n.order}</td>
                            <td>
                                <span class="status-badge ${n.isActive ? 'active' : 'inactive'}">
                                    ${n.isActive ? 'Active' : 'Inactive'}
                                </span>
                            </td>
                            <td>
                                <button class="btn-icon edit" onclick="openEditNewsModal(${n.id})" title="Edit">✏</button>
                                <button class="btn-icon delete" onclick="deleteNews(${n.id}, '${esc(n.title)}')" title="Delete">🗑</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;

    } catch (err) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">❌</span>
                <div class="empty-title">Failed to Load News</div>
                <div class="empty-desc">${esc(err.message)}</div>
            </div>
        `;
    }
}

function openAddNewsModal() {
    currentNewsId = null;
    setEl('newsModalTitle', '➕ Add News');
    setEl('newsTitle', '');
    setEl('newsCategory', 'News');
    setEl('newsAuthor', '');
    setEl('newsExcerpt', '');
    setEl('newsContent', '');
    setEl('newsPublishedAt', new Date().toISOString().split('T')[0]);
    setEl('newsOrder', 0);
    setEl('newsIsActive', 'true');
    removeNewsPhoto();

    const status = document.getElementById('newsStatus');
    if (status) {
        status.className = 'status-msg';
        status.textContent = '';
    }

    showModal('newsModal');
}

async function openEditNewsModal(id) {
    currentNewsId = id;
    setEl('newsModalTitle', '🖋️ Edit News');

    try {
        const news = await API.getNewsAdmin();
        const n = news.find(x => x.id === id);

        if (!n) {
            Toast.error('News not found');
            return;
        }

        setEl('newsTitle', n.title);
        setEl('newsCategory', n.category || 'News');
        setEl('newsAuthor', n.author || '');
        setEl('newsExcerpt', n.excerpt || '');
        setEl('newsContent', n.content || '');
        setEl('newsPublishedAt', n.publishedAt ? new Date(n.publishedAt).toISOString().split('T')[0] : '');
        setEl('newsOrder', n.order);
        setEl('newsIsActive', n.isActive ? 'true' : 'false');
        setNewsPhotoPreview(n.image || '');
        setNewsAttachmentPreview(n.attachment || '', n.attachmentName || '');

        const status = document.getElementById('newsStatus');
        if (status) {
            status.className = 'status-msg';
            status.textContent = '';
        }

        showModal('newsModal');
    } catch (err) {
        Toast.error('Failed to load: ' + err.message);
    }
}

async function saveNews() {
    const statusDiv = document.getElementById('newsStatus');

    const data = {
        title: document.getElementById('newsTitle').value.trim(),
        category: document.getElementById('newsCategory').value,
        author: document.getElementById('newsAuthor').value.trim(),
        excerpt: document.getElementById('newsExcerpt').value.trim(),
        content: document.getElementById('newsContent').value.trim(),
        image: document.getElementById('newsImage').value || '',
        attachment: document.getElementById('newsAttachment').value || '',
        attachmentName: document.getElementById('newsAttachmentName').value || '',
        publishedAt: document.getElementById('newsPublishedAt').value || null,
        order: parseInt(document.getElementById('newsOrder').value) || 0,
        isActive: document.getElementById('newsIsActive').value === 'true'
    };

    if (!data.title || !data.content) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Title and Content are required';
        return;
    }

    const saveBtn = document.querySelector('#newsModal .btn-submit');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '⏳ Saving...';
    }

    try {
        if (currentNewsId) {
            await API.updateNews(currentNewsId, data);
            Toast.success('✅ News updated!');
        } else {
            await API.createNews(data);
            Toast.success('✅ News created!');
        }

        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Saved successfully!';

        setTimeout(() => {
            closeModal('newsModal');
            loadNews();
        }, 800);
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
        Toast.error('Failed to save');
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Save News';
        }
    }
}

async function deleteNews(id, title) {
    if (!confirm(`Delete news "${title}"? This cannot be undone.`)) return;

    try {
        await API.deleteNews(id);
        Toast.success('News deleted');
        loadNews();
    } catch (err) {
        Toast.error('Failed to delete: ' + err.message);
    }
}

function handleNewsPhotoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
        Toast.error('Image too large (max 2MB)');
        event.target.value = '';
        return;
    }

    if (!file.type.startsWith('image/')) {
        Toast.error('Please select an image file');
        event.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const base64 = e.target.result;
        document.getElementById('newsImage').value = base64;
        document.getElementById('newsPhotoPreview').innerHTML = `<img src="${base64}" alt="Preview">`;
    };
    reader.readAsDataURL(file);
}

function removeNewsPhoto() {
    document.getElementById('newsImage').value = '';
    document.getElementById('newsPhotoInput').value = '';
    document.getElementById('newsPhotoPreview').innerHTML = '<span>📰</span>';
}

function setNewsPhotoPreview(photo) {
    const preview = document.getElementById('newsPhotoPreview');
    const hiddenInput = document.getElementById('newsImage');

    if (photo) {
        preview.innerHTML = `<img src="${photo}" alt="News">`;
        hiddenInput.value = photo;
    } else {
        preview.innerHTML = '<span>📰</span>';
        hiddenInput.value = '';
    }
}

// ================================================================
// NEWS ATTACHMENT HANDLING
// ================================================================
function handleNewsAttachmentUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
        Toast.error('File too large (max 5MB)');
        event.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const base64 = e.target.result;
        document.getElementById('newsAttachment').value = base64;
        document.getElementById('newsAttachmentName').value = file.name;
        document.getElementById('newsAttachmentPreview').innerHTML = 
            `<div style="font-size: 12px; text-align: center; padding: 8px; word-break: break-all;">📎 ${file.name}</div>`;
    };
    reader.readAsDataURL(file);
}

function removeNewsAttachment() {
    document.getElementById('newsAttachment').value = '';
    document.getElementById('newsAttachmentName').value = '';
    document.getElementById('newsAttachmentInput').value = '';
    document.getElementById('newsAttachmentPreview').innerHTML = '<span>📎</span>';
}

function setNewsAttachmentPreview(attachment, name) {
    const preview = document.getElementById('newsAttachmentPreview');
    const hiddenInput = document.getElementById('newsAttachment');
    const hiddenName = document.getElementById('newsAttachmentName');

    if (attachment) {
        preview.innerHTML = `<div style="font-size: 12px; text-align: center; padding: 8px; word-break: break-all;">📎 ${name || 'Document'}</div>`;
        hiddenInput.value = attachment;
        hiddenName.value = name || '';
    } else {
        preview.innerHTML = '<span>📎</span>';
        hiddenInput.value = '';
        hiddenName.value = '';
    }
}

// ================================================================
// PROJECTS MANAGEMENT
// ================================================================
async function loadProjects() {
    const container = document.getElementById('projectsContainer');
    if (!container) return;

    container.innerHTML = '<div class="loading-state">⏳ Loading projects...</div>';

    try {
        const projects = await API.getProjectsAdmin();

        if (!projects || projects.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">🏗️</span>
                    <div class="empty-title">No Projects Found</div>
                    <div class="empty-desc">Click "Add Project" to create one.</div>
                </div>
            `;
            return;
        }

        container.innerHTML = `
            <table class="data-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Project</th>
                        <th>Category</th>
                        <th>Location</th>
                        <th>Year</th>
                        <th>Order</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${projects.map((p, index) => `
                        <tr>
                            <td><strong>${String(index + 1).padStart(2, '0')}</strong></td>
                            <td>
                                <div style="display:flex;align-items:center;gap:10px;">
                                    ${p.image 
                                        ? `<img src="${p.image}" style="width:50px;height:50px;border-radius:8px;object-fit:cover;">`
                                        : `<div style="width:50px;height:50px;border-radius:8px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:22px;">🏗️</div>`
                                    }
                                    <div>
                                        <div style="font-weight:700;">${esc(p.title)}</div>
                                        <div style="font-size:11px;color:#64748b;">${esc((p.description || '').slice(0, 60))}${(p.description || '').length > 60 ? '...' : ''}</div>
                                    </div>
                                </div>
                            </td>
                            <td><span class="status-badge role-badge">${esc(p.category)}</span></td>
                            <td>${esc(p.location || '—')}</td>
                            <td>${esc(p.year || '—')}</td>
                            <td>${p.order}</td>
                            <td>
                                <span class="status-badge ${p.isActive ? 'active' : 'inactive'}">
                                    ${p.isActive ? 'Active' : 'Inactive'}
                                </span>
                            </td>
                            <td>
                                <button class="btn-icon edit" onclick="openEditProjectModal(${p.id})" title="Edit">✏</button>
                                <button class="btn-icon delete" onclick="deleteProject(${p.id}, '${esc(p.title)}')" title="Delete">🗑</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (err) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">❌</span>
                <div class="empty-title">Failed to Load Projects</div>
                <div class="empty-desc">${esc(err.message)}</div>
            </div>
        `;
    }
}

function openAddProjectModal() {
    currentProjectId = null;
    setEl('projectModalTitle', '➕ Add Project');
    setEl('projectTitle', '');
    setEl('projectCategory', 'Commercial');
    setEl('projectYear', '');
    setEl('projectLocation', '');
    setEl('projectClient', '');
    setEl('projectDescription', '');
    setEl('projectContent', '');
    setEl('projectOrder', 0);
    setEl('projectIsActive', 'true');
    removeProjectPhoto();

    const status = document.getElementById('projectStatus');
    if (status) {
        status.className = 'status-msg';
        status.textContent = '';
    }

    showModal('projectModal');
}

async function openEditProjectModal(id) {
    currentProjectId = id;
    setEl('projectModalTitle', '🖋️ Edit Project');

    try {
        const projects = await API.getProjectsAdmin();
        const p = projects.find(x => x.id === id);

        if (!p) {
            Toast.error('Project not found');
            return;
        }

        setEl('projectTitle', p.title);
        setEl('projectCategory', p.category || 'Commercial');
        setEl('projectYear', p.year || '');
        setEl('projectLocation', p.location || '');
        setEl('projectClient', p.client || '');
        setEl('projectDescription', p.description || '');
        setEl('projectContent', p.content || '');
        setEl('projectOrder', p.order);
        setEl('projectIsActive', p.isActive ? 'true' : 'false');
        setProjectPhotoPreview(p.image || '');

        const status = document.getElementById('projectStatus');
        if (status) {
            status.className = 'status-msg';
            status.textContent = '';
        }

        showModal('projectModal');
    } catch (err) {
        Toast.error('Failed to load: ' + err.message);
    }
}

async function saveProject() {
    const statusDiv = document.getElementById('projectStatus');

    const data = {
        title: document.getElementById('projectTitle').value.trim(),
        category: document.getElementById('projectCategory').value,
        year: document.getElementById('projectYear').value.trim(),
        location: document.getElementById('projectLocation').value.trim(),
        client: document.getElementById('projectClient').value.trim(),
        description: document.getElementById('projectDescription').value.trim(),
        content: document.getElementById('projectContent').value.trim(),
        image: document.getElementById('projectImage').value || '',
        order: parseInt(document.getElementById('projectOrder').value) || 0,
        isActive: document.getElementById('projectIsActive').value === 'true'
    };

    if (!data.title) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Title is required';
        return;
    }

    const saveBtn = document.querySelector('#projectModal .btn-submit');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '⏳ Saving...';
    }

    try {
        if (currentProjectId) {
            await API.updateProject(currentProjectId, data);
            Toast.success('✅ Project updated!');
        } else {
            await API.createProject(data);
            Toast.success('✅ Project created!');
        }

        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Saved successfully!';

        setTimeout(() => {
            closeModal('projectModal');
            loadProjects();
        }, 800);
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
        Toast.error('Failed to save');
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Save Project';
        }
    }
}

async function deleteProject(id, title) {
    if (!confirm(`Delete project "${title}"? This cannot be undone.`)) return;

    try {
        await API.deleteProject(id);
        Toast.success('Project deleted');
        loadProjects();
    } catch (err) {
        Toast.error('Failed to delete: ' + err.message);
    }
}

function handleProjectPhotoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
        Toast.error('Image too large (max 2MB)');
        event.target.value = '';
        return;
    }

    if (!file.type.startsWith('image/')) {
        Toast.error('Please select an image file');
        event.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const base64 = e.target.result;
        document.getElementById('projectImage').value = base64;
        document.getElementById('projectPhotoPreview').innerHTML = `<img src="${base64}" alt="Preview">`;
    };
    reader.readAsDataURL(file);
}

function removeProjectPhoto() {
    document.getElementById('projectImage').value = '';
    document.getElementById('projectPhotoInput').value = '';
    document.getElementById('projectPhotoPreview').innerHTML = '<span>🏗️</span>';
}

function setProjectPhotoPreview(photo) {
    const preview = document.getElementById('projectPhotoPreview');
    const hiddenInput = document.getElementById('projectImage');

    if (photo) {
        preview.innerHTML = `<img src="${photo}" alt="Project">`;
        hiddenInput.value = photo;
    } else {
        preview.innerHTML = '<span>🏗️</span>';
        hiddenInput.value = '';
    }
}

// ================================================================
// HERO SLIDES MANAGEMENT
// ================================================================
async function loadHeroSlides() {
    const container = document.getElementById('heroContainer');
    if (!container) return;

    container.innerHTML = '<div class="loading-state">⏳ Loading hero slides...</div>';

    try {
        const slides = await API.getHeroSlidesAdmin();

        if (!slides || slides.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">🖼️</span>
                    <div class="empty-title">No Hero Slides Found</div>
                    <div class="empty-desc">Click "Add Slide" to create one.</div>
                </div>
            `;
            return;
        }

        container.innerHTML = `
            <table class="data-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Preview</th>
                        <th>Title</th>
                        <th>Order</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${slides.map((s, index) => `
                        <tr>
                            <td><strong>${String(index + 1).padStart(2, '0')}</strong></td>
                            <td>
                                <div style="width:100px;height:56px;border-radius:8px;background-image:url('${s.image}');background-size:cover;background-position:center;border:1px solid #e2e8f0;"></div>
                            </td>
                            <td>
                                <div style="font-weight:700;">${esc(s.title || 'Untitled')}</div>
                                <div style="font-size:11px;color:#64748b;">${esc((s.subtitle || '').slice(0, 50))}${(s.subtitle || '').length > 50 ? '...' : ''}</div>
                            </td>
                            <td>${s.order}</td>
                            <td>
                                <span class="status-badge ${s.isActive ? 'active' : 'inactive'}">
                                    ${s.isActive ? 'Active' : 'Inactive'}
                                </span>
                            </td>
                            <td>
                                <button class="btn-icon edit" onclick="openEditHeroModal(${s.id})" title="Edit">✏</button>
                                <button class="btn-icon delete" onclick="deleteHeroSlide(${s.id})" title="Delete">🗑</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (err) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">❌</span>
                <div class="empty-title">Failed to Load Hero Slides</div>
                <div class="empty-desc">${esc(err.message)}</div>
            </div>
        `;
    }
}

function openAddHeroModal() {
    currentHeroId = null;
    setEl('heroModalTitle', '➕ Add Hero Slide');
    setEl('heroTitle', '');
    setEl('heroSubtitle', '');
    setEl('heroOrder', 0);
    setEl('heroIsActive', 'true');
    removeHeroPhoto();

    const status = document.getElementById('heroStatus');
    if (status) {
        status.className = 'status-msg';
        status.textContent = '';
    }

    showModal('heroModal');
}

async function openEditHeroModal(id) {
    currentHeroId = id;
    setEl('heroModalTitle', '🖋️ Edit Hero Slide');

    try {
        const slides = await API.getHeroSlidesAdmin();
        const s = slides.find(x => x.id === id);

        if (!s) {
            Toast.error('Slide not found');
            return;
        }

        setEl('heroTitle', s.title || '');
        setEl('heroSubtitle', s.subtitle || '');
        setEl('heroOrder', s.order);
        setEl('heroIsActive', s.isActive ? 'true' : 'false');
        setHeroPhotoPreview(s.image);

        const status = document.getElementById('heroStatus');
        if (status) {
            status.className = 'status-msg';
            status.textContent = '';
        }

        showModal('heroModal');
    } catch (err) {
        Toast.error('Failed to load: ' + err.message);
    }
}

async function saveHeroSlide() {
    const statusDiv = document.getElementById('heroStatus');

    const data = {
        title: document.getElementById('heroTitle').value.trim(),
        subtitle: document.getElementById('heroSubtitle').value.trim(),
        image: document.getElementById('heroImage').value || '',
        order: parseInt(document.getElementById('heroOrder').value) || 0,
        isActive: document.getElementById('heroIsActive').value === 'true'
    };

    if (!data.image) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Image is required';
        return;
    }

    const saveBtn = document.querySelector('#heroModal .btn-submit');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '⏳ Saving...';
    }

    try {
        if (currentHeroId) {
            await API.updateHeroSlide(currentHeroId, data);
            Toast.success('✅ Slide updated!');
        } else {
            await API.createHeroSlide(data);
            Toast.success('✅ Slide created!');
        }

        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Saved!';

        setTimeout(() => {
            closeModal('heroModal');
            loadHeroSlides();
        }, 800);
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Save Slide';
        }
    }
}

async function deleteHeroSlide(id) {
    if (!confirm('Delete this hero slide? This cannot be undone.')) return;

    try {
        await API.deleteHeroSlide(id);
        Toast.success('Slide deleted');
        loadHeroSlides();
    } catch (err) {
        Toast.error('Failed to delete: ' + err.message);
    }
}

function handleHeroPhotoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
        Toast.error('Image too large (max 2MB)');
        return;
    }

    if (!file.type.startsWith('image/')) {
        Toast.error('Please select an image');
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const base64 = e.target.result;
        document.getElementById('heroImage').value = base64;
        document.getElementById('heroPhotoPreview').innerHTML = `<img src="${base64}" style="width:100%;height:100%;object-fit:cover;border-radius:10px;">`;
    };
    reader.readAsDataURL(file);
}

function removeHeroPhoto() {
    document.getElementById('heroImage').value = '';
    document.getElementById('heroPhotoInput').value = '';
    document.getElementById('heroPhotoPreview').innerHTML = '<span>🖼️</span>';
}

function setHeroPhotoPreview(photo) {
    const preview = document.getElementById('heroPhotoPreview');
    const hiddenInput = document.getElementById('heroImage');

    if (photo) {
        preview.innerHTML = `<img src="${photo}" style="width:100%;height:100%;object-fit:cover;border-radius:10px;">`;
        hiddenInput.value = photo;
    } else {
        preview.innerHTML = '<span>🖼️</span>';
        hiddenInput.value = '';
    }
}

// ================================================================
// STATS MANAGEMENT
// ================================================================
async function loadStats() {
    const container = document.getElementById('statsContainer');
    if (!container) return;

    container.innerHTML = '<div class="loading-state">⏳ Loading stats...</div>';

    try {
        const stats = await API.getStatsAdmin();

        if (!stats || stats.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">📊</span>
                    <div class="empty-title">No Stats Found</div>
                    <div class="empty-desc">Click "Add Stat" to create one.</div>
                </div>
            `;
            return;
        }

        container.innerHTML = `
            <table class="data-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Icon</th>
                        <th>Label</th>
                        <th>Value</th>
                        <th>Order</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${stats.map((s, index) => `
                        <tr>
                            <td><strong>${String(index + 1).padStart(2, '0')}</strong></td>
                            <td style="font-size:24px;">${esc(s.icon || '📊')}</td>
                            <td><div style="font-weight:700;">${esc(s.label)}</div></td>
                            <td><strong style="color:#0f766e;">${s.value}+</strong></td>
                            <td>${s.order}</td>
                            <td>
                                <span class="status-badge ${s.isActive ? 'active' : 'inactive'}">
                                    ${s.isActive ? 'Active' : 'Inactive'}
                                </span>
                            </td>
                            <td>
                                <button class="btn-icon edit" onclick="openEditStatModal(${s.id})" title="Edit">✏</button>
                                <button class="btn-icon delete" onclick="deleteStat(${s.id})" title="Delete">🗑</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (err) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">❌</span>
                <div class="empty-title">Failed to Load Stats</div>
                <div class="empty-desc">${esc(err.message)}</div>
            </div>
        `;
    }
}

function openAddStatModal() {
    currentStatId = null;
    setEl('statModalTitle', '➕ Add Stat');
    setEl('statLabel', '');
    setEl('statValue', '');
    setEl('statIcon', '');
    setEl('statOrder', 0);
    setEl('statIsActive', 'true');

    const status = document.getElementById('statStatus');
    if (status) {
        status.className = 'status-msg';
        status.textContent = '';
    }

    showModal('statModal');
}

async function openEditStatModal(id) {
    currentStatId = id;
    setEl('statModalTitle', '🖋️ Edit Stat');

    try {
        const stats = await API.getStatsAdmin();
        const s = stats.find(x => x.id === id);

        if (!s) {
            Toast.error('Stat not found');
            return;
        }

        setEl('statLabel', s.label);
        setEl('statValue', s.value);
        setEl('statIcon', s.icon || '');
        setEl('statOrder', s.order);
        setEl('statIsActive', s.isActive ? 'true' : 'false');

        const status = document.getElementById('statStatus');
        if (status) {
            status.className = 'status-msg';
            status.textContent = '';
        }

        showModal('statModal');
    } catch (err) {
        Toast.error('Failed to load: ' + err.message);
    }
}

async function saveStat() {
    const statusDiv = document.getElementById('statStatus');

    const data = {
        label: document.getElementById('statLabel').value.trim(),
        value: parseInt(document.getElementById('statValue').value) || 0,
        icon: document.getElementById('statIcon').value.trim(),
        order: parseInt(document.getElementById('statOrder').value) || 0,
        isActive: document.getElementById('statIsActive').value === 'true'
    };

    if (!data.label || !data.value) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ Label and Value are required';
        return;
    }

    const saveBtn = document.querySelector('#statModal .btn-submit');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '⏳ Saving...';
    }

    try {
        if (currentStatId) {
            await API.updateStat(currentStatId, data);
            Toast.success('✅ Stat updated!');
        } else {
            await API.createStat(data);
            Toast.success('✅ Stat created!');
        }

        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ Saved!';

        setTimeout(() => {
            closeModal('statModal');
            loadStats();
        }, 800);
    } catch (err) {
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Save Stat';
        }
    }
}

async function deleteStat(id) {
    if (!confirm('Delete this stat? This cannot be undone.')) return;

    try {
        await API.deleteStat(id);
        Toast.success('Stat deleted');
        loadStats();
    } catch (err) {
        Toast.error('Failed to delete: ' + err.message);
    }
}
// 🆕 Function ya Kupakia Picha kwenye Add Content
function handleNewContentImageUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    // Angalia ukubwa (Max 2MB)
    if (file.size > 2 * 1024 * 1024) {
        Toast.error('Picha ni kubwa mno (Max 2MB)');
        event.target.value = '';
        return;
    }

    if (!file.type.startsWith('image/')) {
        Toast.error('Tafadhali chagua faili la picha');
        event.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const base64 = e.target.result;
        document.getElementById('newContentImageBase64').value = base64;
        document.getElementById('newContentImageName').textContent = file.name;
        document.getElementById('newContentImageName').style.color = '#16a34a';
    };
    reader.readAsDataURL(file);
}

// ================================================================
// HELPER — Set element value/text
// ================================================================
function setEl(id, value) {
    const el = document.getElementById(id);
    if (el) {
        if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') {
            el.value = value;
        } else {
            el.textContent = value;
        }
    }
}
// ================================================================
// MAIL SYSTEM — SUPER ADMIN DASHBOARD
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

    const navIds = ['inbox', 'pending', 'minutes', 'sent', 'drafts', 'starred'];
    navIds.forEach(nav => {
        const btn = document.getElementById(`mail-nav-${nav}`);
        if (btn) btn.classList.remove('active');
    });
    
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
        
        const colors = ['#3b82f6', '#8b5cf6', '#10b981', '#d4af37', '#ef4444', '#14b8a6'];
        const colorIndex = displayName.length % colors.length;
        const avatarColor = colors[colorIndex];

        let badges = '';
        if (msg.isMinute) {
            badges += `<span style="font-size: 9px; font-weight: 900; padding: 2px 6px; border-radius: 4px; background: rgba(139,92,246,0.15); color: #7c3aed; letter-spacing: 0.5px;">📝 MINUTE</span>`;
        }
        if (isClosed) {
            badges += `<span style="font-size: 9px; font-weight: 900; padding: 2px 6px; border-radius: 4px; background: rgba(100,116,139,0.15); color: #475569; letter-spacing: 0.5px;">🔒 CLOSED</span>`;
        } else if (isPending) {
            badges += `<span style="font-size: 9px; font-weight: 900; padding: 2px 6px; border-radius: 4px; background: rgba(212, 175, 55,0.15); color: #b45309; letter-spacing: 0.5px;">⏳ IN PROGRESS</span>`;
        }
        if (msg.isStarred) {
            badges += `<span style="font-size: 14px;">⭐</span>`;
        }
        
        return `
            <div class="mail-item ${isUnread ? 'unread' : ''}" onclick="viewMailDetail('${msg.id}')">
                <div class="mi-avatar" style="background: ${avatarColor}15; color: ${avatarColor}; border: 1.5px solid ${avatarColor}30;">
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
    
    body.innerHTML = `
        <div style="text-align: center; padding: 60px; color: var(--gray-500);">
            <div style="font-size: 40px; margin-bottom: 10px; opacity: 0.5;">⏳</div>
            <div style="font-weight: 700;">Loading message...</div>
        </div>
    `;

    try {
        let msg = await API.getInternalMailById(id); 
        if (!msg) {
            body.innerHTML = `<div style="color: var(--red); text-align: center; padding: 40px; font-weight: 800;">❌ Message not found.</div>`;
            return;
        }
        
        if (!window.mailCache) window.mailCache = {};
        window.mailCache[id] = msg;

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
        
        let totalAtts = 0;
        if (msg.attachments && Array.isArray(msg.attachments)) totalAtts += msg.attachments.length;
        if (msg.attendance && Array.isArray(msg.attendance)) {
            msg.attendance.forEach(att => {
                if (att.attachments && Array.isArray(att.attachments)) totalAtts += att.attachments.length;
            });
        }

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

// ================= 7. RENDER WORKFLOW CHAIN =================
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
                
                let actionClass = 'attended';
                let actionLabel = 'Attended';
                if (action.includes('created') || action === 'send') { 
                    actionClass = 'created'; actionLabel = 'Created'; 
                } else if (action.includes('assign')) { 
                    actionClass = 'assigned'; actionLabel = 'Assigned'; 
                } else if (action.includes('close')) { 
                    actionClass = 'closed'; actionLabel = 'Closed'; 
                }

                let assignHtml = '';
                if (att.assignedTo && att.assignedTo.length > 0) {
                    const names = att.assignedNames && att.assignedNames.length > 0 
                        ? att.assignedNames : ['Unknown'];
                    assignHtml = `
                        <div class="md-tl-assign-pill">
                            ➡️ Assigned to: <strong>${names.map(n => esc(n)).join(', ')}</strong>
                        </div>`;
                }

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

// ================= 8. HELPERS =================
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

function closeMailDetailView() {
    document.getElementById('mailListView').style.display = 'flex';
    document.getElementById('mailDetailView').style.display = 'none';
    currentMailId = null;
}

function refreshCurrentMailbox() {
    if (!currentMailBoxType) return;
    delete mailListCache[currentMailBoxType];
    delete mailListCacheTime[currentMailBoxType];
    loadMailboxMessages(currentMailBoxType);
    showToast('🔄 Refreshed', 'info');
}

// ================= 9. HOOK INTO switchTab =================
(function hookMailCenter() {
    const _orig = window.switchTab;
    if (typeof _orig !== 'function' || _orig.__mailHooked) return;
    const wrapped = function(tabId, event) {
        const result = _orig.call(this, tabId, event);
        if (tabId === 'tab-mail-center') {
            if (!document.getElementById('tab-mail-center').classList.contains('active')) {
                switchMailBox('inbox');
            }
            loadMailBadges();
        }
        return result;
    };
    wrapped.__mailHooked = true;
    window.switchTab = wrapped;
})();
// ================================================================
// MAIL SYSTEM — HELPER STATE
// ================================================================
let currentMinuteAttachments = [];
let currentAttendAttachments = [];
let currentCloseAttachments = [];

// ================================================================
// 10. COMPOSE MAIL
// ================================================================
async function openComposeMailModal() {
    closeAllMailModals();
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

    if (allMailUsers.length === 0) {
        try {
            const users = await API.getUsers();
            const currentUser = Auth.getUser();
            allMailUsers = (users || []).filter(u => u.id !== currentUser.userId && u.role !== 'SuperAdmin');
        } catch (err) {
            console.error("Failed to load users:", err);
            showToast('⚠ Imeshindwa kupata orodha ya watumiaji.', 'warning');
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
            showToast('⚠ Too Large: ' + file.name, 'error');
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
    
    if (selectedSendTo.length === 0) return showToast('Please select at least one recipient', 'error');
    if (!subject) return showToast('Please enter a subject', 'error');
    if (!body) return showToast('Please write a message', 'error');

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

        showToast('✅ Message sent successfully!', 'success');
        closeComposeModal();
        loadMailBadges();
        if (currentMailBoxType === 'sent') loadMailboxMessages('sent');
        
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
        btn.innerHTML = originalBtn; btn.disabled = false;
    }
}

async function saveMailDraft() {
    const subject = document.getElementById('mailSubject').value.trim();
    const body = document.getElementById('mailBody').value.trim();
    
    if (!subject && !body) return showToast('Write something to save', 'error');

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
        showToast('💾 Draft saved!', 'success');
        closeComposeModal();
        if (currentMailBoxType === 'drafts') loadMailboxMessages('drafts');
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    }
}

// ================================================================
// 11. MINUTE COMPOSE
// ================================================================
async function openMinuteComposeModal() {
    closeAllMailModals();
    document.getElementById('minuteSubject').value = '';
    document.getElementById('minuteBody').value = '';
    currentMinuteAttachments = [];
    document.getElementById('minuteAttachList').innerHTML = '';
    
    const select = document.getElementById('minuteAssignTo');
    select.innerHTML = '<option value="">-- Select Person --</option>';
    
    if (allMailUsers.length === 0) {
        try {
            const users = await API.getUsers();
            const curUser = Auth.getUser();
            allMailUsers = (users || []).filter(u => u.id !== curUser.userId && u.role !== 'SuperAdmin');
        } catch (err) {
            console.error("Failed to load users:", err);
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
            showToast('⚠ Too Large: ' + file.name, 'error');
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
    
    if (!subject || !assignToId || !body) return showToast('Please fill all required fields', 'error');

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
        
        showToast('✅ Minute created and assigned!', 'success');
        closeModal('minuteComposeModal');
        loadMailBadges();
        if (currentMailBoxType === 'minutes') loadMailboxMessages('minutes');
        
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
        btn.innerHTML = originalBtn; btn.disabled = false;
    }
}

// ================================================================
// 12. ATTEND MODAL
// ================================================================
async function openAttendModal(mailId) {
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
            showToast('⚠ Too Large: ' + file.name, 'error');
            return;
        }
        if (currentAttendAttachments.find(f => f.name === file.name && f.size === file.size)) return;
        currentAttendAttachments.push(file);
    });

    list.innerHTML = currentAttendAttachments.map((file, index) => `
        <div class="mc-attach-chip"><span>📎</span><span>${file.name}</span><button onclick="event.stopPropagation(); removeAttendAttachment(${index})" class="rm">✕</button></div>
    `).join('');
    
    event.target.value = '';
}

function removeAttendAttachment(index) {
    currentAttendAttachments.splice(index, 1);
    document.getElementById('attendAttachList').innerHTML = currentAttendAttachments.map((file, idx) => `
        <div class="mc-attach-chip"><span>📎</span><span>${file.name}</span><button onclick="event.stopPropagation(); removeAttendAttachment(${idx})" class="rm">✕</button></div>
    `).join('');
}

async function submitAttend() {
    const mailId = currentMailId;
    if (!mailId) return;

    const comment = (document.getElementById('attendComment')?.value || '').trim();
    const assignToVal = document.getElementById('attendAssignTo')?.value;
    const assignTo = assignToVal ? [parseInt(assignToVal)] : [];
    const btn = document.getElementById('attendSubmitBtn');

    if (!comment && assignTo.length === 0) {
        showToast('Tafadhali andika maoni au chagua mtu.', 'warning');
        return;
    }

    const originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '⏳ Processing...';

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

        showToast('✅ Maoni yamewekwa.', 'success');
        document.getElementById('attendMailModal')?.classList.remove('show');

        if (window.mailCache && window.mailCache[mailId]) delete window.mailCache[mailId];
        Object.keys(mailListCache).forEach(k => delete mailListCache[k]);

        await viewMailDetail(mailId);
        loadMailBadges();
        if (currentMailBoxType) loadMailboxMessages(currentMailBoxType);

    } catch (err) {
        showToast('❌ ' + err.message, 'error');
        btn.disabled = false;
        btn.innerHTML = originalHtml;
    }
}

// ================================================================
// 13. CLOSE WORKFLOW
// ================================================================
async function closeCurrentMail() {
    if (!currentMailId) return;
    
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
            showToast('⚠ Too Large: ' + file.name, 'error');
            return;
        }
        if (currentCloseAttachments.find(f => f.name === file.name && f.size === file.size)) return;
        currentCloseAttachments.push(file);
    });

    list.innerHTML = currentCloseAttachments.map((file, index) => `
        <div class="mc-attach-chip"><span>📎</span><span>${file.name}</span><button onclick="event.stopPropagation(); removeCloseAttachment(${index})" class="rm">✕</button></div>
    `).join('');
    
    event.target.value = '';
}

function removeCloseAttachment(index) {
    currentCloseAttachments.splice(index, 1);
    document.getElementById('closeAttachList').innerHTML = currentCloseAttachments.map((file, idx) => `
        <div class="mc-attach-chip"><span>📎</span><span>${file.name}</span><button onclick="event.stopPropagation(); removeCloseAttachment(${idx})" class="rm">✕</button></div>
    `).join('');
}

async function submitCloseWorkflow() {
    const comment = (document.getElementById('closeComment')?.value || '').trim();
    const assignToVal = document.getElementById('closeAssignTo')?.value;
    const assignTo = assignToVal ? [parseInt(assignToVal)] : [];
    const btn = document.getElementById('closeSubmitBtn');

    if (!comment) {
        showToast('Tafadhali andika kile kilichofanyika.', 'warning');
        return;
    }

    const originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '⏳ Closing...';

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

        showToast('✅ Workflow imefungwa.', 'success');
        document.getElementById('closeWorkflowModal')?.classList.remove('show');

        if (window.mailCache && window.mailCache[currentMailId]) delete window.mailCache[currentMailId];
        Object.keys(mailListCache).forEach(k => delete mailListCache[k]);

        await viewMailDetail(currentMailId);
        loadMailBadges();
        if (currentMailBoxType) loadMailboxMessages(currentMailBoxType);

    } catch (err) {
        showToast('❌ ' + err.message, 'error');
        btn.disabled = false;
        btn.innerHTML = originalHtml;
    }
}

// ================================================================
// 14. REPLY
// ================================================================
async function openReplyModal(originalId) {
    const msg = await API.getInternalMailById(originalId);
    if (!msg) return;

    let modal = document.getElementById('replyMailModal');
    if (modal) modal.remove();

    document.body.insertAdjacentHTML('beforeend', `
        <div class="modal-overlay show" id="replyMailModal">
            <div class="modal-box" style="max-width: 600px; padding: 0; overflow: hidden; border-radius: 16px;">
                <div style="background: linear-gradient(135deg, #0288D1, #01579B); padding: 20px 24px; color: white; display: flex; justify-content: space-between; align-items: center;">
                    <h3 style="margin: 0; font-size: 18px; font-weight: 800;">↩️ Reply: ${esc(msg.subject)}</h3>
                    <button onclick="document.getElementById('replyMailModal').remove()" style="background: rgba(255,255,255,0.15); border: none; color: white; width: 32px; height: 32px; border-radius: 50%; font-size: 18px; cursor: pointer;">✕</button>
                </div>
                <div style="padding: 24px; background: #f8fafc;">
                    <textarea id="replyBody" rows="6" placeholder="Write your reply here..." style="width: 100%; padding: 14px; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 14px; font-family: inherit; resize: vertical;"></textarea>
                </div>
                <div style="padding: 16px 24px; background: white; border-top: 1px solid #e2e8f0; display: flex; justify-content: flex-end; gap: 10px;">
                    <button onclick="document.getElementById('replyMailModal').remove()" style="padding: 10px 20px; background: #f1f5f9; color: #475569; border: 1.5px solid #cbd5e1; border-radius: 8px; font-weight: 700; cursor: pointer; font-family: inherit;">Cancel</button>
                    <button onclick="submitReply('${originalId}')" style="padding: 10px 24px; background: linear-gradient(135deg, #d4af37, #b8962e); color: white; border: none; border-radius: 8px; font-weight: 800; cursor: pointer; font-family: inherit;">📤 Send Reply</button>
                </div>
            </div>
        </div>
    `);
}

async function submitReply(originalId) {
    const body = document.getElementById('replyBody').value.trim();
    if (!body) return showToast('Reply body is required', 'error');

    const btn = document.querySelector(`#replyMailModal button[onclick="submitReply('${originalId}')"]`);
    const originalBtn = btn.innerHTML;
    btn.innerHTML = '⏳ Sending...'; btn.disabled = true;

    try {
        await API.replyInternalMail(originalId, { body, attachments: [] });

        Object.keys(mailListCache).forEach(k => delete mailListCache[k]);

        if (window.mailCache && window.mailCache[originalId]) {
            delete window.mailCache[originalId];
        }

        showToast('✅ Reply sent successfully!', 'success');
        document.getElementById('replyMailModal').remove();
        loadMailBadges();
        if (currentMailId == originalId) viewMailDetail(originalId);
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
        btn.innerHTML = originalBtn; btn.disabled = false;
    }
}

// ================================================================
// 15. STAR / ARCHIVE / DELETE
// ================================================================
async function toggleStarCurrentMail() {
    if (!currentMailId) return;
    try {
        const res = await API.starMail(currentMailId);
        document.getElementById('btnStarMail').textContent = res.isStarred ? '⭐' : '☆';
        showToast(res.isStarred ? '⭐ Message starred' : 'Star removed', 'success');
        loadMailboxMessages(currentMailBoxType);
    } catch (err) { showToast('❌ ' + err.message, 'error'); }
}

async function toggleArchiveCurrentMail() {
    if (!currentMailId) return;
    try {
        const res = await API.archiveMail(currentMailId);
        document.getElementById('btnArchiveMail').textContent = res.isArchived ? '📂' : '📁';
        showToast(res.isArchived ? '📂 Message archived' : 'Message unarchived', 'success');
        loadMailboxMessages(currentMailBoxType);
    } catch (err) { showToast('❌ ' + err.message, 'error'); }
}

async function deleteCurrentMail() {
    if (!currentMailId) return;
    if (!confirm('Delete this message? It will move to trash.')) return;
    try {
        await API.deleteMail(currentMailId);
        showToast('🗑️ Message moved to trash.', 'success');
        closeMailDetailView();
        loadMailboxMessages(currentMailBoxType);
        loadMailBadges();
    } catch (err) { showToast('❌ ' + err.message, 'error'); }
}

// ================================================================
// 16. ATTACHMENTS VIEWER
// ================================================================
function openAttachmentsModal(id) {
    const msg = window.mailCache[id];
    if (!msg) {
        showToast('❌ Message data not found.', 'error');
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
                <div style="display:flex; justify-content:space-between; align-items:center; background:white; border:1.5px solid #e2e8f0; padding:14px 18px; border-radius:12px; margin-bottom:10px;">
                    <div style="display:flex; align-items:center; gap:14px;">
                        <div style="width: 40px; height: 40px; background: #f8fafc; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 20px;">
                            ${icon}
                        </div>
                        <div>
                            <div style="font-weight:800; color:#0f172a; font-size:14px;">${esc(att.name)}</div>
                            <div style="font-size:11px; color:#64748b; margin-top:2px;">${sizeStr} • <span style="color:#0288D1; font-weight:800;">${esc(att.source)}</span></div>
                        </div>
                    </div>
                    <button onclick="downloadMailAttachment('${att.data}', '${esc(att.name)}')" style="padding:8px 16px; background:#f0fdfa; color:#0288D1; border:1.5px solid #99f6e4; border-radius:8px; font-weight:800; cursor:pointer; font-size:12px;">
                        ⬇️ Download
                    </button>
                </div>
            `;
        }).join('');
    }

    document.getElementById('attachmentsCount').textContent = `${allFiles.length} file(s) attached`;
    document.getElementById('attachmentsListBody').innerHTML = filesHtml;
    document.getElementById('viewAttachmentsModal').classList.add('show');
}

function downloadMailAttachment(fileData, fileName) {
    if (!fileData) return showToast('File data is missing', 'error');
    
    const a = document.createElement('a');
    a.href = fileData;
    a.download = fileName || 'attachment';
    document.body.appendChild(a);
    a.click();
    a.remove();
    
    showToast('⬇️ Downloading ' + fileName, 'info');
}
setInterval(() => {
    if (document.getElementById('tab-mail-center')?.classList.contains('active')) {
        loadMailBadges();
    }
}, 30000);
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(() => {
        loadMailBadges().catch(() => {});
    }, 3000);
});
function closeAllMailModals() {
    document.querySelectorAll('.mc-overlay').forEach(m => m.classList.remove('show'));
    document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('show'));
}
document.addEventListener('DOMContentLoaded', () => {
    loadAboutUsContent();
});

let aboutQuill = null;
function initAboutEditor() {
    if (aboutQuill) return; 

    aboutQuill = new Quill('#aboutDescriptionEditor', {
        theme: 'snow',
        modules: {
            toolbar: [
                ['bold', 'italic', 'underline', 'strike'],        // Text formatting
                [{ 'list': 'ordered'}, { 'list': 'bullet' }],    // Numbers & Bullets
                [{ 'header': [1, 2, 3, false] }],                 // Headers
                [{ 'align': [] }],                                // Alignment
                ['link', 'clean']                                 // Link na Clear format
            ]
        },
        placeholder: 'Andika maelezo hapa... Unaweza kuweka Bold, Underline, Numbers n.k.'
    });

    // Sasisha input ya siri kila unapoandika
    aboutQuill.on('text-change', function() {
        document.getElementById('aboutDescription').value = aboutQuill.root.innerHTML;
    });
}

// 2. Handle Image Upload (Kutoka Local Storage)
function handleAboutImageUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    // Angalia ukubwa (Max 2MB)
    if (file.size > 2 * 1024 * 1024) {
        Toast.error('Picha ni kubwa mno (Max 2MB)');
        event.target.value = '';
        return;
    }

    if (!file.type.startsWith('image/')) {
        Toast.error('Tafadhali chagua faili la picha');
        event.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const base64 = e.target.result;
        
        // Hifadhi kwenye input ya siri
        document.getElementById('aboutImageBase64').value = base64;
        
        // Onyesha Preview
        const preview = document.getElementById('aboutImagePreview');
        preview.innerHTML = `<img src="${base64}" style="width: 100%; height: 100%; object-fit: cover;">`;
        preview.style.border = '2px solid #22c55e'; // Green border to show success
    };
    reader.readAsDataURL(file);
}

// 3. Ondoa Picha
function removeAboutImage() {
    document.getElementById('aboutImageBase64').value = '';
    document.getElementById('aboutImageInput').value = '';
    const preview = document.getElementById('aboutImagePreview');
    preview.innerHTML = '<span>🖼️</span>';
    preview.style.border = '2px dashed #cbd5e1';
}
// Function ya kubadilisha tabs ndani ya About Us
function switchAboutSubTab(subtabName, btn) {
    // Ficha zote
    document.querySelectorAll('#tab-about-us-manager .content-subtab').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('#tab-about-us-manager .subtab-btn').forEach(el => el.classList.remove('active'));
    
    // Onyesha iliyochaguliwa
    document.getElementById('about-subtab-' + subtabName).classList.add('active');
    if (btn) btn.classList.add('active');
}
// ================================================================
// LOAD ABOUT US CONTENT (ILIBORESHWA)
// ================================================================
async function loadAboutUsContent() {
    try {
        // 1. Hakikisha Quill Editor imeanzishwa kabla ya kupakia data
        initAboutEditor();
        
        // 2. Vuta content zote kutoka API
        const content = await API.getSiteContent();
        
        // 3. Badilisha Array kuwa Object kwa urahisi wa kusoma
        const contentMap = {};
        if (Array.isArray(content)) {
            content.forEach(item => { contentMap[item.key] = item.value; });
        } else if (content && typeof content === 'object') {
            Object.assign(contentMap, content);
        }
        
        // Helper function ya kuweka value kwenye input
        const setVal = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.value = val || '';
        };
        
        // ===== 1. TAARIFA ZA JUMLA (General Info) =====
        setVal('aboutCompanyName', contentMap.about_company_name || contentMap.company_name);
        setVal('aboutCompanySubtitle', contentMap.about_company_subtitle || contentMap.company_subtitle);
        
        // ===== 2. PICHA YA HERO (Hero Image) =====
        const imageUrl = contentMap.about_image_url || contentMap.about_image || '';
        if (imageUrl) {
            document.getElementById('aboutImageBase64').value = imageUrl;
            const preview = document.getElementById('aboutImagePreview');
            if (preview) {
                preview.innerHTML = `<img src="${imageUrl}" style="width:100%;height:100%;object-fit:cover;">`;
                preview.style.border = '2px solid #22c55e';
            }
        } else {
            removeAboutImage();
        }
        
        // ===== 3. MAELEZO (Quill Editor) =====
        const descHtml = contentMap.about_description || contentMap.about_text || '';
        if (aboutQuill) {
            aboutQuill.root.innerHTML = descHtml;
        }
        // Weka kwenye hidden input pia
        document.getElementById('aboutDescription').value = descHtml;
        
        // ===== 4. MITANDAO YA KIJAMII (Social Media) =====
        setVal('socialFacebook', contentMap.social_facebook);
        setVal('socialInstagram', contentMap.social_instagram);
        setVal('socialWhatsapp', contentMap.social_whatsapp);
        setVal('socialLinkedin', contentMap.social_linkedin);
        setVal('socialTwitter', contentMap.social_twitter);
        setVal('socialYoutube', contentMap.social_youtube);
        
        // ===== 5. DIRA, MISHENI NA DHIMA (Vision, Mission, Values) =====
        setVal('aboutVision', contentMap.about_vision || contentMap.vision_text);
        setVal('aboutMission', contentMap.about_mission || contentMap.mission_text);
        setVal('aboutValues', contentMap.about_values || contentMap.values_text);
        
        // ===== 6. SHUGHULI (Activities) =====
        setVal('activity1Title', contentMap['about_activity_1_title']);
        setVal('activity1Desc', contentMap['about_activity_1_desc']);
        setVal('activity1Image', contentMap['about_activity_1_image']);
        if (contentMap['about_activity_1_image']) {
            document.getElementById('activity1ImageName').textContent = 'Picha imepakiwa';
            document.getElementById('activity1ImageName').style.color = '#16a34a';
        }

        setVal('activity2Title', contentMap['about_activity_2_title']);
        setVal('activity2Desc', contentMap['about_activity_2_desc']);
        setVal('activity2Image', contentMap['about_activity_2_image']);
        if (contentMap['about_activity_2_image']) {
            document.getElementById('activity2ImageName').textContent = 'Picha imepakiwa';
            document.getElementById('activity2ImageName').style.color = '#16a34a';
        }
        // Load Features
        setVal('feature1', contentMap['home_feature_1']);
        setVal('feature2', contentMap['home_feature_2']);
        setVal('feature3', contentMap['home_feature_3']);

        setVal('activity3Title', contentMap['about_activity_3_title']);
        setVal('activity3Desc', contentMap['about_activity_3_desc']);
        setVal('activity3Image', contentMap['about_activity_3_image']);
        if (contentMap['about_activity_3_image']) {
            document.getElementById('activity3ImageName').textContent = 'Picha imepakiwa';
            document.getElementById('activity3ImageName').style.color = '#16a34a';
        }
        
        console.log('✅ About Us content loaded successfully');
        
    } catch (err) {
        console.error('Load About Us error:', err);
        const statusDiv = document.getElementById('aboutUsStatus');
        if (statusDiv) {
            statusDiv.className = 'status-msg error';
            statusDiv.textContent = '⚠ Imeshindikana kupakia taarifa: ' + err.message;
            statusDiv.style.display = 'block';
        }
    }
}
function handleActivityImageUpload(event, activityNumber) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
        Toast.error('Picha ni kubwa mno (Max 2MB)');
        event.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        const base64 = e.target.result;
        document.getElementById(`activity${activityNumber}Image`).value = base64;
        document.getElementById(`activity${activityNumber}ImageName`).textContent = file.name;
        document.getElementById(`activity${activityNumber}ImageName`).style.color = '#16a34a';
    };
    reader.readAsDataURL(file);
}
// ================================================================
// SAVE ABOUT US CONTENT (FIXED)
// ================================================================
async function saveAboutUsContent() {
    const statusDiv = document.getElementById('aboutUsStatus');
    statusDiv.className = 'status-msg';
    statusDiv.textContent = '⏳ Inahifadhi...';
    statusDiv.style.display = 'block';
    const descriptionHtml = aboutQuill ? aboutQuill.root.innerHTML : '';
    const imageBase64 = document.getElementById('aboutImageBase64')?.value || '';
    
    // 2. Chukua data za Shughuli (Activities)
    const activity1Title = document.getElementById('activity1Title')?.value.trim() || '';
    const activity1Desc = document.getElementById('activity1Desc')?.value.trim() || '';
    const activity1Image = document.getElementById('activity1Image')?.value || ''; // 🆕

    const activity2Title = document.getElementById('activity2Title')?.value.trim() || '';
    const activity2Desc = document.getElementById('activity2Desc')?.value.trim() || '';
    const activity2Image = document.getElementById('activity2Image')?.value || ''; // 🆕

    const activity3Title = document.getElementById('activity3Title')?.value.trim() || '';
    const activity3Desc = document.getElementById('activity3Desc')?.value.trim() || '';
    const activity3Image = document.getElementById('activity3Image')?.value || ''; // 🆕
    // Chukua data za Takwimu
    const stat1Number = document.getElementById('stat1Number')?.value.trim() || '';
    const stat1Label = document.getElementById('stat1Label')?.value.trim() || '';
    const stat1Desc = document.getElementById('stat1Desc')?.value.trim() || '';

    const stat2Number = document.getElementById('stat2Number')?.value.trim() || '';
    const stat2Label = document.getElementById('stat2Label')?.value.trim() || '';
    const stat2Desc = document.getElementById('stat2Desc')?.value.trim() || '';

    const stat3Number = document.getElementById('stat3Number')?.value.trim() || '';
    const stat3Label = document.getElementById('stat3Label')?.value.trim() || '';
    const stat3Desc = document.getElementById('stat3Desc')?.value.trim() || '';
    // Chukua thamani za vipengele
    const feature1 = document.getElementById('feature1')?.value.trim() || '';
    const feature2 = document.getElementById('feature2')?.value.trim() || '';
    const feature3 = document.getElementById('feature3')?.value.trim() || '';

    // 3. Tengeneza Object ya data zote
    const fieldsToUpdate = {
        // General
        'about_company_name': document.getElementById('aboutCompanyName')?.value.trim(),
        'about_company_subtitle': document.getElementById('aboutCompanySubtitle')?.value.trim(),
        'about_image_url': imageBase64,
        'about_description': descriptionHtml,
        
        // Social Media (Tumia optional chaining ?. ili kuzuia kosa kama field haipo)
        'social_facebook': document.getElementById('socialFacebook')?.value.trim(),
        'social_instagram': document.getElementById('socialInstagram')?.value.trim(),
        'social_whatsapp': document.getElementById('socialWhatsapp')?.value.trim(),
        'social_linkedin': document.getElementById('socialLinkedin')?.value.trim(),
        
        // Vision / Mission / Values
        'about_vision': document.getElementById('aboutVision')?.value.trim(),
        'about_mission': document.getElementById('aboutMission')?.value.trim(),
        'about_values': document.getElementById('aboutValues')?.value.trim(),
        
        // Activities (Shughuli)
        'about_activity_1_title': activity1Title,
        'about_activity_1_desc': activity1Desc,
        'about_activity_1_image': activity1Image, // 🆕
        'about_activity_2_title': activity2Title,
        'about_activity_2_desc': activity2Desc,
        'about_activity_2_image': activity2Image, // 🆕
        'about_activity_3_title': activity3Title,
        'about_activity_3_desc': activity3Desc,
        'about_activity_3_image': activity3Image,  // 🆕
         // Hifadhi Takwimu
        'about_stat_1_number': stat1Number,
        'about_stat_1_label': stat1Label,
        'about_stat_1_desc': stat1Desc,
        'about_stat_2_number': stat2Number,
        'about_stat_2_label': stat2Label,
        'about_stat_2_desc': stat2Desc,
        'about_stat_3_number': stat3Number,
        'about_stat_3_label': stat3Label,
        'about_stat_3_desc': stat3Desc,

        'home_feature_1': feature1,
        'home_feature_2': feature2,
        'home_feature_3': feature3
    };
    
    try {
        // 4. Vuta content zote zilizopo kwenye database
        let existing = await API.getSiteContent();
        if (!Array.isArray(existing)) existing = [];
        const existingKeys = existing.map(c => c.key);
        
        // 5. Pitia kila key na u-save
        for (const [key, value] of Object.entries(fieldsToUpdate)) {
            // 🆕 KAMATA KOSA: Kama value ni tupu au undefined, RUKA (usi-save)
            if (value === undefined || value === null || value === '') {
                continue; 
            }
            
            // Kama key ipo, update. Kama haipo, create.
            if (existingKeys.includes(key)) {
                await API.updateSiteContent(key, value);
            } else {
                await API.createSiteContent({ key, value, category: 'about' });
            }
        }
        
        // 6. Onyesha ujumbe wa mafanikio
        statusDiv.className = 'status-msg success';
        statusDiv.textContent = '✓ About Us content updated successfully!';
        Toast.success('✅ About Us imehifadhiwa!');
        
        setTimeout(() => { statusDiv.style.display = 'none'; }, 3000);
        // Load Stats
        setVal('stat1Number', contentMap['about_stat_1_number'] || '2025');
        setVal('stat1Label', contentMap['about_stat_1_label'] || 'Mwaka wa Kuanzishwa');
        setVal('stat1Desc', contentMap['about_stat_1_desc'] || 'Kampuni ilianzishwa kufuatia mwongozo wa Serikali wa SPV.');

        setVal('stat2Number', contentMap['about_stat_2_number'] || '9+');
        setVal('stat2Label', contentMap['about_stat_2_label'] || 'Miradi ya Kimkakati');
        setVal('stat2Desc', contentMap['about_stat_2_desc'] || 'Miradi inayolenga kuongeza mapato na huduma kwa wananchi.');

        setVal('stat3Number', contentMap['about_stat_3_number'] || '100%');
        setVal('stat3Label', contentMap['about_stat_3_label'] || 'Uadilifu na Ubora');
        setVal('stat3Desc', contentMap['about_stat_3_desc'] || 'Tunajitolea kutoa huduma bora kwa viwango vya kimataifa.');
        
    } catch (err) {
        console.error('Save About Us error:', err);
        statusDiv.className = 'status-msg error';
        statusDiv.textContent = '⚠ ' + err.message;
        Toast.error('Imeshindikana kuhifadhi: ' + err.message);
    }
}