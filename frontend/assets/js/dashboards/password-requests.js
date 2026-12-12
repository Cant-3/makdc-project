// Super Admin: maombi ya password. Ipakie BAADA ya super-admin.js na super-admin-ux.js.
(function () {
    'use strict';
    let requests = [];
    let known = null;
    let timer = null;
    const $ = id => document.getElementById(id);

    async function call(path, method = 'GET') {
        const res = await fetch(CONFIG.API_URL + path, {
            method,
            cache: 'no-store',
            headers: { 'Authorization': 'Bearer ' + Auth.getToken() }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const err = new Error(data.error || data.message || 'Request failed (' + res.status + ')');
            err.status = res.status;
            throw err;
        }
        return data;
    }

    async function ask(title, message, ok) {
        if (typeof UX !== 'undefined' && UX.confirm) {
            return UX.confirm({ type: 'warning', title, message, ok, cancel: 'Cancel' });
        }
        return window.confirm(message);
    }

    function ago(date) {
        const min = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
        if (!Number.isFinite(min)) return '';
        if (min < 1) return 'just now';
        if (min < 60) return min + ' min ago';
        if (min < 1440) return Math.floor(min / 60) + ' h ago';
        return Math.floor(min / 1440) + ' d ago';
    }

    function showCount(n) {
        const badge = $('navRequestsBadge');
        if (badge) { badge.textContent = n; badge.hidden = n === 0; }
        const notice = $('pwNotice');
        if (notice) {
            notice.hidden = n === 0;
            $('pwNoticeText').textContent = n === 1
                ? '1 staff member is waiting for a password reset link.'
                : n + ' staff members are waiting for password reset links.';
        }
    }

    function render() {
        const box = $('pwList');
        if (!box) return;
        if (!requests.length) {
            box.innerHTML = '<div class="empty-state"><span class="empty-icon">✅</span><div class="empty-title">No pending requests</div><div class="empty-desc">When someone uses “Forgot password?” on the sign-in page, it appears here.</div></div>';
            return;
        }
        box.innerHTML = requests.map(r => {
            const initials = String(r.fullName || r.email || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
            return `<article class="pw-row">
                <span class="pw-avatar">${esc(initials)}</span>
                <div class="pw-who">
                    <strong>${esc(r.fullName || r.email)}</strong>
                    <span>${esc(r.email)}</span>
                    <small>${esc([r.role, r.department].filter(Boolean).join(', '))}</small>
                </div>
                <time class="pw-time" datetime="${esc(r.createdAt)}">${esc(ago(r.createdAt))}</time>
                <div class="pw-actions">
                    <button type="button" class="btn-primary" data-act="send" data-id="${esc(r.id)}">Send reset link</button>
                    <button type="button" class="btn-secondary" data-act="dismiss" data-id="${esc(r.id)}">Dismiss</button>
                </div>
            </article>`;
        }).join('');
    }

    async function load() {
        try {
            const raw = await call('/users/password-requests');
            requests = Array.isArray(raw) ? raw : (raw.requests || raw.data || []);
            if (known !== null && requests.some(r => !known.has(String(r.id)))) {
                Toast.warning('New password reset request');
            }
            known = new Set(requests.map(r => String(r.id)));
            showCount(requests.length);
            render();
        } catch (err) {
            if (err.status === 404) clearInterval(timer);
            const box = $('pwList');
            if (box) {
                const why = err.status === 404
                    ? 'The server does not support password requests yet. The backend endpoints need to be added.'
                    : err.message;
                box.innerHTML = `<div class="empty-state"><span class="empty-icon">⚠️</span><div class="empty-title">Could not load requests</div><div class="empty-desc">${esc(why)}</div></div>`;
            }
        }
    }

    async function onClick(e) {
        const btn = e.target.closest('button[data-act]');
        if (!btn) return;
        const r = requests.find(x => String(x.id) === btn.dataset.id);
        if (!r) return;
        const send = btn.dataset.act === 'send';
        const yes = await ask(
            send ? 'Send reset link?' : 'Dismiss this request?',
            send ? 'A password reset link will be emailed to ' + r.email + '. Make sure it really was this person who asked.'
                 : 'No email will be sent to ' + r.email + '.',
            send ? 'Send link' : 'Dismiss');
        if (!yes) return;
        const row = btn.closest('.pw-row');
        row.querySelectorAll('button').forEach(b => b.disabled = true);
        if (send) btn.textContent = 'Sending…';
        try {
            const path = '/users/password-requests/' + encodeURIComponent(r.id);
            await call(send ? path + '/send-link' : path, send ? 'POST' : 'DELETE');
            Toast.success(send ? 'Reset link sent to ' + r.email : 'Request dismissed');
            await load();
        } catch (err) {
            Toast.error(err.message);
            render();
        }
    }

    // Kitufe 🔑 kwenye jedwali la Users
    window.sendResetLink = async function (userId) {
        const u = usersCache.find(x => String(x.id) === String(userId));
        if (!u) return;
        if (!await ask('Send reset link?', 'A password reset link will be emailed to ' + u.email + '.', 'Send link')) return;
        try {
            await call('/users/' + encodeURIComponent(userId) + '/send-reset-link', 'POST');
            Toast.success('Reset link sent to ' + u.email);
        } catch (err) {
            Toast.error(err.status === 404 ? 'The server does not support reset links yet.' : err.message);
        }
    };

    window.loadPasswordRequests = load;

    document.addEventListener('DOMContentLoaded', () => {
        const list = $('pwList');
        if (!list || !Auth.getToken()) return;
        list.addEventListener('click', onClick);
        load();
        timer = setInterval(() => { if (!document.hidden) load(); }, 60000);
    });
})();