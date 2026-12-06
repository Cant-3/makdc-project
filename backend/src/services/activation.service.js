// ================================================================
// MAK DC INVESTMENT — ACTIVATION SERVICE
// Token ya activation: random ndefu, hash yake tu ndiyo inahifadhiwa.
// Weka faili hili kwenye folda moja na email.service.js (services/)
// ================================================================
const crypto = require('crypto');
const { prisma } = require('../config/database');
const emailService = require('./email.service');

const ACTIVATION_DAYS = 3;

const hashToken = token => crypto.createHash('sha256').update(String(token)).digest('hex');

// Inatengeneza token mpya (ya zamani inakufa), inaihifadhi kama hash, kisha inatuma email.
// Inarudisha { emailSent, expiresAt }
async function issueActivation(user) {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + ACTIVATION_DAYS * 24 * 60 * 60 * 1000);

    await prisma.user.update({
        where: { id: user.id },
        data: { activationTokenHash: hashToken(token), activationExpiresAt: expiresAt }
    });

    const result = await emailService.sendActivationEmail({
        toEmail: user.email,
        toName: user.fullName,
        role: user.role,
        token,
        expiresAt,
        days: ACTIVATION_DAYS
    });

    return { emailSent: !!(result && result.ok), expiresAt };
}

module.exports = { ACTIVATION_DAYS, hashToken, issueActivation };