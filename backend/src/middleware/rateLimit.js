// ================================================================
// MAK DC INVESTMENT — RATE LIMIT RAHISI (kwenye memory, bila package)
// Weka kwenye middleware/rateLimit.js
// ================================================================
function rateLimit({ windowMs = 15 * 60 * 1000, max = 20, message = 'Too many attempts. Try again later.' } = {}) {
    const hits = new Map();

    // Safisha rekodi za zamani kila dakika
    setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of hits) if (entry.reset <= now) hits.delete(key);
    }, 60 * 1000).unref();

    return (req, res, next) => {
        const key = req.ip || 'unknown';
        const now = Date.now();
        let entry = hits.get(key);
        if (!entry || entry.reset <= now) {
            entry = { count: 0, reset: now + windowMs };
            hits.set(key, entry);
        }
        entry.count++;
        if (entry.count > max) {
            res.set('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
            return res.status(429).json({ error: message });
        }
        next();
    };
}

module.exports = rateLimit;