// ================================================================
// MAK DC INVESTMENT — EXECUTIVE LEGAL ALERTS (Manager & CEO)
// Inajipachika juu ya Overview ya Manager na CEO kuonyesha tahadhari za kisheria
// ================================================================
(function () {
    'use strict';

    const E = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const money = (v) => 'TSh ' + Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
    const dt = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const daysDiff = (d) => d ? Math.ceil((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000) : null;

    async function loadExecutiveLegalAlerts() {
        try {
            const [ov, vault, cases, debts] = await Promise.all([
                API.get('/contracts/overview').catch(() => null),
                API.getLegalVault().catch(() => []),
                API.getLegalCases().catch(() => []),
                API.getPostpaidDebts().catch(() => [])
            ]);

            const alerts = [];

            // 1. Leseni zilizokwisha au zinazoisha <= siku 30 (BRELA, TBS, NEMC, OSHA)
            const licenses = (vault || []).filter(x => x.kind === 'license');
            const expiredLic = licenses.filter(l => { const d = daysDiff(l.expiryDate); return d !== null && d < 0; });
            const expiringLic = licenses.filter(l => { const d = daysDiff(l.expiryDate); return d !== null && d >= 0 && d <= 30; });

            if (expiredLic.length) {
                alerts.push({
                    level: 'red',
                    icon: '🚨',
                    title: `${expiredLic.length} Regulatory License(s) EXPIRED`,
                    detail: expiredLic.map(l => `${l.authority}: ${l.title}`).join(' · ')
                });
            }
            if (expiringLic.length) {
                alerts.push({
                    level: 'orange',
                    icon: '⏰',
                    title: `${expiringLic.length} License(s) Expiring Within 30 Days`,
                    detail: expiringLic.map(l => `${l.authority} (${daysDiff(l.expiryDate)}d left)`).join(' · ')
                });
            }

            // 2. Kesi za Mahakamani / CMA zinazokuja ndani ya siku 14
            const upcomingCases = (cases || []).filter(c => {
                if (c.status === 'closed') return false;
                const d = daysDiff(c.nextHearingDate);
                return d !== null && d >= 0 && d <= 14;
            });
            if (upcomingCases.length) {
                alerts.push({
                    level: 'orange',
                    icon: '⚖️',
                    title: `${upcomingCases.length} Court / CMA Hearing(s) Within 14 Days`,
                    detail: upcomingCases.map(c => `${c.caseNumber} vs ${c.opposingParty} (${dt(c.nextHearingDate)})`).join(' · ')
                });
            }

            // 3. Madeni sugu ya Post-Paid (Overdue Orders)
            const overdueDebts = (debts || []).filter(d => d.debtStatus === 'overdue');
            if (overdueDebts.length) {
                const totalOwed = overdueDebts.reduce((s, d) => s + Number(d.balance || 0), 0);
                alerts.push({
                    level: 'red',
                    icon: '⚠️',
                    title: `${overdueDebts.length} Overdue Post-Paid Credit Account(s) — ${money(totalOwed)}`,
                    detail: overdueDebts.slice(0, 3).map(d => `${d.customerName} (${d.daysOverdue}d overdue)`).join(' · ')
                });
            }

            // 4. Mikataba inayokaribia kuisha <= siku 30
            const expiringContracts = ov?.expiring || [];
            if (expiringContracts.length) {
                alerts.push({
                    level: 'blue',
                    icon: '📑',
                    title: `${expiringContracts.length} Customer Contract(s) Expiring Soon`,
                    detail: expiringContracts.slice(0, 3).map(c => `${c.party} (${c.daysToExpiry}d left)`).join(' · ')
                });
            }

            renderAlertsBanner(alerts);
        } catch (_) {
            // Nyamaza kama mtumiaji hana ruhusa au mtandao umeyumba
        }
    }

    function renderAlertsBanner(alerts) {
        let host = document.getElementById('execLegalAlertsHost');
        if (!host) {
            const overviewTab = document.getElementById('tab-overview') || document.getElementById('tab1') || document.querySelector('.tab-content.active');
            if (!overviewTab) return;
            host = document.createElement('div');
            host.id = 'execLegalAlertsHost';
            host.style.marginBottom = '18px';
            overviewTab.prepend(host);
        }

        if (!alerts.length) {
            host.innerHTML = '';
            return;
        }

        const palette = {
            red:    { bg: '#fef2f2', border: '#fca5a5', accent: '#dc2626', text: '#991b1b' },
            orange: { bg: '#fffbeb', border: '#fcd34d', accent: '#d97706', text: '#92400e' },
            blue:   { bg: '#eff6ff', border: '#93c5fd', accent: '#2563eb', text: '#1e40af' }
        };

        host.innerHTML = `
            <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:16px 20px;box-shadow:0 4px 18px rgba(0,0,0,.05);">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                    <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;color:#0f172a;">
                        🛡️ Executive Legal &amp; Compliance Alerts (${alerts.length})
                    </div>
                    <button type="button" onclick="if(typeof switchTab==='function') switchTab('tab-contract-approvals')" style="border:none;background:#f1f5f9;color:#334155;padding:5px 12px;border-radius:8px;font-size:11.5px;font-weight:700;cursor:pointer;">
                        Open Legal Approvals →
                    </button>
                </div>
                <div style="display:grid;gap:8px;">
                    ${alerts.map(a => {
                        const p = palette[a.level] || palette.blue;
                        return `
                        <div style="background:${p.bg};border:1px solid ${p.border};border-left:4px solid ${p.accent};border-radius:10px;padding:10px 14px;display:flex;gap:10px;align-items:flex-start;">
                            <span style="font-size:16px;line-height:1.3;">${a.icon}</span>
                            <div style="flex:1;min-width:0;">
                                <div style="font-size:13px;font-weight:800;color:${p.text};">${E(a.title)}</div>
                                <div style="font-size:12px;color:#475569;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${E(a.detail)}</div>
                            </div>
                        </div>`;
                    }).join('')}
                </div>
            </div>`;
    }

    function boot() {
        setTimeout(loadExecutiveLegalAlerts, 800);
        setInterval(loadExecutiveLegalAlerts, 180000);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
