// ================================================================
// MAK DC INVESTMENT — LAWYER DASHBOARD: INTERNAL MAIL & CHANGE PASSWORD
// Inaongeza:
//   1. "🔒 Change Password" kwenye Profile Dropdown & Profile Modal
//   2. "10 ✉️ Internal Mail & Minutes" (Tag Search To + CC, Fast Send, Preview)
// ================================================================
(function () {
    'use strict';

    const LMS = {
        users: [],
        sendTo: [],
        cc: [],
        composeFiles: [],
        minuteFiles: [],
        attendFiles: [],
        closeFiles: []
    };

    const $ = (id) => document.getElementById(id);
    const E = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const toast = (msg, type = 'success') => {
        if (typeof lxToast === 'function') return lxToast(msg, type);
        if (typeof Toast !== 'undefined' && typeof Toast[type] === 'function') return Toast[type](msg);
        alert(msg);
    };

    // ================================================================
    // 1. UNIFIED BLUE STYLES (MATCHING INTERNAL-MAIL-PRO)
    // ================================================================
    const CSS = `
    .lms-ov{position:fixed;inset:0;background:rgba(15,23,42,.65);backdrop-filter:blur(4px);z-index:100055;display:flex;align-items:center;justify-content:center;padding:18px}
    .lms-box{background:#fff;border-radius:18px;max-width:650px;width:100%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 28px 70px rgba(0,0,0,.38)}
    .lms-hdr{background:linear-gradient(135deg,#0f172a 0%,#01579B 65%,#0288D1 100%);color:#fff;padding:17px 22px;display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #d4af37}
    .lms-hdr h3{margin:0;font-size:16.5px;font-weight:800;color:#fff}
    .lms-close{background:rgba(255,255,255,.18);border:none;color:#fff;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:15px}
    .lms-body{padding:20px 22px;overflow-y:auto;flex:1}
    .lms-foot{padding:13px 22px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:10px}
    .lms-lbl{display:block;font-size:11px;font-weight:800;color:#334155;text-transform:uppercase;letter-spacing:.5px;margin:10px 0 5px}
    .lms-inp,.lms-sel,.lms-txt{width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:9px;font-size:13.5px;font-family:inherit;box-sizing:border-box;background:#fff}
    .lms-inp:focus,.lms-sel:focus,.lms-txt:focus{outline:none;border-color:#0288D1}
    .lms-btn{border:1px solid #cbd5e1;background:#fff;color:#0f172a;padding:8px 15px;border-radius:9px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;gap:5px}
    .lms-btn:hover{background:#f1f5f9}
    .lms-btn.pri{background:linear-gradient(135deg,#0288D1,#01579B);color:#fff;border:none}
    .lms-btn.gold{background:linear-gradient(135deg,#d4af37,#f59e0b);color:#0f172a;border:none}
    .lms-btn.red{background:#dc2626;color:#fff;border:none}

    /* Tag Search Box (To + CC) */
    .lms-ms-wrap{position:relative;margin-bottom:4px}
    .lms-ms-box{
        display:flex;flex-wrap:wrap;gap:6px;padding:7px 10px;
        border:1.5px solid #cbd5e1;border-radius:9px;background:#fff;
        min-height:42px;align-items:center;cursor:text;transition:border-color .15s;
    }
    .lms-ms-box:focus-within{border-color:#0288D1;box-shadow:0 0 0 3px rgba(2,136,209,.12)}
    .lms-ms-box input{border:none;outline:none;flex:1;min-width:140px;font-size:13px;font-family:inherit;background:transparent;padding:2px 4px}
    .lms-ms-tag{
        display:inline-flex;align-items:center;gap:6px;
        background:#e0f2fe;color:#01579B;border:1px solid #bae6fd;
        padding:3px 10px;border-radius:99px;font-size:12px;font-weight:800;
    }
    .lms-ms-tag button{border:none;background:none;color:#dc2626;font-weight:900;cursor:pointer;font-size:13px;padding:0;line-height:1}
    .lms-ms-drop{
        display:none;position:absolute;left:0;right:0;top:calc(100% + 4px);
        background:#fff;border:1.5px solid #cbd5e1;border-radius:12px;
        box-shadow:0 14px 34px rgba(15,23,42,.16);max-height:210px;overflow-y:auto;z-index:30;
    }
    .lms-ms-drop.show{display:block}
    .lms-ms-user{display:flex;align-items:center;gap:10px;padding:9px 13px;cursor:pointer;border-bottom:1px solid #f1f5f9}
    .lms-ms-user:hover{background:#f0f9ff}
    .lms-ms-av{width:32px;height:32px;border-radius:50%;background:#01579B;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:11.5px;flex-shrink:0}

    /* Mail Layout for Lawyer */
    .lms-mail-shell{display:grid;grid-template-columns:230px minmax(0,1fr);gap:18px;align-items:start}
    @media(max-width:900px){.lms-mail-shell{grid-template-columns:1fr}}
    .lms-mail-side{background:#fff;border:1.5px solid #e2e8f0;border-radius:16px;padding:16px;box-shadow:0 4px 16px rgba(15,23,42,.04)}
    .lms-mnav{display:flex;align-items:center;justify-content:space-between;width:100%;padding:10px 12px;border:none;background:transparent;border-radius:10px;font-size:13px;font-weight:700;color:#475569;cursor:pointer;text-align:left;margin-bottom:4px;font-family:inherit}
    .lms-mnav:hover{background:#f1f5f9;color:#0f172a}
    .lms-mnav.active{background:rgba(2,136,209,.12);color:#01579B;border-left:3px solid #0288D1;font-weight:800}
    .lms-mbadge{background:#0288D1;color:#fff;font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:99px}
    `;

    // ================================================================
    // 2. CHANGE PASSWORD INJECTION & MODAL
    // ================================================================
    function injectChangePassword() {
        const editBtn = document.querySelector('[onclick*="openEditProfileModal"]');
        if (editBtn && !$('lxChangePwdDropBtn')) {
            const btn = document.createElement(editBtn.tagName.toLowerCase());
            btn.id = 'lxChangePwdDropBtn';
            btn.className = editBtn.className;
            if (btn.tagName === 'A') btn.href = '#';
            btn.style.cssText = editBtn.getAttribute('style') || '';
            btn.innerHTML = '🔒 Change Password';
            btn.onclick = (e) => {
                e.preventDefault();
                if (typeof closeUserDropdown === 'function') closeUserDropdown();
                openLawyerChangePasswordModal();
            };
            editBtn.after(btn);
        }

        const profileModalFooter = document.querySelector('#editProfileModal .modal-footer, #editProfileModal .lxd-actions');
        if (profileModalFooter && !$('lxModalPwdBtn')) {
            const b = document.createElement('button');
            b.id = 'lxModalPwdBtn';
            b.type = 'button';
            b.className = 'lms-btn gold';
            b.style.marginRight = 'auto';
            b.innerHTML = '🔒 Change Password';
            b.onclick = () => {
                if (typeof closeModal === 'function') closeModal('editProfileModal');
                openLawyerChangePasswordModal();
            };
            profileModalFooter.prepend(b);
        }
    }

    function openLawyerChangePasswordModal() {
        $('lxChangePwdModal')?.remove();
        const ov = document.createElement('div');
        ov.id = 'lxChangePwdModal';
        ov.className = 'lms-ov';
        ov.innerHTML = `
            <div class="lms-box" style="max-width:450px;">
                <div class="lms-hdr">
                    <h3>🔒 Change Account Password</h3>
                    <button type="button" class="lms-close" id="cpCloseTop">✕</button>
                </div>
                <div class="lms-body">
                    <div style="background:#f0f9ff;border-left:4px solid #0288D1;padding:10px 14px;border-radius:8px;font-size:12.5px;color:#01579B;margin-bottom:14px;">
                        🛡️ Tumia nenosiri imara lenye angalau herufi/namba 6. Baada ya kubadilisha utahitajika kuingia upya.
                    </div>
                    <label class="lms-lbl">Current Password *</label>
                    <input type="password" id="lxCpCurrent" class="lms-inp" placeholder="Weka nenosiri la sasa">

                    <label class="lms-lbl">New Password *</label>
                    <input type="password" id="lxCpNew" class="lms-inp" placeholder="Angalau herufi 6">

                    <label class="lms-lbl">Confirm New Password *</label>
                    <input type="password" id="lxCpConfirm" class="lms-inp" placeholder="Rudia nenosiri jipya">

                    <div id="lxCpErr" style="color:#dc2626;font-size:12.5px;font-weight:700;margin-top:10px;"></div>
                </div>
                <div class="lms-foot">
                    <button type="button" class="lms-btn" id="cpCancel">Cancel</button>
                    <button type="button" class="lms-btn pri" id="cpSubmit">💾 Update Password</button>
                </div>
            </div>`;
        document.body.appendChild(ov);

        $('cpCloseTop').onclick = () => ov.remove();
        $('cpCancel').onclick = () => ov.remove();
        $('cpSubmit').onclick = async () => {
            const currentPassword = $('lxCpCurrent').value;
            const newPassword = $('lxCpNew').value;
            const confirmPassword = $('lxCpConfirm').value;
            const errEl = $('lxCpErr');
            const btn = $('cpSubmit');
            errEl.textContent = '';

            if (!currentPassword || !newPassword || !confirmPassword) {
                errEl.textContent = '⚠ Tafadhali jaza sehemu zote tatu.';
                return;
            }
            if (newPassword.length < 6) {
                errEl.textContent = '⚠ Nenosiri jipya lazima liwe na angalau herufi 6.';
                return;
            }
            if (newPassword !== confirmPassword) {
                errEl.textContent = '⚠ Nenosiri jipya halilingani.';
                return;
            }

            btn.disabled = true;
            btn.textContent = '⏳ Updating…';

            try {
                const base = (typeof CONFIG !== 'undefined' && CONFIG.API_URL) ? CONFIG.API_URL : 'https://makdcinvestments.co.tz';
                const token = typeof Auth !== 'undefined' ? Auth.getToken() : localStorage.getItem('makdc_token');
                const res = await fetch(`${base}/auth/change-password`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ currentPassword, newPassword })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Imeshindwa kubadilisha nenosiri.');

                ov.remove();
                toast('✅ Password changed! Logging out for security…', 'success');
                setTimeout(() => {
                    if (typeof Auth !== 'undefined' && Auth.logout) Auth.logout();
                    else location.href = 'login.html';
                }, 1800);
            } catch (err) {
                errEl.textContent = '⚠ ' + err.message;
                btn.disabled = false;
                btn.textContent = '💾 Update Password';
            }
        };
    }

    // ================================================================
    // 3. INJECT 10 · INTERNAL MAIL & MINUTES INTO LAWYER DASHBOARD
    // ================================================================
    function injectMailCenter() {
        if ($('tab-mail-center')) return;

        const nav = document.querySelector('.sidebar-nav');
        if (nav) {
            const a = document.createElement('a');
            a.href = '#';
            a.setAttribute('data-tab', 'tab-mail-center');
            a.setAttribute('data-tooltip', 'Internal Mail & Minutes');
            a.setAttribute('onclick', `switchTab('tab-mail-center'); return false;`);
            a.innerHTML = `<span style="font-size:17px;">✉️</span><span class="nav-text">Internal Mail</span><span class="nav-num">10</span><span class="nav-badge" id="mailHeaderBadge" style="display:none;background:#dc2626;">0</span>`;

            const tplLink = nav.querySelector('a[data-tab="tabTemplates"]') || nav.querySelector('a:last-of-type');
            if (tplLink && tplLink.parentNode === nav) tplLink.after(a);
            else nav.appendChild(a);
        }

        const host = $('tabAll')?.parentElement || document.querySelector('.main-content') || document.body;
        const sec = document.createElement('div');
        sec.id = 'tab-mail-center';
        sec.className = 'tab-content';
        sec.innerHTML = `
        <div class="lxm-hero">
            <div>
                <div class="lxm-eyebrow">✉️ 10 · Official Correspondence &amp; Directives</div>
                <h2>Internal Mail &amp; Minutes Center</h2>
                <p>Tuma na kupokea barua rasmi za kiofisi, maoni ya kisheria, na Minutes kutoka kwa CEO, Manager, na idara zote.</p>
            </div>
            <div class="lxm-hero-btns">
                <button type="button" class="lxm-hbtn gold" onclick="openMinuteComposeModal()">📝 New Minute</button>
                <button type="button" class="lxm-hbtn solid" onclick="openComposeMailModal()">✉️ Compose Mail</button>
            </div>
        </div>

        <div class="lms-mail-shell">
            <aside class="lms-mail-side">
                <button type="button" class="lms-mnav" onclick="openComposeMailModal()">
                    <span>✉️ Compose Mail</span>
                </button>
                <button type="button" class="lms-mnav" onclick="openMinuteComposeModal()">
                    <span>📝 Issue Minute</span>
                </button>
                <div style="height:10px;"></div>

                <button type="button" class="lms-mnav active" data-mailbox="inbox" onclick="switchMailBox('inbox')">
                    <span>📥 Inbox</span><span class="lms-mbadge" id="inboxBadge">0</span>
                </button>
                <button type="button" class="lms-mnav" data-mailbox="pending" onclick="switchMailBox('pending')">
                    <span>⏳ Pending Actions</span><span class="lms-mbadge" id="pendingBadge">0</span>
                </button>
                <button type="button" class="lms-mnav" data-mailbox="minutes" onclick="switchMailBox('minutes')">
                    <span>📝 Minutes</span><span class="lms-mbadge" id="minutesBadge">0</span>
                </button>
                <button type="button" class="lms-mnav" data-mailbox="sent" onclick="switchMailBox('sent')">
                    <span>📤 Sent</span>
                </button>
                <button type="button" class="lms-mnav" data-mailbox="drafts" onclick="switchMailBox('drafts')">
                    <span>💾 Drafts</span>
                </button>
                <button type="button" class="lms-mnav" data-mailbox="starred" onclick="switchMailBox('starred')">
                    <span>⭐ Starred</span>
                </button>
            </aside>

            <section>
                <div id="mailListView">
                    <div class="lxm-panel" style="padding:16px 18px;">
                        <div class="lxm-bar" style="margin-bottom:12px;padding-bottom:12px;">
                            <div style="display:flex;align-items:center;gap:10px;">
                                <h3 id="mailListTitle" style="margin:0;font-size:16px;font-weight:800;color:#0f172a;">Inbox</h3>
                                <span id="mailListCount" style="font-size:12px;color:#64748b;font-weight:600;">0 message(s)</span>
                            </div>
                            <div style="display:flex;gap:8px;align-items:center;">
                                <input type="search" id="mailSearchInput" class="lxm-search" placeholder="🔍 Search mail…" oninput="filterMailList()" style="min-width:200px;">
                                <button type="button" class="lxm-hbtn" style="color:#0f172a;background:#f1f5f9;border:1px solid #cbd5e1;" onclick="refreshCurrentMailbox()">🔄 Refresh</button>
                            </div>
                        </div>
                        <div id="mailListContainer">
                            <div class="lx-empty">⏳ Loading messages…</div>
                        </div>
                    </div>
                </div>

                <div id="mailDetailView" style="display:none;flex-direction:column;gap:14px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                        <button type="button" class="lxm-hbtn" style="color:#0f172a;background:#f1f5f9;border:1px solid #cbd5e1;" onclick="closeMailDetailView()">
                            ← Back to <span id="mailBackLabel">Inbox</span>
                        </button>
                        <div class="mail-detail-actions"></div>
                    </div>
                    <div id="mailDetailBody"></div>
                </div>
            </section>
        </div>`;
        host.appendChild(sec);
    }

    // ================================================================
    // 4. HELPERS (USERS, FILES & TAG SEARCH PICKER)
    // ================================================================
    async function ensureUsers() {
        if (LMS.users.length) return LMS.users;
        const me = typeof Auth !== 'undefined' ? Auth.getUser() : {};
        const myId = me?.userId || me?.id;

        const endpoints = ['/users', '/users/all', '/internal-mail/users', '/auth/users'];
        for (const ep of endpoints) {
            try {
                const raw = (ep === '/users' && typeof API.getUsers === 'function')
                    ? await API.getUsers()
                    : await API.get(ep);
                const list = Array.isArray(raw) ? raw : (raw?.users || raw?.data || []);
                if (Array.isArray(list) && list.length) {
                    LMS.users = list.filter(u => u.id !== myId && u.role !== 'SuperAdmin' && u.isActive !== false);
                    if (LMS.users.length) return LMS.users;
                }
            } catch (_) { /* jaribu endpoint inayofuata */ }
        }
        return LMS.users;
    }

    async function readFiles(fileList, maxMb = 10) {
        const out = [];
        for (const f of [...fileList]) {
            if (f.size > maxMb * 1024 * 1024) {
                toast(`⚠ ${f.name} exceeds ${maxMb}MB`, 'warning');
                continue;
            }
            const data = await new Promise(r => {
                const fr = new FileReader();
                fr.onload = e => r(e.target.result);
                fr.readAsDataURL(f);
            });
            out.push({ name: f.name, type: f.type, size: f.size, data });
        }
        return out;
    }

    function bindTagPicker({ boxId, inputId, dropId, getList, setList, getExcludeIds }) {
        const box = $(boxId), input = $(inputId), drop = $(dropId);
        if (!box || !input || !drop) return;

        const renderTags = () => {
            box.querySelectorAll('.lms-ms-tag').forEach(t => t.remove());
            getList().forEach(u => {
                const tag = document.createElement('span');
                tag.className = 'lms-ms-tag';
                tag.innerHTML = `${E(u.fullName)} <button type="button" title="Remove">✕</button>`;
                tag.querySelector('button').onclick = (ev) => {
                    ev.stopPropagation();
                    setList(getList().filter(x => x.id !== u.id));
                    renderTags();
                };
                box.insertBefore(tag, input);
            });
        };

        const renderDrop = (q) => {
            const excluded = getExcludeIds ? getExcludeIds() : new Set(getList().map(x => x.id));
            const matches = LMS.users.filter(u => !excluded.has(u.id) && (
                !q ||
                (u.fullName || '').toLowerCase().includes(q) ||
                (u.role || '').toLowerCase().includes(q) ||
                (u.department || '').toLowerCase().includes(q)
            ));

            drop.innerHTML = matches.length ? matches.map(u => {
                const init = (u.fullName || 'U').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
                return `
                    <div class="lms-ms-user" data-uid="${u.id}">
                        <div class="lms-ms-av">${E(init)}</div>
                        <div>
                            <div style="font-weight:800;font-size:13px;color:#0f172a;">${E(u.fullName)}</div>
                            <div style="font-size:11px;color:#64748b;">${E(u.role || 'Staff')} ${u.department ? '· ' + E(u.department) : ''}</div>
                        </div>
                    </div>`;
            }).join('') : `<div style="padding:11px;text-align:center;color:#94a3b8;font-size:12px;">No matching staff found</div>`;

            drop.querySelectorAll('[data-uid]').forEach(row => {
                row.onmousedown = (ev) => {
                    ev.preventDefault();
                    const picked = LMS.users.find(x => String(x.id) === row.dataset.uid);
                    if (picked) {
                        setList([...getList(), picked]);
                        renderTags();
                    }
                    input.value = '';
                    drop.classList.remove('show');
                    input.focus();
                };
            });
            drop.classList.add('show');
        };

        input.addEventListener('focus', () => renderDrop(input.value.toLowerCase().trim()));
        input.addEventListener('input', () => renderDrop(input.value.toLowerCase().trim()));
        input.addEventListener('blur', () => setTimeout(() => drop.classList.remove('show'), 180));
    }

    function bindFilePreviewList(inputId, listId, getFiles, setFiles, maxMb = 10) {
        const inp = $(inputId), listEl = $(listId);
        if (!inp || !listEl) return;

        inp.onchange = async (ev) => {
            const files = await readFiles(ev.target.files, maxMb);
            setFiles(files);
            listEl.innerHTML = files.map((f, idx) => `
                <span class="lms-ms-tag" style="gap:7px;">
                    📎 ${E(f.name)}
                    <button type="button" data-pv="${idx}" style="color:#0288D1;font-size:11px;" title="Preview">👁️</button>
                </span>`).join('');

            listEl.querySelectorAll('[data-pv]').forEach(btn => {
                btn.onclick = () => {
                    const f = getFiles()[Number(btn.dataset.pv)];
                    if (f && typeof impPreviewFile === 'function') impPreviewFile(f.name, f.data);
                };
            });
        };
    }

    function afterMailMutation(mailId, refreshDetail = false) {
        if (typeof impInvalidateCache === 'function') impInvalidateCache();
        if (typeof impRefreshBadges === 'function') impRefreshBadges(false);
        if (refreshDetail && mailId && typeof viewMailDetail === 'function') {
            viewMailDetail(mailId);
        } else if (typeof refreshCurrentMailbox === 'function') {
            refreshCurrentMailbox();
        }
    }

    // ================================================================
    // 5. MAIL MODALS (COMPOSE WITH TO+CC, MINUTE, ATTEND, CLOSE, FILES)
    // ================================================================
    async function openComposeMailModal() {
        await ensureUsers();
        LMS.sendTo = [];
        LMS.cc = [];
        LMS.composeFiles = [];

        $('lmsComposeModal')?.remove();
        const ov = document.createElement('div');
        ov.id = 'lmsComposeModal';
        ov.className = 'lms-ov';
        ov.innerHTML = `
        <div class="lms-box">
            <div class="lms-hdr">
                <h3>✉️ Compose Internal Correspondence</h3>
                <button type="button" class="lms-close" id="cmpClose">✕</button>
            </div>
            <div class="lms-body">
                <label class="lms-lbl">To (Andika jina au chagua kwenye orodha) *</label>
                <div class="lms-ms-wrap">
                    <div class="lms-ms-box" id="cmpToBox" onclick="document.getElementById('cmpToInput').focus()">
                        <input type="text" id="cmpToInput" placeholder="Andika jina, cheo, au idara..." autocomplete="off">
                    </div>
                    <div class="lms-ms-drop" id="cmpToDrop"></div>
                </div>

                <label class="lms-lbl">CC (Nakala — Hiari)</label>
                <div class="lms-ms-wrap">
                    <div class="lms-ms-box" id="cmpCcBox" onclick="document.getElementById('cmpCcInput').focus()">
                        <input type="text" id="cmpCcInput" placeholder="Ongeza CC (hiari)..." autocomplete="off">
                    </div>
                    <div class="lms-ms-drop" id="cmpCcDrop"></div>
                </div>

                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                    <div>
                        <label class="lms-lbl">Category</label>
                        <select id="cmpType" class="lms-sel">
                            <option value="information">Legal Advisory / Information</option>
                            <option value="action">Action Required</option>
                            <option value="report">Compliance Report</option>
                        </select>
                    </div>
                    <div>
                        <label class="lms-lbl">Priority</label>
                        <select id="cmpPriority" class="lms-sel">
                            <option value="normal">Normal</option>
                            <option value="high">🟡 High</option>
                            <option value="urgent">🔴 Urgent</option>
                        </select>
                    </div>
                </div>

                <label class="lms-lbl">Subject *</label>
                <input type="text" id="cmpSubject" class="lms-inp" placeholder="e.g. Legal Opinion on Post-Paid Credit Contract">

                <label class="lms-lbl">Message *</label>
                <textarea id="cmpBody" class="lms-txt" rows="5" placeholder="Write your official message here..."></textarea>

                <label class="lms-lbl">📎 Attachments (PDF, Word, Excel, Images — Max 10MB)</label>
                <input type="file" id="cmpFiles" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,image/*">
                <div id="cmpFileTags" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;"></div>
            </div>
            <div class="lms-foot">
                <button type="button" class="lms-btn" id="cmpCancel">Cancel</button>
                <button type="button" class="lms-btn gold" id="cmpDraft">💾 Save Draft</button>
                <button type="button" class="lms-btn pri" id="cmpSend">📤 Send Mail</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        const bothChosen = () => new Set([...LMS.sendTo, ...LMS.cc].map(x => x.id));
        bindTagPicker({
            boxId: 'cmpToBox', inputId: 'cmpToInput', dropId: 'cmpToDrop',
            getList: () => LMS.sendTo, setList: (v) => { LMS.sendTo = v; }, getExcludeIds: bothChosen
        });
        bindTagPicker({
            boxId: 'cmpCcBox', inputId: 'cmpCcInput', dropId: 'cmpCcDrop',
            getList: () => LMS.cc, setList: (v) => { LMS.cc = v; }, getExcludeIds: bothChosen
        });
        bindFilePreviewList('cmpFiles', 'cmpFileTags', () => LMS.composeFiles, (v) => { LMS.composeFiles = v; }, 10);

        $('cmpClose').onclick = () => ov.remove();
        $('cmpCancel').onclick = () => ov.remove();

        const submit = async (isDraft) => {
            const subject = $('cmpSubject').value.trim();
            const body = $('cmpBody').value.trim();

            if (!isDraft && (!LMS.sendTo.length || !subject || !body)) {
                return toast('⚠ Chagua mpokeaji (To), weka kichwa na ujumbe.', 'warning');
            }

            const btn = isDraft ? $('cmpDraft') : $('cmpSend');
            btn.disabled = true;
            btn.textContent = '⏳ Sending…';

            try {
                const payload = {
                    receivers: LMS.sendTo.map(u => u.id),
                    cc: LMS.cc.map(u => u.id),
                    subject: subject || '(No Subject)',
                    body,
                    type: $('cmpType').value,
                    priority: $('cmpPriority').value,
                    attachments: LMS.composeFiles,
                    isMinute: false
                };

                if (isDraft) await API.saveMailDraft(payload);
                else await API.sendInternalMail(payload);

                ov.remove();
                toast(isDraft ? '💾 Draft saved' : '✅ Mail sent successfully!', 'success');
                afterMailMutation(null, false);
            } catch (err) {
                toast('❌ ' + err.message, 'error');
                btn.disabled = false;
                btn.textContent = isDraft ? '💾 Save Draft' : '📤 Send Mail';
            }
        };

        $('cmpDraft').onclick = () => submit(true);
        $('cmpSend').onclick = () => submit(false);
    }

    async function openMinuteComposeModal() {
        await ensureUsers();
        LMS.minuteFiles = [];
        let minuteTo = [];

        $('lmsMinuteModal')?.remove();
        const ov = document.createElement('div');
        ov.id = 'lmsMinuteModal';
        ov.className = 'lms-ov';
        ov.innerHTML = `
        <div class="lms-box">
            <div class="lms-hdr">
                <h3>📝 Issue Official Minute / Legal Directive</h3>
                <button type="button" class="lms-close" id="minClose">✕</button>
            </div>
            <div class="lms-body">
                <label class="lms-lbl">Assign Minute To *</label>
                <div class="lms-ms-wrap">
                    <div class="lms-ms-box" id="minToBox" onclick="document.getElementById('minToInput').focus()">
                        <input type="text" id="minToInput" placeholder="Andika jina..." autocomplete="off">
                    </div>
                    <div class="lms-ms-drop" id="minToDrop"></div>
                </div>

                <label class="lms-lbl">Minute Subject *</label>
                <input type="text" id="minSubject" class="lms-inp">

                <label class="lms-lbl">Directive / Legal Minute *</label>
                <textarea id="minBody" class="lms-txt" rows="6"></textarea>

                <label class="lms-lbl">📎 Supporting Document (Optional)</label>
                <input type="file" id="minFiles" multiple style="width:100%;font-size:12px;">
                <div id="minFileTags" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;"></div>
            </div>
            <div class="lms-foot">
                <button type="button" class="lms-btn" id="minCancel">Cancel</button>
                <button type="button" class="lms-btn pri" id="minSend">📝 Send Official Minute</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        bindTagPicker({
            boxId: 'minToBox', inputId: 'minToInput', dropId: 'minToDrop',
            getList: () => minuteTo, setList: (v) => { minuteTo = v; }
        });
        bindFilePreviewList('minFiles', 'minFileTags', () => LMS.minuteFiles, (v) => { LMS.minuteFiles = v; }, 15);

        $('minClose').onclick = () => ov.remove();
        $('minCancel').onclick = () => ov.remove();

        $('minSend').onclick = async () => {
            const subject = $('minSubject').value.trim();
            const body = $('minBody').value.trim();
            if (!minuteTo.length || !subject || !body) return toast('⚠ Jaza sehemu zote muhimu.', 'warning');

            const btn = $('minSend');
            btn.disabled = true;
            btn.textContent = '⏳ Sending…';

            try {
                const ids = minuteTo.map(u => u.id);
                await API.sendInternalMail({
                    receivers: ids,
                    subject,
                    body,
                    attachments: LMS.minuteFiles,
                    type: 'minute',
                    isMinute: true,
                    assignedTo: ids
                });
                ov.remove();
                toast('✅ Official Minute issued!', 'success');
                afterMailMutation(null, false);
            } catch (err) {
                toast('❌ ' + err.message, 'error');
                btn.disabled = false;
                btn.textContent = '📝 Send Official Minute';
            }
        };
    }

    async function openAttendModal(mailId) {
        const targetId = mailId || window.currentMailId;
        if (!targetId) return;

        await ensureUsers();
        LMS.attendFiles = [];
        let assignList = [];

        $('lmsAttendModal')?.remove();
        const ov = document.createElement('div');
        ov.id = 'lmsAttendModal';
        ov.className = 'lms-ov';
        ov.innerHTML = `
        <div class="lms-box">
            <div class="lms-hdr">
                <h3>✅ Attend &amp; Minute Forward</h3>
                <button type="button" class="lms-close" id="attClose">✕</button>
            </div>
            <div class="lms-body">
                <label class="lms-lbl">Minute / Legal Remark *</label>
                <textarea id="attComment" class="lms-txt" rows="5"></textarea>

                <label class="lms-lbl">Assign / Forward To (Optional)</label>
                <div class="lms-ms-wrap">
                    <div class="lms-ms-box" id="attToBox" onclick="document.getElementById('attToInput').focus()">
                        <input type="text" id="attToInput" placeholder="Andika jina..." autocomplete="off">
                    </div>
                    <div class="lms-ms-drop" id="attToDrop"></div>
                </div>

                <label class="lms-lbl">📎 Attach Document (Optional)</label>
                <input type="file" id="attFiles" multiple style="width:100%;font-size:12px;">
                <div id="attFileTags" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;"></div>
            </div>
            <div class="lms-foot">
                <button type="button" class="lms-btn" id="attCancel">Cancel</button>
                <button type="button" class="lms-btn pri" id="attSave">✅ Submit Action</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        bindTagPicker({
            boxId: 'attToBox', inputId: 'attToInput', dropId: 'attToDrop',
            getList: () => assignList, setList: (v) => { assignList = v; }
        });
        bindFilePreviewList('attFiles', 'attFileTags', () => LMS.attendFiles, (v) => { LMS.attendFiles = v; }, 10);

        $('attClose').onclick = () => ov.remove();
        $('attCancel').onclick = () => ov.remove();

        $('attSave').onclick = async () => {
            const comment = $('attComment').value.trim();
            const assignTo = assignList.map(u => u.id);

            if (!comment && !assignTo.length) return toast('⚠ Weka maoni au chagua mtu.', 'warning');

            const btn = $('attSave');
            btn.disabled = true;
            btn.textContent = '⏳ Saving…';

            try {
                await API.attendMail(targetId, { comment, assignTo, attachments: LMS.attendFiles });
                ov.remove();
                toast('✅ Action recorded', 'success');
                afterMailMutation(targetId, true);
            } catch (err) {
                toast('❌ ' + err.message, 'error');
                btn.disabled = false;
                btn.textContent = '✅ Submit Action';
            }
        };
    }

    async function closeCurrentMail() {
        const mailId = window.currentMailId;
        if (!mailId) return;

        LMS.closeFiles = [];
        $('lmsCloseWfModal')?.remove();
        const ov = document.createElement('div');
        ov.id = 'lmsCloseWfModal';
        ov.className = 'lms-ov';
        ov.innerHTML = `
        <div class="lms-box">
            <div class="lms-hdr">
                <h3>🔒 Close Correspondence Workflow</h3>
                <button type="button" class="lms-close" id="clClose">✕</button>
            </div>
            <div class="lms-body">
                <label class="lms-lbl">Final Conclusion / Resolution Note *</label>
                <textarea id="clComment" class="lms-txt" rows="5"></textarea>

                <label class="lms-lbl">📎 Final Attachment (Optional)</label>
                <input type="file" id="clFiles" multiple style="width:100%;font-size:12px;">
                <div id="clFileTags" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;"></div>
            </div>
            <div class="lms-foot">
                <button type="button" class="lms-btn" id="clCancel">Cancel</button>
                <button type="button" class="lms-btn red" id="clSubmit">🔒 Confirm Close</button>
            </div>
        </div>`;
        document.body.appendChild(ov);

        bindFilePreviewList('clFiles', 'clFileTags', () => LMS.closeFiles, (v) => { LMS.closeFiles = v; }, 10);

        $('clClose').onclick = () => ov.remove();
        $('clCancel').onclick = () => ov.remove();

        $('clSubmit').onclick = async () => {
            const comment = $('clComment').value.trim();
            if (!comment) return toast('⚠ Andika maelezo ya hitimisho.', 'warning');

            const btn = $('clSubmit');
            btn.disabled = true;
            btn.textContent = '⏳ Closing…';

            try {
                await API.closeMail(mailId, { comment, assignTo: [], attachments: LMS.closeFiles });
                ov.remove();
                toast('🔒 Workflow closed', 'success');
                afterMailMutation(mailId, true);
            } catch (err) {
                toast('❌ ' + err.message, 'error');
                btn.disabled = false;
                btn.textContent = '🔒 Confirm Close';
            }
        };
    }

    function openAttachmentsModal() {
        if (typeof impOpenAttachmentsModal === 'function') return impOpenAttachmentsModal();
    }

    async function toggleStarCurrentMail() {
        if (!window.currentMailId) return;
        try {
            const res = await API.starMail(window.currentMailId);
            if ($('btnStarMail')) $('btnStarMail').textContent = res.isStarred ? '⭐' : '☆';
            if (typeof impInvalidateCache === 'function') impInvalidateCache();
            toast(res.isStarred ? '⭐ Starred' : 'Unstarred', 'info');
        } catch (err) { toast('❌ ' + err.message, 'error'); }
    }

    async function toggleArchiveCurrentMail() {
        if (!window.currentMailId) return;
        try {
            await API.archiveMail(window.currentMailId);
            toast('📁 Archived', 'info');
            if (typeof closeMailDetailView === 'function') closeMailDetailView();
            afterMailMutation(null, false);
        } catch (err) { toast('❌ ' + err.message, 'error'); }
    }

    async function deleteCurrentMail() {
        if (!window.currentMailId) return;

        const ok = typeof lxConfirm === 'function'
            ? await lxConfirm({ tone: 'danger', icon: 'danger', title: 'Delete this message?', message: 'This message will be moved to trash.', confirmText: 'Yes, delete', cancelText: 'Cancel' })
            : window.confirm('Delete this message?');
        if (!ok) return;

        try {
            await API.deleteMail(window.currentMailId);
            toast('🗑️ Message deleted', 'info');
            if (typeof closeMailDetailView === 'function') closeMailDetailView();
            afterMailMutation(null, false);
        } catch (err) { toast('❌ ' + err.message, 'error'); }
    }

    function hookSwitchTab() {
        const orig = window.switchTab;
        if (typeof orig === 'function' && !orig.__lmsHooked) {
            const wrapped = function (tabId) {
                const res = orig.apply(this, arguments);
                if (tabId === 'tab-mail-center' && typeof switchMailBox === 'function') {
                    switchMailBox('inbox');
                }
                return res;
            };
            wrapped.__lmsHooked = true;
            window.switchTab = wrapped;
        }
    }

    window.openComposeMailModal = openComposeMailModal;
    window.openMinuteComposeModal = openMinuteComposeModal;
    window.openAttendModal = openAttendModal;
    window.closeCurrentMail = closeCurrentMail;
    window.openAttachmentsModal = openAttachmentsModal;
    window.toggleStarCurrentMail = toggleStarCurrentMail;
    window.toggleArchiveCurrentMail = toggleArchiveCurrentMail;
    window.deleteCurrentMail = deleteCurrentMail;
    window.openLawyerChangePasswordModal = openLawyerChangePasswordModal;

    function boot() {
        const st = document.createElement('style');
        st.textContent = CSS;
        document.head.appendChild(st);
        injectChangePassword();
        injectMailCenter();
        hookSwitchTab();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();

})();