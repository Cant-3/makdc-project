// ================================================================
// MAK DC STAFF ERP — OFFLINE SYNC QUEUE & PUSH NOTIFICATIONS
// ================================================================
(function () {
    'use strict';
    const QUEUE_KEY = 'makdc_offline_sync_queue_v1';
    const getQueue = () => { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch (_) { return []; } };
    const saveQueue = (q) => localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
    function updateNetworkBanner() {
        let bar = document.getElementById('makdcNetStatusBar');
        const q = getQueue();
        const isOffline = !navigator.onLine;

        if (!isOffline && q.length === 0) {
            if (bar) bar.remove();
            return;
        }
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'makdcNetStatusBar';
            bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;padding:8px 16px;font-size:12px;font-weight:800;display:flex;justify-content:center;align-items:center;gap:10px;text-align:center;font-family:inherit;box-shadow:0 4px 12px rgba(0,0,0,.2);';
            document.body.appendChild(bar);
        }
        if (isOffline) {
            bar.style.background = '#92400e';
            bar.style.color = '#fef3c7';
            bar.innerHTML = `📡 Uko Offline (Hakuna Mtandao) · Kazi zote zitahifadhiwa kwenye simu (${q.length} zinasubiri)`;
        } else {
            bar.style.background = '#01579B';
            bar.style.color = '#ffffff';
            bar.innerHTML = `🔄 Mtandao umerudi! Inatuma taarifa ${q.length} zilizohifadhiwa... <button type="button" id="forceSyncNowBtn" style="padding:3px 10px;border-radius:6px;border:none;background:#d4af37;color:#0f172a;font-weight:800;cursor:pointer;">Tuma Sasa</button>`;
            document.getElementById('forceSyncNowBtn').onclick = flushOfflineQueue;
        }
    }
    const origFetch = window.fetch;
    window.fetch = async function (resource, init = {}) {
        const url = typeof resource === 'string' ? resource : (resource?.url || '');
        const method = String(init.method || 'GET').toUpperCase();
        const isApiWrite = url.includes('/api/') && ['POST', 'PUT'].includes(method) && !url.includes('/auth/login');

        if (isApiWrite && !navigator.onLine) {
            const q = getQueue();
            q.push({
                id: Date.now(),
                url,
                method,
                headers: init.headers || {},
                body: init.body || null,
                createdAt: new Date().toISOString()
            });
            saveQueue(q);
            updateNetworkBanner();

            return new Response(
                JSON.stringify({
                    offlineQueued: true,
                    message: '📡 Imehifadhiwa kwenye simu (Offline). Itatumwa kiotomatiki mtandao ukirudi!'
                }),
                { status: 202, headers: { 'Content-Type': 'application/json' } }
            );
        }

        return origFetch.apply(this, arguments);
    };
    async function flushOfflineQueue() {
        if (!navigator.onLine) return;
        const q = getQueue();
        if (q.length === 0) return updateNetworkBanner();

        const remaining = [];
        for (const item of q) {
            try {
                const token = localStorage.getItem('makdc_token');
                const headers = { 'Content-Type': 'application/json', ...(item.headers || {}) };
                if (token) headers['Authorization'] = `Bearer ${token}`;

                const res = await origFetch(item.url, {
                    method: item.method,
                    headers,
                    body: item.body
                });
                if (!res.ok && res.status >= 500) remaining.push(item);
            } catch (_) {
                remaining.push(item);
            }
        }

        saveQueue(remaining);
        updateNetworkBanner();
        if (remaining.length === 0 && typeof window.showToast === 'function') {
            showToast('✅ Taarifa zote za Offline zimetumwa kwenye mfumo!', 'success');
        }
    }

    window.addEventListener('online', () => {
        updateNetworkBanner();
        flushOfflineQueue();
    });
    window.addEventListener('offline', updateNetworkBanner);
    window.enableStaffPushNotifications = async function () {
        if (!('Notification' in window) || !('serviceWorker' in navigator)) {
            return alert('Browser hii haina msaada wa Push Notifications.');
        }
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
            return alert('Tafadhali ruhusu Notifications kwenye mipangilio ya browser yako.');
        }

        const reg = await navigator.serviceWorker.ready;
        const base = (typeof CONFIG !== 'undefined' && CONFIG.API_URL) ? CONFIG.API_URL : 'https://makdcinvestments.co.tz';
        const token = localStorage.getItem('makdc_token');

        // Vuta VAPID Public Key kutoka backend
        const keyRes = await origFetch(`${base}/push/vapid-public-key`).then(r => r.json()).catch(() => null);
        if (!keyRes || !keyRes.publicKey) {
            return alert('⚠️ VAPID Push Key bado haijawekwa kwenye server.');
        }

        const sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(keyRes.publicKey)
        });

        await origFetch(`${base}/push/subscribe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ subscription: sub })
        });

        if (typeof window.showToast === 'function') {
            showToast('🔔 Arifa za simu (Push Notifications) zimewashwa!', 'success');
        } else {
            alert('🔔 Arifa za simu (Push Notifications) zimewashwa!');
        }
    };

    function urlBase64ToUint8Array(base64String) {
        const padding = '='.repeat((4 - base64String.length % 4) % 4);
        const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
        const rawData = atob(base64);
        const outputArray = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
        return outputArray;
    }

    window.addEventListener('DOMContentLoaded', () => {
        updateNetworkBanner();
        if (navigator.onLine) flushOfflineQueue();
    });
        // 5. WEKA KITUFE CHA "🔔 WASHA ARIFA" KWENYE HEADER YA DASHIBODI ZOTE
    function injectPushBellButton() {
        if (!('Notification' in window) || Notification.permission === 'granted') return;
        if (document.getElementById('makdcPushBellBtn')) return;

        const headerRight = document.querySelector('.header-right, .topbar-right, .top-actions, header .actions, .user-menu')?.parentElement
            || document.querySelector('.main-header, .top-header, header');
        if (!headerRight) return;

        const btn = document.createElement('button');
        btn.id = 'makdcPushBellBtn';
        btn.type = 'button';
        btn.innerHTML = '🔔 Washa Arifa';
        btn.title = 'Pokea arifa za papo hapo kwenye simu hata App imefungwa';
        btn.style.cssText = 'padding:7px 13px;border-radius:99px;border:1.5px solid #d4af37;background:linear-gradient(135deg,#0f172a,#01579B);color:#fde68a;font-size:11.5px;font-weight:800;cursor:pointer;margin-right:8px;white-space:nowrap;box-shadow:0 4px 12px rgba(1,87,155,.2);';

        btn.onclick = async () => {
            btn.disabled = true;
            btn.textContent = '⏳ Inawasha...';
            try {
                await window.enableStaffPushNotifications();
                if (Notification.permission === 'granted') btn.remove();
            } finally {
                if (document.body.contains(btn)) {
                    btn.disabled = false;
                    btn.innerHTML = '🔔 Washa Arifa';
                }
            }
        };

        headerRight.prepend(btn);
    }

    window.addEventListener('DOMContentLoaded', () => {
        setTimeout(injectPushBellButton, 600);
    });

})();