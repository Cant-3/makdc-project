// ================================================================
// MAK DC INVESTMENT — STANDARD LEGAL TEMPLATES VIEWER (Finance & Sales)
// Inaweka menu "📄 Legal Templates" na orodha ya sampuli za mikataba
// ================================================================
(function () {
    'use strict';

    const TAB_ID = 'tab-legal-templates';
    const CAT_LABELS = {
        'postpaid':   'Post-paid Credit Agreement',
        'cash-sale':  'Cash Supply Contract',
        'supplier':   'Supplier / Quarry Lease',
        'employment': 'Employment Contract',
        'notice':     'Demand / Legal Notice',
        'other':      'General Legal Form'
    };

    const $ = (id) => document.getElementById(id);
    const E = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const dt = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

    function dataUrlToBlob(dataUrl) {
        try {
            const [head, b64] = dataUrl.split(',');
            const mime = (head.match(/:(.*?);/) || [])[1] || 'application/octet-stream';
            const bin = atob(b64), arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            return URL.createObjectURL(new Blob([arr], { type: mime }));
        } catch (_) { return dataUrl; }
    }

    function inject() {
        if ($(TAB_ID)) return;

        // 1. Weka link kwenye sidebar-nav
        const nav = document.querySelector('.sidebar-nav');
        if (nav) {
            const a = document.createElement('a');
            a.href = '#';
            a.className = 'sidebar-nav-item';
            a.setAttribute('data-tooltip', 'Legal Templates');
            a.setAttribute('onclick', `if(typeof switchSidebarTab==='function'){switchSidebarTab('${TAB_ID}',event);}else if(typeof switchTab==='function'){switchTab('${TAB_ID}',event);} return false;`);
            a.innerHTML = `<span style="font-size:17px;">📄</span><span class="nav-text">Legal Templates</span>`;
            nav.appendChild(a);
        }

        // 2. Weka tab section ndani ya main content
        const host = $('tab-dashboard')?.parentElement || document.querySelector('.tab-content')?.parentElement || document.body;
        const sec = document.createElement('div');
        sec.id = TAB_ID;
        sec.className = 'tab-content';
        sec.innerHTML = `
            <div style="background:#fff;border-radius:16px;padding:24px;box-shadow:0 4px 18px rgba(0,0,0,.06);border:1px solid #e2e8f0;">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:18px;padding-bottom:14px;border-bottom:2px solid #f1f5f9;">
                    <div>
                        <h2 style="margin:0 0 4px;font-size:20px;color:#0f172a;">📄 Standard Legal Templates</h2>
                        <p style="margin:0;color:#64748b;font-size:13px;">Sampuli rasmi za mikataba zilizoidhinishwa na Mwanasheria wa kampuni — pakua na utumie kabla ya kuwasilisha mkataba.</p>
                    </div>
                    <button type="button" onclick="loadSharedLegalTemplates(true)" style="padding:9px 16px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;font-weight:700;font-size:12.5px;cursor:pointer;color:#334155;font-family:inherit;">🔄 Refresh</button>
                </div>
                <div id="sharedLegalTplContainer"><div style="text-align:center;padding:40px;color:#94a3b8;">⏳ Loading templates…</div></div>
            </div>`;
        host.appendChild(sec);
    }

    async function loadTemplates(notify) {
        const box = $('sharedLegalTplContainer');
        if (!box) return;
        try {
            const list = await API.getLegalTemplates() || [];
            if (!list.length) {
                box.innerHTML = `<div style="text-align:center;padding:50px 20px;color:#94a3b8;">
                    <div style="font-size:44px;margin-bottom:10px;">📭</div>
                    <div style="font-weight:700;color:#475569;">Hakuna sampuli (Templates) zilizopakiwa bado</div>
                    <div style="font-size:12.5px;margin-top:4px;">Mwanasheria akipakia sampuli rasmi zitaonekana hapa.</div>
                </div>`;
                return;
            }

            box.innerHTML = `
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;">
                    ${list.map(t => {
                        const url = dataUrlToBlob(t.fileData);
                        return `
                        <div style="border:1.5px solid #e2e8f0;border-left:4px solid #0f766e;border-radius:12px;padding:16px 18px;background:#fff;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                            <div>
                                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                                    <span style="font-size:10px;font-weight:800;padding:3px 9px;border-radius:99px;background:#dbeafe;color:#1d4ed8;text-transform:uppercase;">${E(CAT_LABELS[t.category] || t.category)}</span>
                                    <span style="font-size:11px;font-weight:800;color:#64748b;font-family:monospace;">${E(t.version || 'v1.0')}</span>
                                </div>
                                <div style="font-size:15px;font-weight:800;color:#0f172a;margin-bottom:4px;">${E(t.title)}</div>
                                ${t.description ? `<div style="font-size:12.5px;color:#475569;line-height:1.5;">${E(t.description)}</div>` : ''}
                            </div>
                            <div style="display:flex;justify-content:space-between;align-items:center;padding-top:10px;border-top:1px solid #f1f5f9;">
                                <span style="font-size:11px;color:#94a3b8;">Updated ${dt(t.updatedAt)}</span>
                                <a href="${E(url)}" download="${E(t.fileName)}" style="padding:7px 14px;background:linear-gradient(135deg,#0f766e,#134e4a);color:#fff;border-radius:8px;text-decoration:none;font-size:12px;font-weight:700;">⬇ Download</a>
                            </div>
                        </div>`;
                    }).join('')}
                </div>`;
            if (notify && typeof showToast === 'function') showToast('Templates refreshed', 'info');
        } catch (err) {
            box.innerHTML = `<div style="text-align:center;padding:40px;color:#dc2626;">⚠ ${E(err.message)}</div>`;
        }
    }

    function hookTabSwitches() {
        ['switchTab', 'switchSidebarTab'].forEach(fnName => {
            const orig = window[fnName];
            if (typeof orig === 'function' && !orig.__tplHooked) {
                const wrapped = function (tabId) {
                    const res = orig.apply(this, arguments);
                    if (tabId === TAB_ID) loadTemplates(false);
                    return res;
                };
                wrapped.__tplHooked = true;
                window[fnName] = wrapped;
            }
        });
    }

    window.loadSharedLegalTemplates = loadTemplates;

    function boot() {
        inject();
        hookTabSwitches();
        loadTemplates(false);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
