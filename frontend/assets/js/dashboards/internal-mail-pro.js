// ================================================================
// MAK DC INVESTMENT — INTERNAL MAIL & MINUTES PRO (V3.0 BLUE UI)
// Moduli moja ya kisasa kwa dashboards zote:
//   1. Official Minute & Memo Sheet (Print / Save as PDF)
//   2. In-Browser Attachment Preview (PDF & Images)
//   3. Reply with File Attachments + Forward Mail
//   4. Smart Filter Pills (All / Unread / Urgent / Minutes)
//   5. Live Pop-up Alerts for Incoming Mails & Minutes
// ================================================================
(function () {
    'use strict';

    const IMP = {
        box: 'inbox',
        pill: 'all',
        cache: {},
        cacheTime: {},
        TTL: 20000,
        list: [],
        current: null,
        users: [],
        lastUnreadTotal: null,
        replyFiles: [],
        fwdTo: [],
        fwdFiles: []
    };

    const $ = (id) => document.getElementById(id);
    const E = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const fmtDateTime = (d) => d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

    function timeAgo(dateStr) {
        if (!dateStr) return '—';
        const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
        if (diff < 60) return 'Just now';
        if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
        if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
        if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
        return fmtDate(dateStr);
    }

    function notify(title, msg, type = 'success') {
        if (typeof modernToast === 'function') return modernToast(title, msg, type);
        if (typeof showToast === 'function') return showToast(`${title}: ${msg}`, type);
        console.log(`[${type}] ${title}: ${msg}`);
    }

    function blobFromDataUrl(dataUrl) {
        try {
            const [head, b64] = dataUrl.split(',');
            const mime = (head.match(/:(.*?);/) || [])[1] || 'application/octet-stream';
            const bin = atob(b64), arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            return { url: URL.createObjectURL(new Blob([arr], { type: mime })), mime };
        } catch (_) {
            return { url: dataUrl, mime: '' };
        }
    }

    // ================================================================
    // MODERN EXECUTIVE MAIL CSS (BRAND BLUE #01579B / #0288D1 + GOLD)
    // ================================================================
    const CSS = `
    /* Unified Blue Mail Theme Overrides */
    .mail-sidebar .compose-btn, .btn-compose-mail {
        background: linear-gradient(135deg, #0288D1, #01579B) !important;
        color: #fff !important;
        border-bottom: 2px solid #d4af37 !important;
    }
    .mail-nav-item.active, .mail-sidebar a.active {
        background: rgba(2, 136, 209, 0.12) !important;
        color: #01579B !important;
        border-left: 3px solid #0288D1 !important;
        font-weight: 800 !important;
    }

    /* Smart Filter Pills */
    .imp-pills { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
    .imp-pill {
        border: 1.5px solid #e2e8f0; background: #fff; color: #475569;
        padding: 6px 14px; border-radius: 99px; font-size: 12px; font-weight: 700;
        cursor: pointer; font-family: inherit; transition: all .15s;
    }
    .imp-pill:hover { border-color: #0288D1; color: #01579B; }
    .imp-pill.active { background: #01579B; color: #fff; border-color: #01579B; }
    .imp-pill i { font-style: normal; background: #ef4444; color: #fff; border-radius: 99px; padding: 0 6px; margin-left: 5px; font-size: 10px; }

    /* Mail List Item */
    .imp-item {
        display: flex; gap: 15px; padding: 15px 18px; background: #fff;
        border: 1.5px solid #e2e8f0; border-radius: 14px; margin-bottom: 9px;
        cursor: pointer; transition: all .18s; align-items: flex-start;
    }
    .imp-item:hover { border-color: #0288D1; transform: translateY(-1px); box-shadow: 0 8px 20px rgba(2,136,209,.08); }
    .imp-item.unread { border-left: 4px solid #0288D1; background: linear-gradient(90deg, rgba(2,136,209,.05), #fff 30%); }
    .imp-item.urgent { border-left: 4px solid #dc2626; }
    .imp-av {
        width: 44px; height: 44px; border-radius: 12px; display: flex; align-items: center;
        justify-content: center; font-weight: 900; font-size: 14px; flex-shrink: 0;
        background: #f0f9ff; color: #01579B; border: 1.5px solid #bae6fd;
    }

    /* Detail Toolbar Buttons */
    .imp-bar { display: flex; gap: 7px; flex-wrap: wrap; align-items: center; }
    .imp-btn {
        border: 1px solid #cbd5e1; background: #fff; color: #0f172a;
        padding: 7px 13px; border-radius: 8px; font-size: 12px; font-weight: 700;
        cursor: pointer; font-family: inherit; display: inline-flex; align-items: center; gap: 5px;
        transition: all .15s;
    }
    .imp-btn:hover { background: #f1f5f9; }
    .imp-btn.blue { background: linear-gradient(135deg, #0288D1, #01579B); color: #fff; border: none; }
    .imp-btn.gold { background: linear-gradient(135deg, #d4af37, #f59e0b); color: #0f172a; border: none; }
    .imp-btn.green { background: linear-gradient(135deg, #22c55e, #16a34a); color: #fff; border: none; }
    .imp-btn.red { background: #fef2f2; color: #dc2626; border-color: #fecaca; }

    /* Two-Column Detail View */
    .imp-grid { display: grid; grid-template-columns: 330px minmax(0, 1fr); gap: 18px; align-items: start; }
    @media(max-width: 960px) { .imp-grid { grid-template-columns: 1fr; } }
    .imp-wf-card, .imp-msg-card {
        background: #fff; border: 1.5px solid #e2e8f0; border-radius: 16px;
        overflow: hidden; box-shadow: 0 4px 16px rgba(15,23,42,.04);
    }
    .imp-wf-head {
        background: linear-gradient(135deg, #0f172a, #01579B); color: #fff;
        padding: 15px 18px; border-bottom: 3px solid #d4af37;
    }
    .imp-wf-body { padding: 16px; max-height: 68vh; overflow-y: auto; }
    .imp-step {
        border-left: 3px solid #0288D1; padding: 10px 12px; margin-bottom: 12px;
        background: #f8fafc; border-radius: 0 10px 10px 0; font-size: 12.5px;
    }
    .imp-step.closed { border-left-color: #16a34a; background: #f0fdf4; }
    .imp-step.assigned { border-left-color: #d4af37; background: #fffbeb; }

    /* Modals */
    .imp-ov {
        position: fixed; inset: 0; background: rgba(15,23,42,.65); backdrop-filter: blur(4px);
        z-index: 100060; display: flex; align-items: center; justify-content: center; padding: 18px;
    }
    .imp-modal {
        background: #fff; border-radius: 18px; max-width: 680px; width: 100%;
        max-height: 92vh; display: flex; flex-direction: column; overflow: hidden;
        box-shadow: 0 28px 70px rgba(0,0,0,.38);
    }

    /* Live Incoming Alert Toast */
    #impLiveAlert {
        position: fixed; bottom: 24px; right: 24px; z-index: 100070;
        background: linear-gradient(135deg, #0f172a, #01579B); color: #fff;
        border: 2px solid #d4af37; border-radius: 16px; padding: 16px 20px;
        max-width: 370px; box-shadow: 0 20px 50px rgba(0,0,0,.38);
        display: flex; gap: 14px; align-items: center; animation: impSlide .3s ease;
    }
    @keyframes impSlide { from { transform: translateY(30px); opacity: 0; } to { transform: none; opacity: 1; } }
    `;

    function injectStyles() {
        if ($('impProStyles')) return;
        const st = document.createElement('style');
        st.id = 'impProStyles';
        st.textContent = CSS;
        document.head.appendChild(st);
    }

    // ================================================================
    // 1. BADGES & LIVE POLLING NOTIFICATION
    // ================================================================
    async function refreshMailBadges(showPop = false) {
        try {
            const counts = await API.getMailUnreadCount().catch(() => null);
            if (!counts) return;

            if ($('inboxBadge')) $('inboxBadge').textContent = counts.inbox || 0;
            if ($('pendingBadge')) $('pendingBadge').textContent = counts.pending || 0;
            if ($('minutesBadge')) $('minutesBadge').textContent = counts.minutes || 0;

            const total = (counts.inbox || 0) + (counts.pending || 0);
            const hdr = $('mailHeaderBadge');
            if (hdr) {
                hdr.textContent = total;
                hdr.style.display = total > 0 ? 'flex' : 'none';
            }

            if (showPop && IMP.lastUnreadTotal !== null && total > IMP.lastUnreadTotal) {
                showIncomingMailAlert(total - IMP.lastUnreadTotal);
                Object.keys(IMP.cache).forEach(k => delete IMP.cache[k]);
            }
            IMP.lastUnreadTotal = total;
        } catch (_) { /* silent */ }
    }

    function showIncomingMailAlert(newCount) {
        $('impLiveAlert')?.remove();
        const el = document.createElement('div');
        el.id = 'impLiveAlert';
        el.innerHTML = `
            <div style="font-size:28px;">📨</div>
            <div style="flex:1;">
                <div style="font-size:11px;font-weight:800;color:#fde68a;text-transform:uppercase;letter-spacing:.8px;">New Internal Correspondence</div>
                <div style="font-size:13.5px;font-weight:800;margin:2px 0;">Umepokea ujumbe / Minute ${newCount} mpya!</div>
                <div style="margin-top:8px;display:flex;gap:8px;">
                    <button type="button" id="impAlertOpen" style="padding:6px 14px;border-radius:8px;border:none;background:#d4af37;color:#0f172a;font-weight:800;font-size:11.5px;cursor:pointer;">Fungua Inbox</button>
                    <button type="button" id="impAlertClose" style="padding:6px 14px;border-radius:8px;border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.1);color:#fff;font-weight:700;font-size:11.5px;cursor:pointer;">Baadaye</button>
                </div>
            </div>`;
        document.body.appendChild(el);

        $('impAlertClose').onclick = () => el.remove();
        $('impAlertOpen').onclick = () => {
            el.remove();
            if (typeof switchSidebarTab === 'function') switchSidebarTab('tab-mail-center');
            else if (typeof switchTab === 'function') switchTab('tab-mail-center');
            switchBox('inbox');
        };
        setTimeout(() => el.remove(), 10000);
    }

    // ================================================================
    // 2. SWITCH MAILBOX & SMART FILTER PILLS
    // ================================================================
    async function switchBox(type) {
        IMP.box = type;
        IMP.pill = 'all';
        closeDetail();
        const titles = {
            inbox: 'Inbox', pending: 'Pending Actions', minutes: 'Official Minutes',
            sent: 'Sent Messages', drafts: 'Drafts', starred: 'Starred', documents: 'All Attachments'
        };
        if ($('mailListTitle')) $('mailListTitle').textContent = titles[type] || 'Inbox';
        ['inbox', 'pending', 'minutes', 'sent', 'drafts', 'starred', 'documents'].forEach(k => {
            $(`mail-nav-${k}`)?.classList.toggle('active', k === type);
        });
        await loadBox(type);
    }

    async function loadBox(type, force = false) {
        const box = $('mailListContainer');
        if (!box) return;
        const now = Date.now();

        if (!force && IMP.cache[type] && (now - (IMP.cacheTime[type] || 0) < IMP.TTL)) {
            IMP.list = IMP.cache[type];
            renderList();
            return;
        }

        box.innerHTML = `<div style="text-align:center;padding:50px;color:#64748b;">⏳ Fetching ${E(type)}…</div>`;
        try {
            const msgs = await API.getMailboxMessages(type);
            IMP.list = Array.isArray(msgs) ? msgs : [];
            IMP.cache[type] = IMP.list;
            IMP.cacheTime[type] = now;
            renderList();
        } catch (err) {
            box.innerHTML = `<div style="text-align:center;padding:40px;color:#dc2626;">❌ ${E(err.message)}</div>`;
        }
    }

    function setPill(p) {
        IMP.pill = p;
        renderList();
    }

    function renderList() {
        const container = $('mailListContainer');
        if (!container) return;

        const q = ($('mailSearchInput')?.value || '').toLowerCase().trim();
        const unreadCnt = IMP.list.filter(m => m.status === 'unread').length;
        const urgentCnt = IMP.list.filter(m => m.priority === 'urgent' || m.priority === 'high').length;
        const minuteCnt = IMP.list.filter(m => m.isMinute).length;

        const pillsHtml = `
        <div class="imp-pills">
            <button type="button" class="imp-pill ${IMP.pill === 'all' ? 'active' : ''}" onclick="impSetPill('all')">All (${IMP.list.length})</button>
            <button type="button" class="imp-pill ${IMP.pill === 'unread' ? 'active' : ''}" onclick="impSetPill('unread')">Unread${unreadCnt ? `<i>${unreadCnt}</i>` : ''}</button>
            <button type="button" class="imp-pill ${IMP.pill === 'urgent' ? 'active' : ''}" onclick="impSetPill('urgent')">🔴 Urgent / High (${urgentCnt})</button>
            <button type="button" class="imp-pill ${IMP.pill === 'minute' ? 'active' : ''}" onclick="impSetPill('minute')">📝 Minutes (${minuteCnt})</button>
        </div>`;

        let filtered = IMP.list.filter(m => {
            if (IMP.pill === 'unread' && m.status !== 'unread') return false;
            if (IMP.pill === 'urgent' && !['urgent', 'high'].includes(m.priority)) return false;
            if (IMP.pill === 'minute' && !m.isMinute) return false;
            if (q) {
                const hay = `${m.subject || ''} ${m.senderName || ''} ${m.receiverName || ''} ${m.body || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if ($('mailListCount')) $('mailListCount').textContent = `${filtered.length} message(s)`;

        if (!filtered.length) {
            container.innerHTML = `${pillsHtml}
            <div style="text-align:center;padding:55px 20px;background:#fff;border-radius:14px;border:1px solid #e2e8f0;color:#64748b;">
                <div style="font-size:42px;margin-bottom:8px;">📭</div>
                <div style="font-weight:800;font-size:15px;color:#0f172a;">No Messages Found</div>
                <div style="font-size:12.5px;margin-top:4px;">Hakuna barua inayolingana na chaguo hili.</div>
            </div>`;
            return;
        }

        container.innerHTML = pillsHtml + filtered.map(msg => {
            const isUnread = msg.status === 'unread';
            const isClosed = msg.status === 'closed';
            const isUrgent = msg.priority === 'urgent' || msg.priority === 'high';
            const person = IMP.box === 'sent' ? (msg.receiverName || 'Unknown') : (msg.senderName || 'Unknown');
            const prefix = IMP.box === 'sent' ? 'To: ' : '';
            const initials = person.substring(0, 2).toUpperCase();
            const attCount = (msg.attachments?.length || 0);

            return `
            <div class="imp-item ${isUnread ? 'unread' : ''} ${isUrgent ? 'urgent' : ''}" onclick="impViewDetail('${msg.id}')">
                <div class="imp-av">${E(initials)}</div>
                <div style="flex:1;min-width:0;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:3px;">
                        <div style="font-size:14px;font-weight:${isUnread ? '900' : '700'};color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                            ${prefix}${E(person)}
                        </div>
                        <span style="font-size:11px;font-weight:700;color:#64748b;background:#f1f5f9;padding:2px 8px;border-radius:6px;white-space:nowrap;">${timeAgo(msg.createdAt)}</span>
                    </div>
                    <div style="font-size:13.5px;font-weight:${isUnread ? '800' : '600'};color:#01579B;margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        ${E(msg.subject || '(No Subject)')}
                    </div>
                    <div style="font-size:12.5px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        ${E((msg.body || '').slice(0, 120))}
                    </div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;flex-shrink:0;">
                    ${msg.isMinute ? '<span style="font-size:9.5px;font-weight:800;padding:2px 8px;border-radius:99px;background:#fef3c7;color:#b45309;">📝 MINUTE</span>' : ''}
                    ${isUrgent ? '<span style="font-size:9.5px;font-weight:800;padding:2px 8px;border-radius:99px;background:#fee2e2;color:#b91c1c;">🔴 URGENT</span>' : ''}
                    ${isClosed ? '<span style="font-size:9.5px;font-weight:800;padding:2px 8px;border-radius:99px;background:#dcfce7;color:#15803d;">🔒 CLOSED</span>' : ''}
                    <div style="display:flex;gap:5px;align-items:center;font-size:11px;color:#64748b;">
                        ${attCount ? `📎 ${attCount}` : ''}
                        ${msg.isStarred ? '<span>⭐</span>' : ''}
                        ${isUnread ? '<span style="width:8px;height:8px;border-radius:50%;background:#0288D1;display:inline-block;"></span>' : ''}
                    </div>
                </div>
            </div>`;
        }).join('');
    }

    // ================================================================
    // 3. DETAIL VIEW (TWO-COLUMN + PRINT MEMO + FORWARD + PREVIEW)
    // ================================================================
    async function viewDetail(id) {
        window.currentMailId = id;
        if ($('mailListView')) $('mailListView').style.display = 'none';
        if ($('mailDetailView')) $('mailDetailView').style.display = 'flex';
        if ($('mailBackLabel')) $('mailBackLabel').textContent = $('mailListTitle')?.textContent || 'Inbox';

        const body = $('mailDetailBody');
        if (body) body.innerHTML = '⏳ Loading correspondence…';

        try {
            const msg = await API.getInternalMailById(id);
            if (!msg) throw new Error('Message not found');
            IMP.current = msg;
            if (!window.mailCache) window.mailCache = {};
            window.mailCache[id] = msg;

            if (IMP.box === 'inbox' && msg.status === 'unread') {
                API.markMailAsRead(id).then(() => {
                    msg.status = 'read';
                    delete IMP.cache.inbox;
                    refreshMailBadges(false);
                }).catch(() => {});
            }

            // Collect all attachments
            const allFiles = [];
            (msg.attachments || []).forEach(a => allFiles.push({ ...a, source: `From ${msg.senderName || 'Sender'}` }));
            (msg.attendance || []).forEach(att => {
                (att.attachments || []).forEach(f => allFiles.push({ ...f, source: `By ${att.userName || 'Staff'}` }));
            });

            const isClosed = msg.status === 'closed' || msg.status === 'draft';
            const actionsHost = document.querySelector('.mail-detail-actions');
            if (actionsHost) {
                actionsHost.innerHTML = `
                <div class="imp-bar">
                    <button type="button" class="imp-btn" onclick="impOpenAttachmentsModal()">📎 Files (${allFiles.length})</button>
                    <button type="button" class="imp-btn gold" onclick="impPrintOfficialMemo()">🖨️ Print Memo / Minute</button>
                    <button type="button" class="imp-btn blue" onclick="impOpenReplyModal()">↩️ Reply</button>
                    <button type="button" class="imp-btn" onclick="impOpenForwardModal()">↪️ Forward</button>
                    ${!isClosed ? `
                        <button type="button" class="imp-btn green" onclick="if(typeof openAttendModal==='function') openAttendModal();">✅ Attend & Assign</button>
                        <button type="button" class="imp-btn" onclick="if(typeof closeCurrentMail==='function') closeCurrentMail();">🔒 Close</button>
                    ` : '<span style="padding:6px 12px;border-radius:8px;background:#dcfce7;color:#15803d;font-size:11.5px;font-weight:800;">🔒 Closed</span>'}
                    <button type="button" class="imp-btn" id="btnStarMail" onclick="toggleStarCurrentMail()" title="Star">${msg.isStarred ? '⭐' : '☆'}</button>
                    <button type="button" class="imp-btn" id="btnArchiveMail" onclick="toggleArchiveCurrentMail()" title="Archive">📁</button>
                    <button type="button" class="imp-btn red" onclick="deleteCurrentMail()" title="Delete">🗑️</button>
                </div>`;
            }

            const sortedSteps = [...(msg.attendance || [])].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
            const stepsHtml = sortedSteps.length ? sortedSteps.map(att => {
                const act = (att.action || 'attended').toLowerCase();
                const cls = act.includes('close') ? 'closed' : act.includes('assign') ? 'assigned' : '';
                const atts = (att.attachments || []).map(f =>
                    `<button type="button" class="imp-btn" style="padding:4px 9px;font-size:11px;margin-top:5px;" onclick="impPreviewFile('${E(f.name)}', '${f.data}')">👁 ${E(f.name)}</button>`
                ).join(' ');
                return `
                <div class="imp-step ${cls}">
                    <div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:3px;">
                        <b style="color:#0f172a;">${E(att.userName || 'Staff')}</b>
                        <span style="font-size:10.5px;color:#64748b;">${timeAgo(att.createdAt)}</span>
                    </div>
                    <div style="font-size:10.5px;font-weight:800;color:#0288D1;text-transform:uppercase;margin-bottom:4px;">
                        ${E(att.action || 'Attended')} ${att.userRole ? '· ' + E(att.userRole) : ''}
                    </div>
                    ${att.comment ? `<div>${E(att.comment)}</div>` : ''}
                    ${(att.assignedNames && att.assignedNames.length) ? `<div style="margin-top:5px;font-size:11.5px;color:#b45309;">➡️ Assigned to: ${E(att.assignedNames.join(', '))}</div>` : ''}
                    ${atts}
                </div>`;
            }).join('') : 'No workflow actions recorded yet.';

            const filesBarHtml = allFiles.length ? `
            <div style="padding:14px 22px;background:#f0f9ff;border-top:1px solid #bae6fd;">
                <div style="font-size:11px;font-weight:800;color:#01579B;text-transform:uppercase;letter-spacing:.6px;margin-bottom:8px;">📎 Attached Documents (${allFiles.length})</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    ${allFiles.map(f => `
                        <div style="display:flex;align-items:center;gap:6px;padding:6px 10px;background:#fff;border:1px solid #bae6fd;border-radius:8px;font-size:12px;">
                            <span style="color:#01579B;">📄 ${E(f.name)}</span>
                            <button type="button" class="imp-btn" style="padding:3px 7px;font-size:10.5px;" onclick="impPreviewFile('${E(f.name)}', '${f.data}')">👁 Preview</button>
                            <a href="${f.data}" download="${E(f.name)}" style="padding:3px 7px;border-radius:6px;background:#d4af37;color:#0f172a;text-decoration:none;font-size:10.5px;font-weight:800;">⬇</a>
                        </div>`).join('')}
                </div>
            </div>` : '';

            body.innerHTML = `
            <div class="imp-grid">
                <div class="imp-wf-card">
                    <div class="imp-wf-head">
                        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.8px;color:#fde68a;">🔄 Official Minute Sheet</div>
                        <div style="font-size:14px;font-weight:800;margin-top:3px;">Workflow & Directives (${sortedSteps.length})</div>
                    </div>
                    <div class="imp-wf-body">
                        ${stepsHtml}
                    </div>
                </div>
                <div class="imp-msg-card">
                    <div style="padding:18px 22px;border-bottom:1px solid #e2e8f0;">
                        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
                            <div style="flex:1;min-width:200px;">
                                ${msg.isMinute ? '<span style="font-size:10px;font-weight:800;padding:3px 10px;border-radius:99px;background:#fef3c7;color:#b45309;">📝 OFFICIAL MINUTE</span>' : ''}
                                <h2 style="margin:6px 0 4px;font-size:17px;color:#0f172a;line-height:1.3;">${E(msg.subject || '(No Subject)')}</h2>
                                <div style="font-size:11.5px;color:#64748b;">
                                    ${E(msg.status || 'sent')}
                                </div>
                            </div>
                        </div>
                        <div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:#475569;">
                            <div><b>From:</b> ${E(msg.senderName || 'Unknown')}</div>
                            <div><b>To:</b> ${E(msg.receiverName || '—')}</div>
                            <div>📅 ${fmtDateTime(msg.createdAt)}</div>
                        </div>
                    </div>
                    <div style="padding:20px 22px;font-size:13.5px;color:#1e293b;line-height:1.65;white-space:pre-wrap;">${E(msg.body || '')}</div>
                    ${filesBarHtml}
                </div>
            </div>`;
        } catch (err) {
            if (body) body.innerHTML = `❌ ${E(err.message)}`;
        }
    }

    function closeDetail() {
        window.currentMailId = null;
        if ($('mailListView')) $('mailListView').style.display = 'flex';
        if ($('mailDetailView')) $('mailDetailView').style.display = 'none';
    }

    // ================================================================
    // 4. IN-BROWSER ATTACHMENT PREVIEW MODAL (PDF & IMAGES)
    // ================================================================
    function previewFile(name, dataUrl) {
        if (!dataUrl) return notify('Error', 'File data missing', 'error');
        const { url, mime } = blobFromDataUrl(dataUrl);
        const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(name || '');
        const isImg = mime.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp)$/i.test(name || '');

        $('impPreviewModal')?.remove();
        const ov = document.createElement('div');
        ov.id = 'impPreviewModal';
        ov.className = 'imp-ov';
        ov.innerHTML = `
        <div class="imp-modal" style="max-width:860px;">
            <div style="background:linear-gradient(135deg,#01579B,#0288D1);color:#fff;padding:15px 22px;display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #d4af37;">
                <div style="font-weight:800;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📎 ${E(name)}</div>
                <div style="display:flex;gap:8px;align-items:center;">
                    <a href="${url}" target="_blank" rel="noopener" style="padding:6px 12px;border-radius:8px;background:rgba(255,255,255,.16);color:#fff;text-decoration:none;font-size:12px;font-weight:700;">↗ New Tab</a>
                    <a href="${url}" download="${E(name)}" style="padding:6px 12px;border-radius:8px;background:#d4af37;color:#0f172a;text-decoration:none;font-size:12px;font-weight:800;">⬇ Download</a>
                    <button type="button" id="impPvClose" style="background:rgba(255,255,255,.18);border:none;color:#fff;width:32px;height:32px;border-radius:50%;cursor:pointer;">✕</button>
                </div>
            </div>
            <div style="flex:1;overflow:auto;background:#f8fafc;min-height:480px;">
                ${isPdf
                    ? `<iframe src="${url}" title="${E(name)}" style="width:100%;height:70vh;border:0;display:block;"></iframe>`
                    : isImg
                        ? `<div style="padding:20px;text-align:center;"><img src="${url}" alt="${E(name)}" style="max-width:100%;max-height:70vh;border-radius:8px;"></div>`
                        : `<div style="padding:48px 24px;text-align:center;">
                            <div style="font-size:48px;margin-bottom:12px;">📄</div>
                            <div style="font-weight:800;font-size:15px;margin-bottom:6px;">Preview Not Supported for This File Type</div>
                            <p style="color:#64748b;font-size:13px;margin-bottom:16px;">Click below to download and open on your device.</p>
                            <a href="${url}" download="${E(name)}" style="padding:10px 20px;border-radius:10px;background:linear-gradient(135deg,#0288D1,#01579B);color:#fff;text-decoration:none;font-weight:800;font-size:13px;">⬇ Download ${E(name)}</a>
                           </div>`}
            </div>
        </div>`;
        document.body.appendChild(ov);
        $('impPvClose').onclick = () => ov.remove();
    }

    // ================================================================
    // 5. PRINT / SAVE OFFICIAL MEMO & MINUTE SHEET (PDF)
    // ================================================================
    function printOfficialMemo() {
        const msg = IMP.current;
        if (!msg) return;

        const logoUrl = new URL('assets/makdc-logo.jpg', window.location.href).href;
        const steps = [...(msg.attendance || [])].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));

        const win = window.open('', '_blank', 'width=900,height=1000');
        if (!win) return notify('Pop-up Blocked', 'Ruhusu pop-ups kwenye browser yako.', 'warning');

        win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Internal Memo — ${E(msg.subject || 'Correspondence')}</title>
<style>
    @page { size: A4; margin: 14mm 16mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: 'Inter', Arial, sans-serif; color: #0f172a; margin: 0; padding: 20px; background: #f1f5f9; line-height: 1.6; }
    .no-print { max-width: 800px; margin: 0 auto 12px; text-align: right; }
    .no-print button { padding: 9px 18px; background: linear-gradient(135deg,#0288D1,#01579B); color: #fff; border: none; border-radius: 8px; font-weight: 800; cursor: pointer; }
    .sheet { max-width: 800px; margin: 0 auto; background: #fff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,.1); }
    .hdr { background: linear-gradient(135deg,#0f172a,#01579B 65%,#0288D1); color: #fff; padding: 22px 30px; display: flex; justify-content: space-between; align-items: center; border-bottom: 4px solid #d4af37; }
    .hdr img { width: 58px; height: 58px; border-radius: 50%; border: 2px solid #d4af37; background: #fff; object-fit: cover; }
    .body { padding: 26px 32px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 12.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
    th { background: #f0f9ff; color: #01579B; width: 20%; font-size: 11px; text-transform: uppercase; }
    .msg-box { border: 1px solid #cbd5e1; border-left: 4px solid #0288D1; background: #f8fafc; padding: 16px; border-radius: 8px; white-space: pre-wrap; font-size: 13.5px; margin-bottom: 22px; }
    @media print { body { background: #fff; padding: 0; } .no-print { display: none; } .sheet { box-shadow: none; } }
</style>
</head>
<body>
    <div class="no-print"><button onclick="window.print()">🖨️ Print / Save as PDF</button></div>

    <div class="sheet">
        <div class="hdr">
            <div style="display:flex;align-items:center;gap:14px;">
                <img src="${E(logoUrl)}" alt="MAK DC" onerror="this.style.display='none'">
                <div>
                    <div style="font-size:16px;font-weight:900;">MAK DC INVESTMENT COMPANY LIMITED</div>
                    <div style="font-size:10.5px;color:#e0f2fe;margin-top:2px;">Makete District Council SPV · Internal Correspondence & Minute Sheet</div>
                </div>
            </div>
            <div style="text-align:right;">
                <div style="font-size:10px;font-weight:800;letter-spacing:1.5px;color:#fde68a;">${msg.isMinute ? 'OFFICIAL MINUTE' : 'INTERNAL MEMO'}</div>
                <div style="font-size:10px;margin-top:3px;">Printed: ${fmtDate(new Date())}</div>
            </div>
        </div>

        <div class="body">
            <table>
                <tr><th>Subject</th><td colspan="3">${E(msg.subject || '—')}</td></tr>
                <tr><th>From</th><td>${E(msg.senderName || '—')}</td><th>Date</th><td>${fmtDateTime(msg.createdAt)}</td></tr>
                <tr><th>To</th><td>${E(msg.receiverName || '—')}</td><th>Status</th><td>${E((msg.status || '').toUpperCase())}</td></tr>
            </table>

            <h4 style="margin:14px 0 8px;font-size:12px;color:#01579B;text-transform:uppercase;letter-spacing:.6px;">1. Original Correspondence / Directive</h4>
            <div class="msg-box">${E(msg.body || '')}</div>

            <h4 style="margin:14px 0 8px;font-size:12px;color:#01579B;text-transform:uppercase;letter-spacing:.6px;">2. Minute Sheet & Action Log</h4>
            ${steps.length ? `
            <table>
                <thead>
                    <tr>
                        <th style="width:22%;">Date</th>
                        <th style="width:22%;">Officer</th>
                        <th style="width:22%;">Action</th>
                        <th>Minute / Remarks</th>
                    </tr>
                </thead>
                <tbody>
                    ${steps.map(s => `
                        <tr>
                            <td>${fmtDateTime(s.createdAt)}</td>
                            <td><b>${E(s.userName || '—')}</b><br><small>${E(s.userRole || '')}</small></td>
                            <td>${E((s.action || '').toUpperCase())}</td>
                            <td>${E(s.comment || '—')}${s.assignedNames?.length ? `<br><i>Forwarded to: ${E(s.assignedNames.join(', '))}</i>` : ''}</td>
                        </tr>`).join('')}
                </tbody>
            </table>` : '<p style="font-style:italic;color:#94a3b8;">No subsequent minutes recorded.</p>'}
        </div>
    </div>

    <script>window.onload = () => setTimeout(() => window.print(), 350);</script>
</body>
</html>`);
        win.document.close();
    }

    // ================================================================
    // 6. REPLY WITH ATTACHMENTS & FORWARD MAIL MODALS
    // ================================================================
    function openReplyModal() {
        const msg = IMP.current;
        if (!msg) return;
        IMP.replyFiles = [];

        $('impReplyModal')?.remove();
        const ov = document.createElement('div');
        ov.id = 'impReplyModal';
        ov.className = 'imp-ov';
        ov.innerHTML = `
        <div class="imp-modal">
            <div style="background:linear-gradient(135deg,#01579B,#0288D1);color:#fff;padding:16px 22px;display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #d4af37;">
                <div style="font-weight:800;font-size:14px;">↩️ Reply: ${E(msg.subject || '')}</div>
                <button type="button" id="impRepClose" style="background:rgba(255,255,255,.18);border:none;color:#fff;width:32px;height:32px;border-radius:50%;cursor:pointer;">✕</button>
            </div>
            <div style="padding:20px 22px;display:grid;gap:14px;">
                <div>
                    <label style="display:block;font-size:11px;font-weight:800;text-transform:uppercase;color:#475569;margin-bottom:4px;">Your Reply *</label>
                    <textarea id="impReplyBody" rows="6" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1;font-family:inherit;font-size:13px;"></textarea>
                </div>
                <div>
                    <label style="display:block;font-size:11px;font-weight:800;text-transform:uppercase;color:#475569;margin-bottom:4px;">📎 Attach Supporting Files (Optional — Max 10MB)</label>
                    <input type="file" id="impReplyFiles" multiple style="width:100%;font-size:12px;">
                    <div id="impReplyFileList" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;"></div>
                </div>
            </div>
            <div style="padding:14px 22px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:10px;">
                <button type="button" class="imp-btn" id="impRepCancel">Cancel</button>
                <button type="button" class="imp-btn blue" id="impRepSend">📤 Send Reply</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        $('impRepClose').onclick = () => ov.remove();
        $('impRepCancel').onclick = () => ov.remove();

        $('impReplyFiles').onchange = async (ev) => {
            IMP.replyFiles = [];
            const listEl = $('impReplyFileList');
            listEl.innerHTML = '';
            for (const f of [...ev.target.files]) {
                if (f.size > 10 * 1024 * 1024) {
                    notify('Too Large', `${f.name} > 10MB`, 'warning');
                    continue;
                }
                const data = await new Promise(r => {
                    const fr = new FileReader();
                    fr.onload = e => r(e.target.result);
                    fr.readAsDataURL(f);
                });
                IMP.replyFiles.push({ name: f.name, type: f.type, size: f.size, data });
                listEl.innerHTML += `<span style="background:#e0f2fe;color:#01579B;padding:4px 10px;border-radius:6px;font-size:11.5px;font-weight:700;">📎 ${E(f.name)}</span>`;
            }
        };

        $('impRepSend').onclick = async () => {
            const body = $('impReplyBody').value.trim();
            if (!body) return notify('Required', 'Andika ujumbe wa kujibu kwanza.', 'warning');

            const btn = $('impRepSend');
            btn.disabled = true;
            btn.textContent = '⏳ Sending…';

            try {
                await API.replyInternalMail(msg.id, { body, attachments: IMP.replyFiles });
                ov.remove();
                Object.keys(IMP.cache).forEach(k => delete IMP.cache[k]);
                notify('✅ Sent', 'Jibu lako limetumwa kikamilifu!', 'success');
                await viewDetail(msg.id);
                refreshMailBadges(false);
            } catch (err) {
                notify('Error', err.message, 'error');
                btn.disabled = false;
                btn.textContent = '📤 Send Reply';
            }
        };
    }

    async function openForwardModal() {
        const msg = IMP.current;
        if (!msg) return;

        if (!IMP.users.length) {
            try {
                const all = await API.getUsers();
                const me = Auth.getUser();
                IMP.users = (all || []).filter(u => u.id !== me?.userId && u.role !== 'SuperAdmin');
            } catch (_) {}
        }

        $('impFwdModal')?.remove();
        const ov = document.createElement('div');
        ov.id = 'impFwdModal';
        ov.className = 'imp-ov';
        ov.innerHTML = `
        <div class="imp-modal">
            <div style="background:linear-gradient(135deg,#01579B,#0288D1);color:#fff;padding:16px 22px;display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #d4af37;">
                <div style="font-weight:800;font-size:14px;">↪️ Forward Correspondence</div>
                <button type="button" id="impFwdClose" style="background:rgba(255,255,255,.18);border:none;color:#fff;width:32px;height:32px;border-radius:50%;cursor:pointer;">✕</button>
            </div>
            <div style="padding:20px 22px;display:grid;gap:14px;">
                <div>
                    <label style="display:block;font-size:11px;font-weight:800;text-transform:uppercase;color:#475569;margin-bottom:4px;">Forward To (Select Recipient) *</label>
                    <select id="impFwdUser" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1;font-family:inherit;font-size:13px;">
                        <option value="">-- Select Staff Member --</option>
                        ${IMP.users.map(u => `<option value="${u.id}">${E(u.fullName)} (${E(u.role || u.department || 'Staff')})</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label style="display:block;font-size:11px;font-weight:800;text-transform:uppercase;color:#475569;margin-bottom:4px;">Additional Note / Instruction</label>
                    <textarea id="impFwdNote" rows="3" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1;font-family:inherit;font-size:13px;"></textarea>
                </div>
                <div style="font-size:11.5px;color:#64748b;background:#f0f9ff;padding:10px 12px;border-radius:8px;border:1px solid #bae6fd;">
                    📎 Original message and ${(msg.attachments || []).length} attachment(s) will be included automatically.
                </div>
            </div>
            <div style="padding:14px 22px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:10px;">
                <button type="button" class="imp-btn" id="impFwdCancel">Cancel</button>
                <button type="button" class="imp-btn blue" id="impFwdSend">↪️ Forward Now</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        $('impFwdClose').onclick = () => ov.remove();
        $('impFwdCancel').onclick = () => ov.remove();

        $('impFwdSend').onclick = async () => {
            const toId = parseInt($('impFwdUser').value);
            if (!toId) return notify('Required', 'Chagua mpokeaji kwanza.', 'warning');

            const note = $('impFwdNote').value.trim();
            const btn = $('impFwdSend');
            btn.disabled = true;
            btn.textContent = '⏳ Forwarding…';

            const fwdBody = `${note ? note + '\n\n' : ''}---------- Forwarded Message ----------\nFrom: ${msg.senderName || 'Unknown'}\nDate: ${fmtDateTime(msg.createdAt)}\nSubject: ${msg.subject || ''}\n\n${msg.body || ''}`;

            try {
                await API.sendInternalMail({
                    receivers: [toId],
                    cc: [],
                    subject: `Fwd: ${msg.subject || '(No Subject)'}`,
                    body: fwdBody,
                    type: msg.type || 'information',
                    priority: msg.priority || 'normal',
                    attachments: msg.attachments || [],
                    isMinute: !!msg.isMinute,
                    ...(msg.isMinute && { assignedTo: [toId] })
                });
                ov.remove();
                Object.keys(IMP.cache).forEach(k => delete IMP.cache[k]);
                notify('✅ Forwarded', 'Ujumbe umetumwa mbele kikamilifu!', 'success');
                refreshMailBadges(false);
            } catch (err) {
                notify('Error', err.message, 'error');
                btn.disabled = false;
                btn.textContent = '↪️ Forward Now';
            }
        };
    }

    // Override global handlers so all dashboards get the upgraded experience automatically
    window.switchMailBox = switchBox;
    window.viewMailDetail = viewDetail;
    window.closeMailDetailView = closeDetail;
    window.filterMailList = () => renderList();
    window.refreshCurrentMailbox = () => { loadBox(IMP.box, true); notify('Synced', 'Mailbox refreshed', 'info'); };
    window.impSetPill = setPill;
    window.impViewDetail = viewDetail;
    window.impPreviewFile = previewFile;
    window.impPrintOfficialMemo = printOfficialMemo;
    window.impOpenReplyModal = openReplyModal;
    window.impOpenForwardModal = openForwardModal;
    window.impOpenAttachmentsModal = () => {
        if (typeof openAttachmentsModal === 'function' && window.currentMailId) {
            openAttachmentsModal(window.currentMailId);
        }
    };

    function boot() {
        injectStyles();
        setTimeout(() => refreshMailBadges(false), 1200);
        setInterval(() => refreshMailBadges(true), 25000);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();

})();