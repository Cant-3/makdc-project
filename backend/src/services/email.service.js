// ================================================================
// MAK DC INVESTMENT — EMAIL SERVICE
// ================================================================
const { Resend } = require('resend');

// Client huundwa wakati wa kutuma (lazy). Kama RESEND_API_KEY haipo, seva haianguki
// wakati wa kuanza; kila email inaandika kosa lililo wazi badala yake.
let _resend = null;
function getResend() {
    if (_resend) return _resend;
    if (!process.env.RESEND_API_KEY) return null;
    _resend = new Resend(process.env.RESEND_API_KEY);
    return _resend;
}

const SITE = 'https://makdcinvestments.co.tz';
const PORTAL_URL = `${SITE}/customer-portal.html`;
const STAFF_URL = `${SITE}/staff-login.html`;
const LOGO_URL = `${SITE}/makdc-logo.jpg`;

const FROM_CUSTOMER = 'MAK DC Investment <no-reply@makdcinvestments.co.tz>';
const FROM_SYSTEM = 'MAK DC System <orders@makdcinvestments.co.tz>';
const FROM_EXECUTIVE = 'MAK DC Executive <orders@makdcinvestments.co.tz>';

const THEMES = {
    company: { header: '#01579B', accent: '#FFC107', button: '#01579B', buttonText: '#ffffff' },
    executive: { header: '#10220f', accent: '#FFC107', button: '#10220f', buttonText: '#FFC107' }
};
const TONES = {
    info: { bg: '#e8f4fd', border: '#0288D1', text: '#01579B' },
    success: { bg: '#ecfdf3', border: '#16a34a', text: '#166534' },
    warning: { bg: '#fff8e1', border: '#f59e0b', text: '#92400e' },
    danger: { bg: '#fef2f2', border: '#dc2626', text: '#991b1b' }
};
const FONT = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

// ================================================================
// WASAIDIZI
// ================================================================
const esc = value => String(value ?? '').replace(/[&<>"']/g,
    ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const money = value => `TSh ${Number(value || 0).toLocaleString('en-US')}`;
const dateText = value => value
    ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Dar_es_Salaam' })
    : '';
const isSelfPickup = o => ['Self Pickup', 'self-pickup', 'SelfPickup'].includes(o.deliveryType);
const isCompanyDelivery = o => ['Company Delivery', 'company'].includes(o.deliveryType);
const agreedFee = o => o.transportFeeStatus === 'agreed' ? Number(o.transportFee || 0) : 0;
const orderTotal = o => Number(o.totalAmount || 0) + agreedFee(o);

// ================================================================
// WAPOKEAJI WA ALERTS
// Kila alert ina "ufunguo" wa idara (mf. 'SALES_EMAIL'). Wapokeaji ni mchanganyiko wa:
//   1. Anwani kwenye .env (zaidi ya moja zinaruhusiwa, zitenganishwe kwa koma): SALES_EMAIL=a@x.com,b@x.com
//   2. Watumiaji Active wa database wenye role iliyoorodheshwa kwenye NOTIFY_ROLES_<UFUNGUO>
//      mf. NOTIFY_ROLES_SALES_EMAIL=Sales,Sales Officer   (majina ya role lazima yalingane kabisa)
// Kama NOTIFY_ROLES_* haijawekwa, mfumo unatumia .env tu (tabia ya zamani).
// ================================================================
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const splitList = v => (Array.isArray(v) ? v : String(v || '').split(/[,;\s]+/))
    .map(s => String(s || '').trim()).filter(Boolean);
const uniqueEmails = list => {
    const seen = new Set();
    return (list || []).filter(address => {
        const key = String(address || '').trim().toLowerCase();
        if (!EMAIL_RE.test(key) || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
};

let _prisma;
function getPrisma() {
    if (_prisma === undefined) {
        try {
            const { PrismaClient } = require('@prisma/client');
            _prisma = new PrismaClient();
        } catch (err) {
            console.warn('⚠️ Prisma haipatikani kwenye email_service, nitatumia .env pekee:', err.message);
            _prisma = null;
        }
    }
    return _prisma;
}

const ROLE_CACHE_MS = 60 * 1000;
let activeUsersCache = { at: 0, users: [] };

async function activeUsers() {
    if (Date.now() - activeUsersCache.at < ROLE_CACHE_MS) return activeUsersCache.users;
    const prisma = getPrisma();
    if (!prisma) return [];
    const users = await prisma.user.findMany({ select: { email: true, role: true, status: true } });
    activeUsersCache = {
        at: Date.now(),
        users: users.filter(u => u.email && String(u.status || '').toLowerCase() === 'active')
    };
    return activeUsersCache.users;
}

async function emailsFromRoles(envKey) {
    const configured = String(process.env[`NOTIFY_ROLES_${envKey}`] || '')
        .split(',').map(r => r.trim().toLowerCase()).filter(Boolean);
    if (!configured.length) return [];
    const users = await activeUsers();
    return users.filter(u => configured.includes(String(u.role || '').toLowerCase())).map(u => u.email);
}

async function recipients(envKey) {
    const fromEnv = splitList(process.env[envKey]);
    let fromRoles = [];
    try { fromRoles = await emailsFromRoles(envKey); }
    catch (err) { console.error(`❌ Imeshindwa kusoma wapokeaji wa ${envKey} kutoka database:`, err.message); }
    return uniqueEmails([...fromEnv, ...fromRoles]);
}

// dest('SALES_EMAIL')                    -> wapokeaji wa Mauzo
// destFirst('QA_EMAIL','MANAGER_EMAIL')  -> wa kwanza wenye wapokeaji (fallback)
// destAll('CEO_EMAIL','PRODUCTION_EMAIL')-> wote kwa pamoja (kwa CC)
const dest = envKey => recipients(envKey);
const destFirst = async (...keys) => {
    for (const key of keys) {
        const list = await recipients(key);
        if (list.length) return list;
    }
    return [];
};
const destAll = async (...keys) => uniqueEmails((await Promise.all(keys.map(recipients))).flat());

// ================================================================
// KUTUMA (Resend huweka kikomo cha maombi kwa sekunde, hivyo barua zinatumwa moja moja)
// Makosa ya muda mfupi (429 / 5xx / mtandao) yanarudiwa mara 3 kabla ya kukata tamaa.
// ================================================================
const MAX_ATTEMPTS = 3;
const RETRYABLE_NAMES = new Set(['rate_limit_exceeded', 'application_error', 'internal_server_error']);
const isRetryable = e => !!e && (e.statusCode === 429 || e.statusCode >= 500 || RETRYABLE_NAMES.has(e.name));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

let queue = Promise.resolve();

function send(label, message) {
    const job = queue.then(async () => {
        const client = getResend();
        if (!client) {
            console.error(`❌ Email haikutumwa (${label}): RESEND_API_KEY haipo kwenye .env`);
            return { ok: false, error: 'RESEND_API_KEY missing' };
        }
        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                const { data, error } = await client.emails.send(message);
                if (!error) {
                    console.log(`✅ Email imetumwa (${label}):`, data?.id);
                    return { ok: true, id: data?.id };
                }
                if (isRetryable(error) && attempt < MAX_ATTEMPTS) {
                    console.warn(`⚠️ Email (${label}) jaribio ${attempt} limeshindwa (${error.name || error.statusCode}), narudia...`);
                    await sleep(1500 * attempt);
                    continue;
                }
                console.error(`❌ Email Error (${label}):`, error);
                return { ok: false, error };
            } catch (err) {
                if (attempt < MAX_ATTEMPTS) {
                    console.warn(`⚠️ Kosa la mtandao (${label}) jaribio ${attempt}: ${err.message}. Narudia...`);
                    await sleep(1500 * attempt);
                    continue;
                }
                console.error(`❌ Kosa la mfumo (${label}):`, err.message);
                return { ok: false, error: err.message };
            }
        }
    });
    queue = job.then(() => sleep(600));
    return job;
}

// ================================================================
// VIPANDE VYA MUONEKANO
// ================================================================
const paragraph = html => `<p style="margin:0 0 16px;color:#475569;font-size:15px;line-height:1.7;">${html}</p>`;

const heading = text => `<h2 style="margin:28px 0 10px;color:#0f172a;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;">${text}</h2>`;

function notice(tone, title, html) {
    const t = TONES[tone];
    return `<div style="margin:20px 0;padding:16px 18px;background:${t.bg};border-left:4px solid ${t.border};border-radius:10px;">
        <p style="margin:0 0 4px;color:${t.text};font-size:14px;font-weight:700;">${title}</p>
        <p style="margin:0;color:#334155;font-size:14px;line-height:1.6;">${html}</p>
    </div>`;
}

function highlight(label, value, caption = '') {
    return `<div style="margin:22px 0;padding:20px;text-align:center;background:#f8fafc;border:1px dashed #94a3b8;border-radius:12px;">
        <p style="margin:0 0 6px;color:#64748b;font-size:11px;letter-spacing:2px;text-transform:uppercase;font-weight:700;">${label}</p>
        <p style="margin:0;color:#0f172a;font-size:26px;font-weight:800;letter-spacing:1px;">${value}</p>
        ${caption ? `<p style="margin:8px 0 0;color:#64748b;font-size:13px;">${caption}</p>` : ''}
    </div>`;
}

// rows: [lebo, thamani]
function details(rows) {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:8px 0;">
        ${rows.filter(Boolean).map(([label, value]) => `<tr>
            <td style="padding:10px 12px 10px 0;border-bottom:1px solid #eef2f7;color:#64748b;font-size:14px;vertical-align:top;">${label}</td>
            <td style="padding:10px 0;border-bottom:1px solid #eef2f7;color:#0f172a;font-size:14px;font-weight:600;text-align:right;">${value}</td>
        </tr>`).join('')}
    </table>`;
}

function itemsTable(items = []) {
    if (!items.length) return '';
    const th = 'padding:10px 8px;color:#64748b;font-size:11px;letter-spacing:1px;text-transform:uppercase;border-bottom:2px solid #e2e8f0;';
    const td = 'padding:12px 8px;border-bottom:1px solid #eef2f7;color:#1e293b;font-size:14px;';
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:8px 0;">
        <tr><th align="left" style="${th}">Bidhaa</th><th align="center" style="${th}">Idadi</th><th align="right" style="${th}">Kiasi</th></tr>
        ${items.map(item => {
            const quantity = Number(item.quantity || 0);
            const unit = Number(item.unitPrice ?? item.estimated_price ?? item.estimatedPrice ?? 0);
            const subtotal = Number(item.subtotal || unit * quantity);
            return `<tr>
                <td style="${td}">${esc(item.productName || item.item_name || item.itemName || item.name || 'Item')}</td>
                <td align="center" style="${td}">${quantity.toLocaleString('en-US')}</td>
                <td align="right" style="${td}font-weight:700;white-space:nowrap;">${money(subtotal)}</td>
            </tr>`;
        }).join('')}
    </table>`;
}

// Hatua za order (current: 0-3; kila kilicho kabla kimekamilika)
function progress(order, current) {
    const steps = ['Imepokelewa', 'Mapitio', 'Malipo', isSelfPickup(order) ? 'Kuchukua' : 'Usafirishaji'];
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0;table-layout:fixed;">
        <tr>${steps.map((step, i) => {
            const done = i <= current;
            return `<td align="center" style="padding:0 3px;vertical-align:top;">
                <div style="height:5px;border-radius:5px;background:${done ? '#16a34a' : '#e2e8f0'};"></div>
                <p style="margin:7px 0 0;font-size:11px;font-weight:${i === current ? 800 : 600};color:${done ? '#166534' : '#94a3b8'};">${step}</p>
            </td>`;
        }).join('')}</tr>
    </table>`;
}

function layout({ theme = 'company', preheader, badge, badgeColor, title, body, action }) {
    const t = THEMES[theme];
    return `<!DOCTYPE html>
<html lang="sw">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#eef2f6;font-family:${FONT};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader || title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f6;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;font-family:${FONT};">
    <tr><td align="center" style="background:${t.header};padding:26px 20px 22px;">
        <div style="display:inline-block;background:#ffffff;border-radius:12px;padding:9px 14px;">
            <img src="${LOGO_URL}" alt="MAK DC Investment" width="130" style="display:block;width:130px;height:auto;">
        </div>
        <p style="margin:14px 0 0;color:#ffffff;font-size:15px;font-weight:800;letter-spacing:1px;">MAK DC INVESTMENT COMPANY LIMITED</p>
        ${theme === 'executive' ? `<p style="margin:5px 0 0;color:${t.accent};font-size:11px;letter-spacing:3px;">EXECUTIVE OFFICE</p>` : ''}
    </td></tr>
    <tr><td style="height:4px;background:${t.accent};font-size:0;line-height:0;">&nbsp;</td></tr>
    <tr><td style="padding:30px 26px 34px;">
        ${badge ? `<span style="display:inline-block;background:${badgeColor || t.header};color:#ffffff;border-radius:20px;padding:6px 13px;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;">${esc(badge)}</span>` : ''}
        <h1 style="margin:14px 0 14px;color:#0f172a;font-size:23px;line-height:1.35;">${esc(title)}</h1>
        ${body}
        ${action ? `<div style="text-align:center;margin-top:30px;">
            <a href="${action.url}" style="display:inline-block;background:${t.button};color:${t.buttonText};text-decoration:none;border-radius:30px;padding:14px 34px;font-size:15px;font-weight:700;">${esc(action.text)}</a>
        </div>` : ''}
    </td></tr>
    <tr><td align="center" style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:22px 20px;color:#64748b;font-size:12px;line-height:1.7;">
        <p style="margin:0 0 8px;color:#0f172a;font-weight:700;">Huduma Bora ndiyo Kipaumbele chetu.</p>
        <p style="margin:0;">Simu: +255 796 220 796 / +255 796 220 795</p>
        <p style="margin:0;"><a href="mailto:ceo@makdcic.co.tz" style="color:#01579B;">ceo@makdcic.co.tz</a> · <a href="${SITE}/" style="color:#01579B;">makdcinvestments.co.tz</a></p>
        <p style="margin:8px 0 0;">Ofisi ya Mtendaji Mkuu, MAK DC Investment Co. LTD,<br>2 Barabara ya Mahakama 3-Ngiu, 59501 IWAWA, MAKETE, S.L.P 88, MAKETE.</p>
    </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

// ================================================================
// JUMBE ZA MTEJA
// ================================================================
function productionNotice(order) {
    const items = (order.items || []).filter(i => Number(i.productionQty) > 0);
    if (!items.length) return '';
    const list = items.map(i => `${esc(i.productName)}: <b>${Number(i.productionQty).toLocaleString('en-US')}</b>`).join('<br>');
    return notice('warning', '⏳ Baadhi ya bidhaa zinaandaliwa',
        `Zitakuwa tayari ndani ya <b>siku 10 au chini ya hapo</b> tangu tarehe ya order${order.createdAt ? ` (${dateText(order.createdAt)})` : ''}.<br>${list}`);
}

function transportNotice(order) {
    if (isSelfPickup(order))
        return notice('info', '🚗 Unachukua mwenyewe', 'Umechagua <b>Self Pickup</b>, hivyo hakuna gharama wala hatua ya usafirishaji.');
    if (!isCompanyDelivery(order)) return '';
    if (order.transportFeeStatus === 'agreed')
        return notice('success', '🚚 Gharama ya usafiri imekubaliwa', `<b>${money(order.transportFee)}</b>`);
    const last = (order.transportNegotiations || [])[0];
    if (order.transportFeeStatus === 'negotiation-requested' && last)
        return notice('warning', '🚚 Offer yako ya usafiri imepokelewa', `Umependekeza <b>${money(last.amount)}</b>. Timu ya Mauzo itakujibu.`);
    return notice('warning', '🚚 Gharama ya usafiri', 'Bado haijakubaliwa. Utaweza kuiona na kujibu kupitia ukurasa wa kufuatilia order.');
}

function totals(order) {
    const company = isCompanyDelivery(order);
    return details([
        ['Bidhaa', money(order.totalAmount)],
        company && ['Usafiri', order.transportFeeStatus === 'agreed' ? money(order.transportFee) : 'Bado haijakubaliwa'],
        [order.transportFeeStatus === 'agreed' || !company ? '<b style="color:#0f172a;">JUMLA KUU</b>' : '<b style="color:#0f172a;">JUMLA (bila usafiri)</b>',
            `<span style="font-size:19px;font-weight:800;color:#01579B;">${money(orderTotal(order))}</span>`]
    ]);
}

function paymentDetails(order) {
    if (order.paymentType === 'postpaid') {
        return notice('info', 'Malipo baada ya huduma (Postpaid)',
            order.paymentInstructions ? esc(order.paymentInstructions) : 'Order yako imeidhinishwa kulipiwa baadaye.');
    }
    const a = order.paymentAccount || {};
    return highlight('Kiasi cha kulipa', money(orderTotal(order)),
        order.paymentDeadline ? `Lipa kabla ya <b>${dateText(order.paymentDeadline)}</b>` : '')
        + details([
            a.name && ['Akaunti', esc(a.name)],
            a.accountName && ['Jina la akaunti', esc(a.accountName)],
            a.accountNumber && ['Namba ya akaunti', esc(a.accountNumber)],
            a.branch && ['Tawi', esc(a.branch)],
            ['Kumbukumbu ya malipo', esc(order.orderId)]
        ])
        + (order.paymentInstructions || a.instructions
            ? notice('info', 'Maelekezo', esc(order.paymentInstructions || a.instructions)) : '');
}

// Kila tukio: mada, alama, kichwa, hatua (0-3) na maudhui
const CUSTOMER_MESSAGES = {
    received: o => ({
        subject: `Tumepokea order yako ${o.orderId}`,
        badge: 'Imepokelewa', color: '#0288D1', step: 0,
        title: 'Asante, order yako imepokelewa',
        body: paragraph('Tumepokea order yako. Timu ya Mauzo itaikagua na utapata taarifa kwa kila hatua.')
            + productionNotice(o) + transportNotice(o)
    }),
    'transport-offer': (o, x) => ({
        subject: `Bei ya usafiri kwa order ${o.orderId}`,
        badge: 'Jibu linahitajika', color: '#d97706', step: 1,
        title: 'Tumekutumia bei ya usafiri',
        body: highlight('Gharama ya usafiri inayopendekezwa', money(x.amount))
            + (x.note ? notice('info', 'Maelezo kutoka Mauzo', esc(x.note)) : '')
            + paragraph('Fungua ukurasa wa kufuatilia order ili <b>ukubali</b> au upendekeze bei nyingine. Order itaendelea baada ya kukubaliana. Kama tayari mmekubaliana, utapokea uthibitisho.'),
        action: 'Jibu Bei ya Usafiri'
    }),
    'transport-agreed': o => ({
        subject: `Usafiri umekubaliwa — order ${o.orderId}`,
        badge: 'Usafiri umekubaliwa', color: '#16a34a', step: 1,
        title: 'Gharama ya usafiri imekubaliwa',
        body: highlight('Usafiri', money(o.transportFee))
            + paragraph('Order yako sasa inaweza kuendelea kwenye hatua ya malipo.')
    }),
    'transport-rejected': () => ({
        subject: 'Majibu ya offer yako ya usafiri',
        badge: 'Offer haijakubaliwa', color: '#dc2626', step: 1,
        title: 'Offer yako ya usafiri haijakubaliwa',
        body: paragraph('Unaweza kutuma bei nyingine kupitia ukurasa wa kufuatilia order, au usubiri Timu ya Mauzo ikupendekezee bei.'),
        action: 'Tuma Offer Nyingine'
    }),
    updated: () => ({
        subject: 'Order yako imesasishwa',
        badge: 'Imesasishwa', color: '#0288D1', step: 1,
        title: 'Order yako imefanyiwa marekebisho',
        body: paragraph('Timu ya Mauzo imesasisha order yako. Tafadhali hakiki bidhaa na kiasi hapa chini. Kama kuna tofauti, wasiliana nasi.')
    }),
    reviewed: () => ({
        subject: 'Order yako imekaguliwa',
        badge: 'Mapitio yamekamilika', color: '#0288D1', step: 1,
        title: 'Order yako imetumwa Idara ya Fedha',
        body: paragraph('Mapitio ya Mauzo yamekamilika. Idara ya Fedha itashughulikia hatua ya malipo. Subiri maelekezo ya malipo.')
    }),
    'payment-setup': o => ({
        subject: `Maelekezo ya malipo — order ${o.orderId}`,
        badge: 'Malipo', color: '#d97706', step: 1,
        title: 'Maelekezo ya malipo ya order yako',
        body: paymentDetails(o)
    }),
    paid: o => ({
        subject: `Malipo yamethibitishwa — risiti ${o.receiptNumber || o.orderId}`,
        badge: 'Malipo yamepokelewa', color: '#16a34a', step: 2,
        title: 'Malipo yako yamethibitishwa',
        body: highlight('Namba ya risiti', esc(o.receiptNumber || '—'), dateText(o.paymentVerifiedAt))
            + productionNotice(o)
            + (isSelfPickup(o)
                ? notice('success', '✓ Taratibu zimekamilika', `Utachukua mzigo mwenyewe. ${o.hasProductionItems ? 'Wasiliana nasi kuthibitisha kuwa uko tayari kabla ya kuja.' : 'Wasiliana nasi kupanga muda wa kuchukua.'} Njoo na namba ya order na risiti.`)
                : notice('info', '🚚 Hatua inayofuata', 'Tutakujulisha kuhusu usafirishaji baada ya taratibu za ndani kukamilika.'))
    }),
    approved: () => ({
        subject: 'Order yako imeidhinishwa kusafirishwa',
        badge: 'Imeidhinishwa', color: '#16a34a', step: 2,
        title: 'Mzigo wako unaandaliwa kusafirishwa',
        body: paragraph('Order yako imeidhinishwa. Timu ya usafirishaji itawasiliana nawe kupanga siku na eneo la kupokea.')
    }),
    delivered: o => ({
        subject: `Mzigo wako umefikishwa — order ${o.orderId}`,
        badge: 'Umefikishwa', color: '#16a34a', step: 3,
        title: 'Mzigo wako umefikishwa',
        body: details([
                o.deliveryAddress && ['Eneo', esc(o.deliveryAddress)],
                o.deliveryInfo && ['Taarifa za usafiri', esc(o.deliveryInfo)],
                o.deliveredAt && ['Tarehe', dateText(o.deliveredAt)]
            ])
            + notice('warning', 'Tafadhali thibitisha', 'Ukishapokea mzigo, thibitisha kupitia ukurasa wa kufuatilia order. Kama hujaupokea, wasiliana nasi mara moja.'),
        action: 'Thibitisha Kupokea'
    }),
    completed: () => ({
        subject: 'Asante — order yako imekamilika',
        badge: 'Imekamilika', color: '#16a34a', step: 3,
        title: 'Asante kwa kufanya kazi nasi',
        body: paragraph('Umethibitisha kupokea mzigo na order yako imekamilika. Karibu tena.')
    }),
    rejected: (o, x) => ({
        subject: `Taarifa kuhusu order ${o.orderId}`,
        badge: 'Haikukubaliwa', color: '#dc2626', step: null,
        title: 'Order yako haikuweza kuendelea',
        body: paragraph('Tunasikitika kukujulisha kuwa order yako imekataliwa.')
            + (x.reason ? notice('danger', 'Sababu', esc(x.reason)) : '')
            + paragraph('Kwa maelezo zaidi au kuweka order mpya, wasiliana nasi.'),
        action: 'Fungua Customer Portal'
    })
};

function buildCustomerEmail(order, event, extra = {}) {
    const build = CUSTOMER_MESSAGES[event];
    if (!build) throw new Error(`Aina ya ujumbe haijulikani: ${event}`);
    const m = build(order, extra);
    const body = paragraph(`Ndugu <b>${esc(order.customerName || 'Mteja')}</b>,`)
        + (m.step === null ? '' : progress(order, m.step))
        + m.body
        + highlight('Tracking ID', esc(order.orderId), 'Tumia namba hii pamoja na namba yako ya simu kufuatilia order.')
        + heading('Muhtasari wa Order')
        + itemsTable(order.items)
        + totals(order);
    return {
        subject: m.subject,
        html: layout({
            preheader: `${m.title} · ${order.orderId}`,
            badge: m.badge, badgeColor: m.color, title: m.title, body,
            action: { url: PORTAL_URL, text: m.action || 'Fuatilia Order Yako' }
        })
    };
}

async function sendCustomerUpdate(order, event, extra) {
    const address = String(order?.email || '').trim();
    if (!address) return;
    if (!EMAIL_RE.test(address)) {
        console.warn(`⚠️ Email ya mteja si sahihi ("${address}") — haijatumwa (${event}, ${order?.orderId || '-'})`);
        return;
    }
    try {
        const { subject, html } = buildCustomerEmail(order, event, extra);
        await send(`Mteja: ${event}`, { from: FROM_CUSTOMER, to: [address], subject, html });
    } catch (err) {
        console.error(`❌ Imeshindwa kuandaa email ya mteja (${event}):`, err.message);
    }
}

const sendCustomerReceipt = order => sendCustomerUpdate(order, 'received');

// ================================================================
// JUMBE ZA WAFANYAKAZI
// ================================================================
async function sendWorkflowEmail({ to, cc, subject, title, message, order = {}, actionUrl, actionText, badgeColor, theme }) {
    try {
        // `to` na `cc` zinaweza kuwa string, orodha ya koma, array, au Promise (kutoka dest())
        const toList = uniqueEmails(splitList(await to));
        if (!toList.length) {
            console.warn(`⚠️ Hakuna mpokeaji halali kwa ajili ya: ${title}. Haijatumwa. (Angalia .env au NOTIFY_ROLES_*)`);
            return;
        }
        const ccRaw = cc === undefined ? await recipients('CEO_EMAIL') : splitList(await cc);
        const toKeys = new Set(toList.map(a => a.toLowerCase()));
        const copies = uniqueEmails(ccRaw).filter(a => !toKeys.has(a.toLowerCase()));
        const company = order.deliveryType && isCompanyDelivery(order);

        const body = paragraph(`Kwa heshima, <b>${esc(title)}</b>,`)
            + paragraph(esc(message))
            + details([
                ['Namba ya kumbukumbu', esc(order.orderId)],
                order.customerName && ['Mhusika', esc(order.customerName)],
                order.phone && ['Simu', esc(order.phone)],
                order.deliveryType && ['Delivery', esc(order.deliveryType)],
                company && ['Usafiri', order.transportFeeStatus === 'agreed' ? money(order.transportFee) : 'Bado haujakubaliwa'],
                order.hasProductionItems && ['Uzalishaji', '⏳ Ina bidhaa za kuandaliwa (siku 10 au chini)'],
                Number(order.totalAmount) > 0 && ['Jumla', money(orderTotal(order))]
            ])
            + (order.items?.length ? heading('Bidhaa') + itemsTable(order.items) : '');

        await send(`${title} · ${order.orderId}`, {
            from: theme === 'executive' ? FROM_EXECUTIVE : FROM_SYSTEM,
            to: toList,
            ...(copies.length && { cc: copies }),
            subject,
            html: layout({
                theme, preheader: message, badge: title, badgeColor,
                title: subject.replace(/^[^\p{L}\p{N}]+/u, ''), body,
                action: { url: actionUrl, text: actionText }
            })
        });
    } catch (err) {
        console.error(`❌ Imeshindwa kuandaa email ya wafanyakazi (${title}):`, err.message);
    }
}

// Njia fupi kwa jumbe za ndani
const staff = (to, title, badgeColor, subject, message, order, actionText, extra = {}) =>
    sendWorkflowEmail({ to, title, badgeColor, subject, message, order, actionText, actionUrl: STAFF_URL, ...extra });

const sendCEOAlert = order => staff(dest('CEO_EMAIL'), 'Mkurugenzi Mkuu (CEO)', '#b45309',
    `👑 Oda mpya #${order.orderId} imeingia`,
    'Kuna oda mpya imeingia kupitia mfumo. Huu ni muhtasari kwa ajili ya uangalizi wako.',
    order, 'Fungua Dashboard ya CEO', { theme: 'executive', actionUrl: `${SITE}/super-admin-dashboard.html` });

const sendSalesNewOrder = order => staff(dest('SALES_EMAIL'), 'Mkuu wa Kitengo cha Mauzo', '#d97706',
    `🔔 Oda mpya: ${order.orderId}`,
    isCompanyDelivery(order) && order.transportFeeStatus !== 'agreed'
        ? 'Kuna oda mpya. Kagua taarifa za mteja na bidhaa, mkubaliane gharama ya usafiri, kisha uiwasilishe Idara ya Fedha.'
        : 'Kuna oda mpya. Kagua taarifa za mteja na bidhaa, kisha uiwasilishe Idara ya Fedha.',
    order, 'Fungua Dashboard ya Mauzo');

const sendFinanceNewOrder = order => staff(dest('FINANCE_EMAIL'), 'Mkuu wa Idara ya Fedha', '#dc2626',
    `💰 Oda imewasilishwa kwa Fedha: ${order.orderId}`,
    'Oda hii imekaguliwa na timu ya Mauzo. Kagua malipo na uthibitishe ili iende kwa Meneja Uendeshaji.',
    order, 'Fungua Dashboard ya Fedha');

const sendPostpaidOrderReleased = order => staff(dest('SALES_EMAIL'), 'Mkuu wa Kitengo cha Mauzo', '#15803d',
    `✅ Order ya postpaid imeachiliwa: ${order.orderId}`,
    'Mkataba wa order hii umepitiwa na kuidhinishwa na Mwanasheria, Meneja na CEO. Finance imeachia order; unaweza kuendelea na hatua za mauzo.',
    order, 'Fungua Dashboard ya Mauzo');

const sendManagerApproval = order => staff(dest('MANAGER_EMAIL'), 'Meneja Uendeshaji', '#7c3aed',
    `📝 Oda inahitaji idhini: ${order.orderId}`,
    'Malipo ya oda hii yamethibitishwa na Idara ya Fedha. Pitia taarifa na utoe idhini ili iende kwa CEO.',
    order, 'Fungua Dashboard ya Meneja');

const sendCEOApproval = order => staff(dest('CEO_EMAIL'), 'Mkurugenzi Mkuu (CEO)', '#b45309',
    `👑 Idhini ya mwisho: Oda ${order.orderId}`,
    'Meneja Uendeshaji ameidhinisha oda hii. Inasubiri idhini yako ya mwisho.',
    order, 'Fungua Dashboard ya CEO', { theme: 'executive' });

const sendOrderApprovedForDelivery = order => {
    const pickup = isSelfPickup(order);
    return staff(dest('SALES_EMAIL'), pickup ? 'Timu ya Mauzo' : 'Timu ya Usafirishaji', '#0288D1',
        pickup ? `✅ Oda imeidhinishwa (Self Pickup): ${order.orderId}` : `📦 Oda tayari kusafirishwa: ${order.orderId}`,
        pickup
            ? 'CEO ameidhinisha oda hii. Mteja atachukua mwenyewe, hakuna delivery ya kuseti.'
            : 'CEO ameidhinisha oda hii. Wasiliana na mteja kwa maelekezo ya usafirishaji.',
        order, 'Fungua Dashboard ya Mauzo');
};

const sendOrderPaidAlert = order => staff(dest('SALES_EMAIL'), 'Timu ya Mauzo', '#16a34a',
    `✅ Malipo yamekamilika: Oda ${order.orderId}`,
    isSelfPickup(order)
        ? 'Malipo ya oda hii yamekamilika. Mteja atachukua mzigo mwenyewe.'
        : 'Malipo ya oda hii yamekamilika. Subiri idhini kabla ya kupanga usafirishaji na mteja.',
    order, 'Fungua Dashboard ya Mauzo');

// ---------------- MANUNUZI ----------------
const requestNo = p => p.requestNumber || p.request_number;
const asRequest = p => ({
    orderId: requestNo(p),
    customerName: p.requestedBy || p.requested_by,
    totalAmount: p.totalAmount || p.total_amount || 0,
    items: p.items || []
});

const sendProcurementNewRequest = p => staff(dest('PROCUREMENT_EMAIL'), 'Afisa Manunuzi', '#d97706',
    `📥 Ombi jipya la ununuzi: ${requestNo(p)}`,
    `Kuna ombi jipya la ununuzi kutoka idara ya ${p.department}. Lipitie na ulipeleke kwa Meneja kwa idhini.`,
    asRequest(p), 'Fungua Dashboard ya Manunuzi');

const sendProcurementToManager = p => staff(dest('MANAGER_EMAIL'), 'Meneja Uendeshaji', '#2563eb',
    `📝 Idhini ya ombi la ununuzi: ${requestNo(p)}`,
    `Ombi la ununuzi kutoka idara ya ${p.department} limekaguliwa na Manunuzi. Lipitie na utoe idhini ili liende kwa CEO.`,
    asRequest(p), 'Fungua Dashboard ya Meneja');

const sendProcurementToCEO = p => staff(dest('CEO_EMAIL'), 'Mkurugenzi Mkuu (CEO)', '#b45309',
    `👑 Idhini ya mwisho: Ombi la ununuzi ${requestNo(p)}`,
    `Meneja Uendeshaji amethibitisha ombi la ununuzi kutoka idara ya ${p.department}. Toa idhini ya mwisho ili manunuzi yaanze.`,
    asRequest(p), 'Fungua Dashboard ya CEO', { theme: 'executive', actionUrl: `${SITE}/ceo-dashboard.html` });

// ---------------- MAFUTA ----------------
async function sendFuelIssuedAlert(fuel) {
    const ceoList = await recipients('CEO_EMAIL');
    if (!ceoList.length) {
        console.warn('⚠️ CEO_EMAIL haijawekwa — taarifa ya mafuta haijatumwa.');
        return;
    }
    const body = paragraph('Kwa heshima, <b>Mkurugenzi Mkuu (CEO)</b>,')
        + paragraph('Mafuta yametolewa. Huu ni muhtasari kwa ajili ya uangalizi wako.')
        + highlight('Kiasi', `${esc(fuel.quantity)} L`, esc(fuel.fuelType))
        + details([
            ['Gari / Asset', esc(fuel.vehicle)],
            ['Aliyepokea (Dereva)', esc(fuel.receiver)],
            ['Kibali (Permit)', esc(fuel.permitNumber)]
        ]);
    await send('Mafuta', {
        from: FROM_EXECUTIVE,
        to: ceoList,
        subject: `⛽ Mafuta yametolewa: ${fuel.fuelType}`,
        html: layout({
            theme: 'executive', badge: 'Taarifa ya Mafuta', badgeColor: '#ea580c', title: 'Mafuta yametolewa', body,
            action: { url: `${SITE}/ceo-dashboard.html`, text: 'Fungua Dashboard ya CEO' }
        })
    });
}

// ---------------- UZALISHAJI ----------------
const sendRawMaterialReceivedAlert = data => staff(dest('PROCUREMENT_EMAIL'), 'Afisa Manunuzi / Ghala', '#0288D1',
    `📦 Malighafi imepokelewa: ${data.materialName}`,
    'Idara ya Uzalishaji imepokea malighafi mpya. Hakikisha taarifa za stock zimesasishwa.',
    {
        orderId: `RM-${Date.now()}`, customerName: data.receivedBy, totalAmount: data.totalCost || 0,
        items: [{ item_name: data.materialName, quantity: data.quantity, estimated_price: data.unitCost }]
    },
    'Angalia Stock', { actionUrl: `${SITE}/procurement-dashboard.html` });

const asBatch = (batch, customerName) => ({
    orderId: batch.batchNo, customerName, totalAmount: 0,
    items: [{ item_name: batch.productName, quantity: batch.quantityGood, estimated_price: 0 }]
});

const sendProductionBatchCreatedAlert = batch => staff(destFirst('QA_EMAIL', 'MANAGER_EMAIL'), 'Timu ya Ubora (QA)', '#d97706',
    `🏭 Batch mpya ya uzalishaji: ${batch.batchNo}`,
    'Batch mpya ya uzalishaji imeundwa. Kagua ubora (QC) kabla ya kupeleka kwa Mauzo.',
    asBatch(batch, batch.producedBy || 'Engineer'), 'Fungua Dashboard ya Uzalishaji');

const sendQCResultAlert = (batch, status) => staff(dest('MANAGER_EMAIL'), 'Uongozi',
    status === 'passed' ? '#16a34a' : '#dc2626',
    `🔍 Matokeo ya QC: ${batch.batchNo} - ${status.toUpperCase()}`,
    status === 'passed'
        ? `Batch ${batch.batchNo} imepita ukaguzi wa ubora. Ruhusu ipelekwe Mauzo.`
        : `Batch ${batch.batchNo} imekataliwa kwenye ukaguzi wa ubora. Angalia sababu na uchukue hatua.`,
    asBatch(batch, 'QA Team'), 'Angalia Batch',
    { actionUrl: `${SITE}/engineer-dashboard.html`, cc: destAll('CEO_EMAIL', 'PRODUCTION_EMAIL') });

const sendStockReleasedToSalesAlert = data => staff(dest('SALES_EMAIL'), 'Meneja Mauzo', '#16a34a',
    `📤 Bidhaa zimetolewa kwa Mauzo: ${data.productName}`,
    'Bidhaa zifuatazo zimetolewa kutoka Uzalishaji kwenda Mauzo. Kagua orders zinazosubiri bidhaa hizi.',
    {
        orderId: data.batchNo, customerName: 'Production Team', totalAmount: data.totalValue || 0,
        items: [{ item_name: data.productName, quantity: data.quantity, estimated_price: data.unitPrice }]
    },
    'Fungua Dashboard ya Mauzo');

// ---------------- FEDHA ----------------
const asMoney = (reference, customerName, totalAmount) => ({ orderId: reference, customerName, totalAmount: totalAmount || 0, items: [] });

const sendPaymentToManagerAlert = p => staff(dest('MANAGER_EMAIL'), 'Meneja Uendeshaji', '#2563eb',
    `💰 Malipo yanahitaji idhini: ${p.reference}`,
    'Malipo mapya yameundwa na Fedha. Pitia na utoe idhini ili yaende kwa CEO.',
    asMoney(p.reference, p.vendor || 'Vendor', p.amount), 'Fungua Dashboard ya Meneja');

const sendPaymentApprovedAlert = p => staff(dest('FINANCE_EMAIL'), 'Afisa Fedha', '#16a34a',
    `✅ Malipo yameidhinishwa: ${p.reference}`,
    `CEO ameidhinisha malipo ${p.reference}. Unaweza kulipa sasa.`,
    asMoney(p.reference, p.vendor || 'Vendor', p.amount), 'Fungua Dashboard ya Fedha');

const sendPayrollToManagerAlert = p => staff(dest('MANAGER_EMAIL'), 'Meneja Uendeshaji', '#d97706',
    `📋 Payroll inahitaji idhini: ${p.payrollId}`,
    `Payroll ya mwezi ${p.month}/${p.year} imeundwa na Fedha. Pitia na utoe idhini.`,
    asMoney(p.payrollId, `Payroll ${p.month}/${p.year}`, p.totalAmount), 'Fungua Dashboard ya Meneja');

const sendFundTransferToManagerAlert = t => staff(dest('MANAGER_EMAIL'), 'Meneja Uendeshaji', '#7c3aed',
    `💸 Uhamisho wa fedha unahitaji idhini: ${t.reference}`,
    'Uhamisho mpya wa fedha umeundwa na Fedha. Pitia na utoe idhini.',
    asMoney(t.reference, t.fromAccount || 'Account', t.amount), 'Fungua Dashboard ya Meneja');
// ---------------- KITENGO CHA SHERIA (LEGAL & COMPLIANCE) ----------------
const sendLegalContractReviewAlert = contract => staff(
    dest('LAWYER_EMAIL'),
    'Mwanasheria wa Kampuni (Legal Counsel)',
    '#01579B',
    `⚖️ Mkataba unahitaji maoni ya kisheria: ${contract.contractId}`,
    `Idara ya Fedha imewasilisha mkataba wa ${contract.party} (Thamani: ${money(contract.value)}) kwa ajili ya uchambuzi wa kisheria.`,
    { orderId: contract.contractId, customerName: contract.party, totalAmount: contract.value || 0, items: [] },
    'Fungua Dashboard ya Mwanasheria',
    { actionUrl: `${SITE}/lawyer-dashboard.html` }
);

const sendContractToManagerAlert = contract => staff(
    dest('MANAGER_EMAIL'),
    'Meneja Uendeshaji',
    '#0288D1',
    `📑 Mkataba umepitiwa na Mwanasheria: ${contract.contractId}`,
    `Mwanasheria amekamilisha uchambuzi wa mkataba wa ${contract.party}. Pitia maoni ya kisheria na uupeleke kwa CEO.`,
    { orderId: contract.contractId, customerName: contract.party, totalAmount: contract.value || 0, items: [] },
    'Fungua Dashboard ya Meneja',
    { actionUrl: `${SITE}/manager-dashboard.html` }
);

const sendContractToCEOAlert = contract => staff(
    dest('CEO_EMAIL'),
    'Mkurugenzi Mkuu (CEO)',
    '#b45309',
    `👑 Mkataba unasubiri idhini ya mwisho: ${contract.contractId}`,
    `Meneja Uendeshaji amehakiki mkataba wa ${contract.party}. Unasubiri saini/idhini yako ya mwisho.`,
    { orderId: contract.contractId, customerName: contract.party, totalAmount: contract.value || 0, items: [] },
    'Fungua Dashboard ya CEO',
    { theme: 'executive', actionUrl: `${SITE}/ceo-dashboard.html` }
);

const sendLawyerNewClaimAlert = legalCase => staff(
    dest('LAWYER_EMAIL'),
    'Mwanasheria wa Kampuni (Legal Counsel)',
    '#dc2626',
    `🚨 Lalamiko jipya la mteja: ${legalCase.caseNumber}`,
    `Mteja (${legalCase.opposingParty}) amewasilisha lalamiko kupitia tovuti: "${legalCase.title}". Kagua na uchukue hatua.`,
    { orderId: legalCase.caseNumber, customerName: legalCase.opposingParty, totalAmount: legalCase.claimAmount || 0, items: [] },
    'Fungua Cases & Claims',
    { actionUrl: `${SITE}/lawyer-dashboard.html` }
);

async function sendCustomerFeedbackReceipt({ email, fullName, reference, type, subject }) {
    if (!email) return;
    const isComplaint = type === 'complaint';
    const title = isComplaint ? 'Lalamiko lako limesajiliwa rasmi' : 'Asante kwa pongezi na maoni yako';
    const body = paragraph(`Ndugu <b>${esc(fullName || 'Mteja')}</b>,`)
        + paragraph(isComplaint
            ? 'Tumepokea lalamiko lako na limewasilishwa moja kwa moja kwa Kitengo cha Sheria cha kampuni kwa ajili ya uchunguzi na utatuzi.'
            : 'Asante sana kwa kutushirikisha uzoefu wako mzuri na MAK DC Investment Company Limited.')
        + highlight('Namba ya Kumbukumbu', esc(reference), isComplaint ? 'Tumia namba hii pamoja na simu yako kufuatilia hatua ya lalamiko.' : 'Imepokelewa na uongozi.')
        + (subject ? details([['Mada', esc(subject)]]) : '');

    await send(`Feedback: ${reference}`, {
        from: FROM_CUSTOMER,
        to: [email],
        subject: `${isComplaint ? '⚖️ Lalamiko Limesajiliwa' : '🌟 Asante kwa Pongezi'} — ${reference}`,
        html: layout({
            preheader: title,
            badge: isComplaint ? 'Kitengo cha Sheria' : 'Sauti ya Mteja',
            badgeColor: isComplaint ? '#01579B' : '#16a34a',
            title,
            body,
            action: { url: `${SITE}/feedback.html`, text: isComplaint ? 'Fuatilia Lalamiko Lako' : 'Rudi Kwenye Tovuti' }
        })
    });
}

// ---------------- INTERNAL MAIL & MINUTES EMAIL NOTIFICATION ----------------
async function sendInternalMailEmailAlert({ toEmail, toName, senderName, subject, isMinute, priority, note }) {
    const address = String(toEmail || '').trim();
    if (!EMAIL_RE.test(address)) return;
    try {
        const isUrgent = isMinute || ['urgent', 'high'].includes(priority);
        const title = isMinute ? `Minute Mpya kutoka kwa ${senderName}` : `Ujumbe Mpya wa Ndani kutoka kwa ${senderName}`;
        const body = paragraph(`Ndugu <b>${esc(toName || 'Mtumishi')}</b>,`)
            + paragraph(`Umepokea ${isMinute ? '<b>Official Minute / Maelekezo ya Kiofisi</b>' : '<b>ujumbe mpya wa ndani</b>'} kutoka kwa <b>${esc(senderName)}</b>.`)
            + (note ? notice('info', 'Maelezo', esc(note)) : '')
            + details([
                ['Mada (Subject)', esc(subject)],
                ['Kipaumbele', isUrgent ? '🔴 Muhimu / Haraka' : 'Kawaida']
            ])
            + paragraph('Ingia kwenye dashboard yako (sehemu ya <b>Internal Mail</b>) kusoma maelezo kamili, kupakua viambatanisho, na kujibu.');

        return await send(`Internal Mail -> ${address}`, {
            from: FROM_SYSTEM,
            to: [address],
            subject: `${isMinute ? '📝 MINUTE:' : '✉️ MAIL:'} ${subject}`,
            html: layout({
                preheader: title,
                badge: isMinute ? 'Official Minute' : 'Internal Correspondence',
                badgeColor: isMinute ? '#b45309' : '#0288D1',
                title,
                body,
                action: { url: STAFF_URL, text: 'Fungua Internal Mail' }
            })
        });
    } catch (err) {
        console.error(`❌ Imeshindwa kuandaa Internal Mail email (${address}):`, err.message);
    }
}

// ---------------- TAARIFA YA UAMUZI (kuidhinishwa / kukataliwa) ----------------
// Njia moja ya jumla kwa hatua zisizo na email bado: mfano
//   sendDecisionAlert({ toKey: 'PROCUREMENT_EMAIL', title: 'Afisa Manunuzi', subjectLabel: 'Ombi la ununuzi',
//                       reference: p.requestNumber, approved: true, by: 'CEO', amount: p.totalAmount })
//   sendDecisionAlert({ toKey: 'FINANCE_EMAIL', title: 'Mkuu wa Idara ya Fedha', subjectLabel: 'Uhamisho wa fedha',
//                       reference: t.reference, approved: true, by: 'Meneja', amount: t.amount })
const sendDecisionAlert = ({ toKey, title, subjectLabel, reference, approved, by, reason, amount, party, actionUrl, theme }) => {
    const verdict = approved ? 'Imeidhinishwa' : 'Imekataliwa';
    return staff(dest(toKey), title, approved ? '#16a34a' : '#dc2626',
        `${approved ? '✅' : '❌'} ${subjectLabel} ${reference} — ${verdict}`,
        `Uamuzi kuhusu ${subjectLabel.toLowerCase()} ${reference}: ${verdict}${by ? ` (na ${by})` : ''}.${reason ? ` Sababu: ${reason}` : ''}`,
        asMoney(reference, party || '', amount), 'Fungua Dashboard',
        { ...(actionUrl && { actionUrl }), ...(theme && { theme }) });
};

// ---------------- ACTIVATION YA AKAUNTI MPYA ----------------
// Inarudisha { ok } ili mpigaji ajue kama barua imetumwa
async function sendActivationEmail({ toEmail, toName, role, token, expiresAt, days = 3 }) {
    const address = String(toEmail || '').trim();
    if (!EMAIL_RE.test(address)) return { ok: false, error: 'invalid email' };
    try {
        const url = `${SITE}/activate.html?token=${encodeURIComponent(token)}`;
        const title = 'Washa akaunti yako ya MAK DC';
        const body = paragraph(`Ndugu <b>${esc(toName || 'Mtumishi')}</b>,`)
            + paragraph('Akaunti yako ya mfumo wa MAK DC Investment imeundwa. Ili kuanza kuitumia, bofya kitufe hapa chini na uweke <b>password yako mwenyewe</b>.')
            + details([
                ['Barua pepe (email)', esc(address)],
                role && ['Nafasi (Role)', esc(role)],
                expiresAt && ['Link inaisha', dateText(expiresAt)]
            ])
            + notice('warning', `⏳ Link ni halali kwa siku ${days} tu`,
                'Ikiisha muda, mwombe Super Admin akutumie link mpya. Link inatumika mara moja tu.')
            + paragraph('Kama hukutegemea barua hii, usibofye link; wasiliana na Super Admin.')
            + `<p style="margin:16px 0 0;color:#94a3b8;font-size:12px;word-break:break-all;">Kama kitufe hakifunguki, nakili link hii kwenye browser: ${esc(url)}</p>`;

        return await send(`Activation -> ${address}`, {
            from: FROM_SYSTEM,
            to: [address],
            subject: '🔐 Washa akaunti yako — MAK DC Investment',
            html: layout({
                preheader: title, badge: 'Akaunti Mpya', badgeColor: '#01579B',
                title, body, action: { url, text: 'Washa Akaunti' }
            })
        });
    } catch (err) {
        console.error(`❌ Imeshindwa kuandaa email ya activation (${address}):`, err.message);
        return { ok: false, error: err.message };
    }
}

// ---------------- KUBADILISHA PASSWORD ILIYOSAHAULIKA ----------------
async function sendPasswordResetEmail({ toEmail, toName, token, hours = 24 }) {
    const address = String(toEmail || '').trim();
    if (!EMAIL_RE.test(address)) return { ok: false, error: 'invalid email' };
    const url = `${SITE}/activate.html?token=${encodeURIComponent(token)}&mode=reset`;
    const title = 'Weka password mpya';
    const body = paragraph(`Ndugu <b>${esc(toName || 'Mtumishi')}</b>,`)
        + paragraph('Super Admin amekutumia link ya kuweka <b>password mpya</b> ya mfumo wa MAK DC Investment.')
        + notice('warning', `⏳ Link ni halali kwa saa ${hours} tu`, 'Inatumika mara moja tu.')
        + paragraph('Kama hukuomba kubadilisha password, usibofye link; mjulishe Super Admin.')
        + `<p style="margin:16px 0 0;color:#94a3b8;font-size:12px;word-break:break-all;">Kama kitufe hakifunguki, nakili link hii kwenye browser: ${esc(url)}</p>`;

    return send(`Password reset -> ${address}`, {
        from: FROM_SYSTEM,
        to: [address],
        subject: '🔑 Weka password mpya — MAK DC Investment',
        html: layout({ preheader: title, badge: 'Password', badgeColor: '#01579B', title, body, action: { url, text: 'Weka Password Mpya' } })
    });
}

// Taarifa kwa Super Admin kwamba kuna ombi jipya
async function sendPasswordRequestAlert({ toList, fullName, email }) {
    const to = uniqueEmails(toList);
    if (!to.length) return { ok: false, error: 'no recipients' };
    const title = 'Ombi la kubadilisha password';
    const body = paragraph(`<b>${esc(fullName)}</b> (${esc(email)}) amesahau password na anaomba link mpya.`)
        + paragraph('Fungua dashboard, sehemu ya <b>Password Requests</b>, kisha tuma link au ondoa ombi.');
    return send(`Password request: ${email}`, {
        from: FROM_SYSTEM,
        to,
        subject: `🔑 Ombi la password: ${fullName}`,
        html: layout({ preheader: title, badge: 'Password', badgeColor: '#d97706', title, body, action: { url: `${SITE}/super-admin-dashboard.html`, text: 'Fungua Dashboard' } })
    });
}

// ---------------- UKAGUZI WA MFUMO ----------------
async function emailHealth() {
    const keys = ['CEO_EMAIL', 'MANAGER_EMAIL', 'FINANCE_EMAIL', 'SALES_EMAIL', 'PROCUREMENT_EMAIL', 'LAWYER_EMAIL', 'QA_EMAIL', 'PRODUCTION_EMAIL'];
    const report = { apiKeyPresent: !!process.env.RESEND_API_KEY, domains: null, recipients: {} };
    for (const key of keys) {
        const list = await recipients(key);
        report.recipients[key] = {
            count: list.length,
            list,
            fromEnv: splitList(process.env[key]).length,
            rolesConfigured: process.env[`NOTIFY_ROLES_${key}`] || null
        };
    }
    const client = getResend();
    if (client) {
        try {
            const res = await client.domains.list();
            const rows = res?.data?.data || res?.data || [];
            report.domains = Array.isArray(rows) ? rows.map(d => ({ name: d.name, status: d.status })) : rows;
        } catch (err) {
            report.domains = { error: err.message };
        }
    }
    return report;
}

async function sendTestEmail(to) {
    return send('TEST', {
        from: FROM_SYSTEM,
        to: uniqueEmails(splitList(to)),
        subject: '✅ Jaribio la mfumo wa email — MAK DC',
        html: layout({ title: 'Jaribio la mfumo wa email', badge: 'Test', body: paragraph('Ukiona barua hii, Resend na domain yako vinafanya kazi.') })
    });
}

module.exports = {
    buildCustomerEmail,
    sendCustomerUpdate,
    sendCustomerReceipt,
    sendCEOAlert,
    sendSalesNewOrder,
    sendFinanceNewOrder,
    sendPostpaidOrderReleased,
    sendManagerApproval,
    sendCEOApproval,
    sendOrderApprovedForDelivery,
    sendProcurementNewRequest,
    sendProcurementToManager,
    sendProcurementToCEO,
    sendFuelIssuedAlert,
    sendRawMaterialReceivedAlert,
    sendProductionBatchCreatedAlert,
    sendQCResultAlert,
    sendStockReleasedToSalesAlert,
    sendOrderPaidAlert,
    sendPaymentToManagerAlert,
    sendPaymentApprovedAlert,
    sendPayrollToManagerAlert,
    sendFundTransferToManagerAlert,
    sendLegalContractReviewAlert,
    sendContractToManagerAlert,
    sendContractToCEOAlert,
    sendLawyerNewClaimAlert,
    sendCustomerFeedbackReceipt,
    sendInternalMailEmailAlert,
    sendActivationEmail,
    sendPasswordResetEmail,
    sendPasswordRequestAlert,
    sendDecisionAlert,
    recipients,
    emailHealth,
    sendTestEmail
};