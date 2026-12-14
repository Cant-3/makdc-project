// ================================================================
// MAK DC STAFF ERP — SERVICE WORKER (NETWORK-FIRST)
// ================================================================
const CACHE_NAME = 'makdc-staff-v1';

self.addEventListener('install', (event) => {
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

self.addEventListener('fetch', (event) => {
    // Usi-cache maombi ya API (POST/PUT/DELETE au /api/)
    if (event.request.method !== 'GET' || event.request.url.includes('/api/')) {
        return;
    }

    event.respondWith(
        fetch(event.request).catch(() =>
            caches.match(event.request).then((cached) => {
                if (cached) return cached;
                if (event.request.mode === 'navigate') {
                    return new Response(
                        `<!DOCTYPE html><html lang="sw"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — MAK DC Staff</title></head><body style="font-family:sans-serif;background:#0f172a;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px;"><div><div style="font-size:48px;margin-bottom:12px;">📡</div><h2 style="margin:0 0 8px;">Hakuna Mtandao (Offline)</h2><p style="color:#cbd5e1;font-size:14px;margin-bottom:20px;">Tafadhali washa data au Wi-Fi kisha ubonyeze kujaribu tena.</p><button onclick="location.reload()" style="padding:12px 24px;border:none;border-radius:10px;background:#0288D1;color:#fff;font-weight:800;font-size:14px;cursor:pointer;">🔄 Jaribu Tena</button></div></body></html>`,
                        { headers: { 'Content-Type': 'text/html' } }
                    );
                }
            })
        )
    );
});
