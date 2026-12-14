// ================================================================
// MAK DC STAFF ERP — SERVICE WORKER (OFFLINE MODE + PUSH ALERTS)
// ================================================================
const CACHE_NAME = 'makdc-staff-v2';
const CORE_SHELL = [
    '/login',
    '/staff-login.html',
    '/staff-manifest.json',
    '/assets/makdc-logo.jpg',
    '/assets/js/config.js',
    '/assets/js/api.js',
    '/assets/js/auth.js',
    '/assets/js/staff-pwa.js',
    '/assets/js/staff-offline-sync.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_SHELL).catch(() => {}))
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

// 1. FETCH: Network-First na akiba ya Offline kwa kurasa zote za Staff

self.addEventListener('fetch', (event) => {    if (event.request.method !== 'GET' || event.request.url.includes('/api/')) {
        return;
    }

    event.respondWith(
        fetch(event.request)
            .then((networkRes) => {
                if (networkRes && networkRes.status === 200) {
                    const clone = networkRes.clone();
                    caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
                }
                return networkRes;
            })
            .catch(() =>
                caches.match(event.request).then((cached) => {
                    if (cached) return cached;
                    return new Response(
                        `<!DOCTYPE html><html lang="sw"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — MAK DC Staff</title></head><body style="font-family:sans-serif;background:#0f172a;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px;"><div><div style="font-size:48px;margin-bottom:12px;">📡</div><h2>Huna Mtandao (Offline)</h2><p style="color:#cbd5e1;font-size:14px;margin-bottom:20px;">Ukurasa huu bado haujahifadhiwa kwenye simu. Washa data kisha ujaribu tena.</p><button onclick="location.reload()" style="padding:12px 24px;border:none;border-radius:10px;background:#0288D1;color:#fff;font-weight:800;cursor:pointer;">🔄 Jaribu Tena</button></div></body></html>`,
                        { headers: { 'Content-Type': 'text/html' } }
                    );
                })
            )
    );
});

// 2. WEB PUSH NOTIFICATION LISTENER (Inapokea arifa hata App imefungwa)
self.addEventListener('push', (event) => {
    let data = { title: 'MAK DC Investment', body: 'Una taarifa mpya kwenye mfumo.', url: '/login' };
    try {
        if (event.data) data = { ...data, ...event.data.json() };
    } catch (_) {
        if (event.data) data.body = event.data.text();
    }

    event.waitUntil(
        self.registration.showNotification(data.title, {
            body: data.body,
            icon: '/assets/makdc-logo.jpg',
            badge: '/assets/makdc-logo.jpg',
            vibrate: [200, 100, 200],
            data: { url: data.url || '/login' }
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = event.notification.data?.url || '/login';
    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((winList) => {
            for (const client of winList) {
                if (client.url.includes(targetUrl) && 'focus' in client) return client.focus();
            }
            if (clients.openWindow) return clients.openWindow(targetUrl);
        })
    );
});
