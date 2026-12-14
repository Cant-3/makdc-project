// ================================================================
// MAK DC STAFF ERP — PWA INSTALLER & SERVICE WORKER LOADER
// ================================================================
(function () {
    'use strict';

    // 1. Sajili Service Worker
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/staff-sw.js').catch(() => {});
        });
    }

    // Kama tayari imefunguliwa kama App (Standalone), usionyeshe bango
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isStandalone) return;

    let deferredPrompt = null;

    function showInstallBanner(isIos) {
        if (document.getElementById('makdcPwaBanner') || sessionStorage.getItem('makdc_pwa_dismissed')) return;

        const bar = document.createElement('div');
        bar.id = 'makdcPwaBanner';
        bar.style.cssText = 'position:fixed;bottom:16px;left:16px;right:16px;max-width:460px;margin:0 auto;background:linear-gradient(135deg,#0f172a,#01579B);color:#fff;padding:14px 16px;border-radius:16px;box-shadow:0 18px 45px rgba(0,0,0,.45);border:1.5px solid #d4af37;z-index:99999;display:flex;align-items:center;gap:12px;font-family:inherit;';

        bar.innerHTML = `
            <img src="/assets/makdc-logo.jpg" alt="MAK DC" style="width:44px;height:44px;border-radius:12px;border:2px solid #d4af37;object-fit:cover;background:#fff;flex-shrink:0;" onerror="this.style.display='none'">
            <div style="flex:1;min-width:0;">
                <div style="font-size:13.5px;font-weight:800;color:#fff;">MAK DC Staff App</div>
                <div style="font-size:11.5px;color:#e0f2fe;line-height:1.35;">
                    ${isIos
                        ? 'Kwenye iPhone: Bonyeza <b>Share (⍐)</b> chini kisha chagua <b>Add to Home Screen</b>.'
                        : 'Sakinisha App ya wafanyakazi kwenye simu yako kwa matumizi ya haraka.'}
                </div>
            </div>
            ${isIos ? '' : `<button type="button" id="makdcInstallBtn" style="padding:8px 14px;border:none;border-radius:10px;background:linear-gradient(135deg,#d4af37,#f59e0b);color:#0f172a;font-weight:800;font-size:12px;cursor:pointer;white-space:nowrap;">📲 Install</button>`}
            <button type="button" id="makdcDismissPwa" style="background:none;border:none;color:#94a3b8;font-size:16px;cursor:pointer;padding:4px;">✕</button>
        `;

        document.body.appendChild(bar);

        document.getElementById('makdcDismissPwa').onclick = () => {
            sessionStorage.setItem('makdc_pwa_dismissed', '1');
            bar.remove();
        };

        const btn = document.getElementById('makdcInstallBtn');
        if (btn) {
            btn.onclick = async () => {
                if (!deferredPrompt) return;
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                if (outcome === 'accepted') bar.remove();
                deferredPrompt = null;
            };
        }
    }

    // Android / Chrome / Edge
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        showInstallBanner(false);
    });

    // iPhone / iPad Safari
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos) {
        setTimeout(() => showInstallBanner(true), 2000);
    }
})();
