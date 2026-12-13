// ================================================================
// MAK DC INVESTMENT — AUTH CONTROLLER
// ================================================================
// Handles: Login, Me (profile), Change Password
// ================================================================

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { prisma } = require('../config/database');
const { JWT_CONFIG } = require('../config/constants');
const { hashToken } = require('../services/activation.service');
const emailService = require('../services/email.service');

// ================================================================
// LOGIN — User signs in
// ================================================================
async function login(req, res) {
    try {
        const { email, password } = req.body;

        // 1. Validate email and password
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required.' });
        }

        // 2. Find user by email
        const user = await prisma.user.findUnique({
            where: { email: email.toLowerCase().trim() }
        });

        if (!user) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }

        // 3. Check if account is active
        if (user.status === 'Pending' || !user.passwordHash) {
            return res.status(403).json({
                code: 'ACCOUNT_PENDING',
                error: 'Your account has not been activated yet. Check your email for the activation link, or contact Super Admin.'
            });
        }
        if (user.status !== 'Active') {
            return res.status(403).json({ error: 'Your account is disabled. Contact Super Admin.' });
        }

        // 4. Compare password with hash
        const passwordMatch = await bcrypt.compare(password, user.passwordHash);
        if (!passwordMatch) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }
        if (user.resetRequestedAt && user.role !== 'SuperAdmin') {
            return res.status(403).json({
                error: 'Your account is locked because a password reset was requested. Use the link sent to your email, or contact Super Admin.'
            });
        }
        // 5. Generate JWT token
        const token = jwt.sign(
            {
                userId: user.id,
                email: user.email,
                role: user.role,
                fullName: user.fullName
            },
            JWT_CONFIG.SECRET,
            { expiresIn: JWT_CONFIG.EXPIRES_IN }
        );

        // 6. Update lastLogin
        await prisma.user.update({
            where: { id: user.id },
            // Ameingia mwenyewe, kwa hiyo ombi la password (kama lipo) halihitajiki tena
            data: { lastLogin: new Date(), resetRequestedAt: null }
        });

        // 7. Create audit log
        await prisma.auditLog.create({
            data: {
                userId: user.id,
                action: 'login',
                entityType: 'user',
                entityId: String(user.id),
                ipAddress: req.ip || 'unknown',
                userAgent: req.headers['user-agent'] || 'unknown'
            }
        });

        // 8. Return response — INCLUDE ALL USER FIELDS!
        res.json({
            message: 'Login successful!',
            token,
            user: {
                id: user.id,
                email: user.email,
                fullName: user.fullName,
                role: user.role,
                department: user.department,
                employeeId: user.employeeId,
                phone: user.phone,
                profilePic: user.profilePic,
                status: user.status,
                lastLogin: user.lastLogin
            }
        });

    } catch (err) {
        console.error('❌ Login error:', err);
        res.status(500).json({ error: 'Server error. Please try again.' });
    }
}

// ================================================================
// ME — Get current user info
// ================================================================
async function me(req, res) {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.userId },
            select: {
                id: true,
                email: true,
                fullName: true,
                role: true,
                department: true,
                phone: true,
                employeeId: true,
                profilePic: true,
                status: true,
                lastLogin: true,
                createdAt: true
            }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        res.json({ user });

    } catch (err) {
        console.error('❌ Me error:', err);
        res.status(500).json({ error: 'Server error.' });
    }
}

// ================================================================
// CHANGE PASSWORD — User changes their password
// ================================================================
async function changePassword(req, res) {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            return res.status(400).json({ error: 'Current password and new password are required.' });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({ error: 'New password must be at least 6 characters.' });
        }

        const user = await prisma.user.findUnique({
            where: { id: req.user.userId }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        const passwordMatch = await bcrypt.compare(currentPassword, user.passwordHash);
        if (!passwordMatch) {
            return res.status(401).json({ error: 'Current password is incorrect.' });
        }

        const newHash = await bcrypt.hash(newPassword, 8);

        await prisma.user.update({
            where: { id: user.id },
            data: { passwordHash: newHash, activationTokenHash: null, activationExpiresAt: null, resetRequestedAt: null }
        });

        await prisma.auditLog.create({
            data: {
                userId: user.id,
                action: 'change_password',
                entityType: 'user',
                entityId: String(user.id),
                ipAddress: req.ip || 'unknown'
            }
        });

        res.json({ message: 'Password changed successfully!' });

    } catch (err) {
        console.error('❌ Change password error:', err);
        res.status(500).json({ error: 'Server error.' });
    }
}

// ================================================================
// ACTIVATION — hazihitaji login (token ndiyo uthibitisho)
// ================================================================
const INVALID_LINK = 'This activation link is invalid or has expired. Ask the Super Admin to resend it.';

// Token ni ya activation (Pending) au ya kubadilisha password (Active)
async function findByToken(token) {
    if (!token || typeof token !== 'string' || token.length < 32) return null;
    const user = await prisma.user.findUnique({ where: { activationTokenHash: hashToken(token) } });
    if (!user) return null;
    if (user.status !== 'Pending' && user.status !== 'Active') return null;
    if (!user.activationExpiresAt || user.activationExpiresAt < new Date()) return null;
    return user;
}

// GET /api/auth/activate/:token — hakiki token kabla ya kuonyesha fomu
async function checkActivation(req, res) {
    try {
        const user = await findByToken(req.params.token);
        if (!user) return res.status(400).json({ error: INVALID_LINK });
        res.json({ valid: true, fullName: user.fullName, email: user.email, role: user.role, department: user.department || null });
    } catch (err) {
        console.error('❌ Check activation error:', err);
        res.status(500).json({ error: 'Server error.' });
    }
}

// POST /api/auth/activate — weka password na uwashe akaunti
async function activateAccount(req, res) {
    try {
        const { token, password } = req.body || {};

        if (!password || String(password).length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters.' });
        }

        const user = await findByToken(token);
        if (!user) return res.status(400).json({ error: INVALID_LINK });

        const passwordHash = await bcrypt.hash(String(password), 10);

        // Token inafutwa (matumizi mara moja) na akaunti inakuwa Active
        await prisma.user.update({
            where: { id: user.id },
            data: {
                passwordHash,
                status: 'Active',
                activationTokenHash: null,
                activationExpiresAt: null,
                resetRequestedAt: null
            }
        });

        await prisma.auditLog.create({
            data: {
                userId: user.id,
                action: user.status === 'Active' ? 'password_reset_completed' : 'user_activated',
                entityType: 'user',
                entityId: String(user.id),
                ipAddress: req.ip || 'unknown',
                userAgent: req.headers['user-agent'] || 'unknown'
            }
        });

        res.json({ message: user.status === 'Active' ? 'Password changed! You can now sign in.' : 'Account activated! You can now sign in.' });
    } catch (err) {
        console.error('❌ Activate account error:', err);
        res.status(500).json({ error: 'Server error. Please try again.' });
    }
}

// ================================================================
// FORGOT PASSWORD — ombi kwa Super Admin
// POST /api/auth/forgot-password
// ================================================================
async function forgotPassword(req, res) {
    // Jibu ni lile lile iwe email ipo au haipo
    const done = { message: 'If this email is registered, the administrator has received your request.' };
    try {
        const email = String((req.body || {}).email || '').toLowerCase().trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'Enter a valid email address.' });
        }

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user || user.role === 'SuperAdmin' || user.status === 'Inactive' || user.resetRequestedAt) return res.json(done);

        await prisma.user.update({ where: { id: user.id }, data: { resetRequestedAt: new Date() } });
        await prisma.auditLog.create({
            data: {
                userId: user.id,
                action: 'password_reset_requested',
                entityType: 'user',
                entityId: String(user.id),
                ipAddress: req.ip || 'unknown'
            }
        });

        // Email kwa Super Admin haisubiriwi, ombi tayari limehifadhiwa
        prisma.user.findMany({ where: { role: 'SuperAdmin', status: 'Active' }, select: { email: true } })
            .then(admins => emailService.sendPasswordRequestAlert({
                toList: admins.map(a => a.email), fullName: user.fullName, email: user.email
            }))
            .catch(err => console.error('❌ Password request alert:', err.message));

        res.json(done);
    } catch (err) {
        console.error('❌ Forgot password error:', err);
        res.status(500).json({ error: 'Server error. Please try again.' });
    }
}

// ================================================================
// EXPORTS
// ================================================================
module.exports = {
    forgotPassword,
    checkActivation,
    activateAccount,
    login,
    me,
    changePassword
};