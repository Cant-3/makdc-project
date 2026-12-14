// ================================================================
// MAK DC INVESTMENT — WEB PUSH NOTIFICATIONS (STAFF APP)
// ================================================================
const express = require('express');
const webpush = require('web-push');
const router = express.Router();
const { prisma } = require('../config/database');
const { authenticate } = require('../middleware/auth');

const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';

if (PUBLIC_KEY && PRIVATE_KEY) {
    webpush.setVapidDetails('mailto:info@makdc.co.tz', PUBLIC_KEY, PRIVATE_KEY);
}

// Hifadhi subscriptions kwenye SiteContent (key: 'push_subscriptions') bila kubadili schema
async function getSubsMap() {
    const row = await prisma.siteContent.findUnique({ where: { key: 'push_subscriptions' } }).catch(() => null);
    try { return row ? JSON.parse(row.value) : {}; } catch (_) { return {}; }
}

async function saveSubsMap(map) {
    const val = JSON.stringify(map);
    await prisma.siteContent.upsert({
        where: { key: 'push_subscriptions' },
        update: { value: val },
        create: { key: 'push_subscriptions', value: val, category: 'system' }
    });
}

// 1. Pata Public Key
router.get('/vapid-public-key', (req, res) => {
    res.json({ publicKey: PUBLIC_KEY });
});

// 2. Sajili Simu ya Mtumishi
router.post('/subscribe', authenticate, async (req, res) => {
    try {
        const { subscription } = req.body;
        if (!subscription || !subscription.endpoint) return res.status(400).json({ error: 'Invalid subscription' });

        const map = await getSubsMap();
        const uid = String(req.user.userId);
        map[uid] = {
            role: req.user.role,
            subscription,
            updatedAt: new Date().toISOString()
        };
        await saveSubsMap(map);
        res.json({ success: true, message: 'Device subscribed for push notifications' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Helper: Tuma Push kwa Role au UserId mahususi (inaitwa kutoka controllers)
async function sendPushToRole(roles, payload) {
    if (!PUBLIC_KEY || !PRIVATE_KEY) return;
    const targetRoles = Array.isArray(roles) ? roles : [roles];
    const map = await getSubsMap();

    for (const [uid, entry] of Object.entries(map)) {
        if (targetRoles.includes(entry.role) && entry.subscription) {
            webpush.sendNotification(entry.subscription, JSON.stringify(payload)).catch(() => {});
        }
    }
}

router.sendPushToRole = sendPushToRole;
module.exports = router;
