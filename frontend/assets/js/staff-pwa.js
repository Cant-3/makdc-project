// ================================================================
// MAK DC STAFF ERP — PWA INSTALLER & MOBILE APP EXPERIENCE
// ================================================================
(function () {
    'use strict';

    // 1. Sajili Service Worker
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/staff-sw.js').catch(() => {});
        });
    }

    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    let deferredPrompt = null;

    // 2. Bango la Kusakinisha App (Android, Windows, iPhone)
    function showInstallBanner(isIos) {
        if (isStandalone || document.getElementById('makdcPwaBanner') || sessionStorage.getItem('makdc_pwa_dismissed')) return;

        const bar = document.createElement('div');
        bar.id = 'makdcPwaBanner';
        bar.style.cssText = 'position:fixed;bottom:74px;left:14px;right:14px;max-width:460px;margin:0 auto;background:linear-gradient(135deg,#0f172a,#01579B);color:#fff;padding:13px 15px;border-radius:16px;box-shadow:0 18px 45px rgba(0,0,0,.45);border:1.5px solid #d4af37;z-index:99999;display:flex;align-items:center;gap:12px;font-family:inherit;';

        bar.innerHTML = `
            <img src="/assets/makdc-logo.jpg" alt="MAK DC" style="width:42px;height:42px;border-radius:11px;border:2px solid #d4af37;object-fit:cover;background:#fff;flex-shrink:0;" onerror="this.style.display='none'">
            <div style="flex:1;min-width:0;">
                <div style="font-size:13px;font-weight:800;color:#fff;">MAK DC Staff App</div>
                <div style="font-size:11px;color:#e0f2fe;line-height:1.35;">
                    ${isIos
                        ? 'Kwenye iPhone: Bonyeza <b>Share (⍐)</b> chini kisha chagua <b>Add to Home Screen</b>.'
                        : 'Sakinisha App ya wafanyakazi kwenye simu yako kwa matumizi ya haraka.'}
                </div>
            </div>
            ${isIos ? '' : `<button type="button" id="makdcInstallBtn" style="padding:8px 13px;border:none;border-radius:10px;background:linear-gradient(135deg,#d4af37,#f59e0b);color:#0f172a;font-weight:800;font-size:12px;cursor:pointer;white-space:nowrap;">📲 Install</button>`}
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

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        showInstallBanner(false);
    });

    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
        setTimeout(() => showInstallBanner(true), 2000);
    }

    // 3. Mobile App Bottom Navigation Bar (Simu Pekee — <= 768px)
    function injectMobileAppNav() {
        if (window.innerWidth > 768 || document.getElementById('makdcMobileNav')) return;
        const sidebar = document.querySelector('.sidebar, #sidebar, aside');
        if (!sidebar) return;

        const nav = document.createElement('nav');
        nav.id = 'makdcMobileNav';
        nav.style.cssText = 'position:fixed;bottom:0;left:0;right:0;height:62px;background:#ffffff;border-top:2px solid #e2e8f0;display:flex;justify-content:space-around;align-items:center;z-index:9990;box-shadow:0 -6px 20px rgba(15,23,42,.1);font-family:inherit;';

        const btnStyle = 'background:none;border:none;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10.5px;font-weight:800;color:#01579B;cursor:pointer;padding:6px 12px;';

        nav.innerHTML = `
            <button type="button" id="mNavHome" style="${btnStyle}">
                <span style="font-size:18px;">📊</span><span>Home</span>
            </button>
            <button type="button" id="mNavMail" style="${btnStyle}">
                <span style="font-size:18px;">✉️</span><span>Mail &amp; Minutes</span>
            </button>
            <button type="button" id="mNavMenu" style="${btnStyle}">
                <span style="font-size:18px;">☰</span><span>All Menus</span>
            </button>
        `;

        document.body.style.paddingBottom = '74px';
        document.body.appendChild(nav);

        document.getElementById('mNavHome').onclick = () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            const firstTab = document.querySelector('.sidebar-nav a, .nav-item');
            if (firstTab) firstTab.click();
        };

        document.getElementById('mNavMail').onclick = () => {
            const mailTab = document.querySelector('[data-tab*="mail"], [onclick*="mail"]');
            if (mailTab) mailTab.click();
        };

        document.getElementById('mNavMenu').onclick = () => {
            const toggle = document.querySelector('.mobile-menu-btn, .menu-toggle, #sidebarToggle, .hamburger');
            if (toggle) toggle.click();
            else sidebar.classList.toggle('open');
        };
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectMobileAppNav);
    } else {
        injectMobileAppNav();
    }
})();
