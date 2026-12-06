// ================================================================
// MAK DC — UKAGUZI WA MFUMO WA EMAIL (Resend)
//
// Matumizi (kutoka folda ya backend, mfano weka faili hili kwenye scripts/):
//   node scripts/check-email.js                 -> ripoti ya wapokeaji + hali ya domain
//   node scripts/check-email.js me@gmail.com    -> pia inatuma email ya jaribio
// ================================================================
try { require('dotenv').config(); } catch (_) { /* dotenv haipo, tumia env ya mfumo */ }

const svc = require('../services/email.service');

(async () => {
    const report = await svc.emailHealth();

    console.log('\n=== RESEND ===');
    console.log('RESEND_API_KEY:', report.apiKeyPresent ? '✅ ipo' : '❌ HAIPO');
    if (Array.isArray(report.domains)) {
        if (!report.domains.length) console.log('Domains: ❌ hakuna domain kwenye akaunti ya Resend');
        report.domains.forEach(d => console.log(`Domain ${d.name}: ${d.status === 'verified' ? '✅' : '❌'} ${d.status}`));
    } else if (report.domains) {
        console.log('Domains: ⚠️ imeshindwa kusoma →', report.domains.error || report.domains);
    }

    console.log('\n=== WAPOKEAJI WA ALERTS ===');
    for (const [key, info] of Object.entries(report.recipients)) {
        const status = info.count ? '✅' : '❌';
        console.log(`${status} ${key.padEnd(18)} ${String(info.count).padStart(2)} mpokeaji`
            + (info.rolesConfigured ? `  (role za DB: ${info.rolesConfigured})` : '  (.env tu)'));
        info.list.forEach(address => console.log(`      - ${address}`));
    }

    const to = process.argv[2];
    if (to) {
        console.log(`\nNatuma email ya jaribio kwa ${to} ...`);
        const result = await svc.sendTestEmail(to);
        console.log(result?.ok ? `✅ Imetumwa (id: ${result.id})` : '❌ Imeshindwa:', result?.ok ? '' : result?.error);
    }
    process.exit(0);
})().catch(err => { console.error('FAIL', err); process.exit(1); });