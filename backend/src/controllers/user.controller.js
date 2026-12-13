// ================================================================
// MAK DC INVESTMENT — USER CONTROLLER
// ================================================================
// Handles: List, Get, Create, Update, Delete users
// ================================================================

const bcrypt = require('bcryptjs');
const { prisma } = require('../config/database');
const { issueActivation, issuePasswordReset } = require('../services/activation.service');

// ================================================================
// LIST ALL USERS
// GET /api/users
// ================================================================
async function listUsers(req, res) {
    try {
        const users = await prisma.user.findMany({
            select: {
                id: true,
                employeeId: true,
                email: true,
                fullName: true,
                role: true,
                department: true,
                phone: true,
                profilePic: true,
                status: true,
                lastLogin: true,
                createdAt: true
            },
            orderBy: { createdAt: 'desc' }
        });

        res.json(users);

    } catch (err) {
        console.error('❌ List users error:', err);
        res.status(500).json({ error: 'Failed to fetch users.' });
    }
}

// ================================================================
// GET USER BY ID
// GET /api/users/:id
// ================================================================
async function getUser(req, res) {
    try {
        const { id } = req.params;

        const user = await prisma.user.findUnique({
            where: { id: parseInt(id) },
            select: {
                id: true,
                employeeId: true,
                email: true,
                fullName: true,
                role: true,
                department: true,
                phone: true,
                profilePic: true,
                status: true,
                lastLogin: true,
                createdAt: true
            }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        res.json(user);

    } catch (err) {
        console.error('❌ Get user error:', err);
        res.status(500).json({ error: 'Failed to fetch user.' });
    }
}

// ================================================================
// CREATE USER
// POST /api/users
// ================================================================
async function createUser(req, res) {
    try {
        const {
            fullName,
            email,
            role,
            department,
            phone,
            employeeId
        } = req.body;
        // Password na status havipokelewi tena: mtumiaji anaweka password mwenyewe
        // kupitia link ya activation, na akaunti inaanza kama "Pending".

        // Check if email already exists
        const existingEmail = await prisma.user.findUnique({
            where: { email: email.toLowerCase().trim() }
        });

        if (existingEmail) {
            return res.status(400).json({ error: 'Email already exists.' });
        }

        // Check if employeeId already exists
        if (employeeId) {
            const existingEmpId = await prisma.user.findUnique({
                where: { employeeId }
            });

            if (existingEmpId) {
                return res.status(400).json({ error: 'Employee ID already exists.' });
            }
        }

        // Create user (Pending, bila password)
        const user = await prisma.user.create({
            data: {
                fullName: fullName.trim(),
                email: email.toLowerCase().trim(),
                passwordHash: null,
                role,
                department: department || null,
                phone: phone || null,
                employeeId: employeeId || null,
                status: 'Pending'
            },
            select: {
                id: true,
                employeeId: true,
                email: true,
                fullName: true,
                role: true,
                department: true,
                phone: true,
                status: true,
                createdAt: true
            }
        });

        // Tengeneza token na tuma email ya activation
        const activation = await issueActivation(user);

        // Audit log
        await prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'user_created_pending',
                entityType: 'user',
                entityId: String(user.id),
                details: { email: user.email, role: user.role, emailSent: activation.emailSent },
                ipAddress: req.ip || 'unknown'
            }
        });

        res.status(201).json({
            message: activation.emailSent
                ? 'User created. Activation email sent.'
                : 'User created, but the activation email could not be sent. Use "Resend activation".',
            emailSent: activation.emailSent,
            user
        });

    } catch (err) {
        console.error('❌ Create user error:', err);
        res.status(500).json({ error: 'Failed to create user.' });
    }
}

// ================================================================
// UPDATE USER
// PUT /api/users/:id
// ================================================================
async function updateUser(req, res) {
    try {
        const { id } = req.params;
        const {
            fullName,
            email,
            password,
            role,
            department,
            phone,
            employeeId,
            status
        } = req.body;

        // Check user exists
        const existingUser = await prisma.user.findUnique({
            where: { id: parseInt(id) }
        });

        if (!existingUser) {
            return res.status(404).json({ error: 'User not found.' });
        }

        const isPending = existingUser.status === 'Pending';

        // Email inabadilishwa kwa mtumiaji aliye Pending tu
        const newEmail = email ? email.toLowerCase().trim() : null;
        const emailChanged = !!newEmail && newEmail !== existingUser.email;
        if (emailChanged && !isPending) {
            return res.status(400).json({ error: 'Email can only be changed for users whose account is still Pending.' });
        }
        if (emailChanged) {
            const taken = await prisma.user.findUnique({ where: { email: newEmail } });
            if (taken) return res.status(400).json({ error: 'Email already exists.' });
        }

        // Mtumiaji asiye na password hawezi kuwa Active bila kupitia activation
        if (status === 'Active' && !existingUser.passwordHash) {
            return res.status(400).json({ error: 'This user has not activated the account yet. Use "Resend activation" instead.' });
        }

        // Build update data
        const updateData = {};
        if (fullName) updateData.fullName = fullName.trim();
        if (emailChanged) updateData.email = newEmail;
        if (role) updateData.role = role;
        if (department !== undefined) updateData.department = department;
        if (phone !== undefined) updateData.phone = phone;
        if (employeeId !== undefined) updateData.employeeId = employeeId;
        if (status) updateData.status = status;
        if (password) updateData.passwordHash = await bcrypt.hash(password, 8);
        // Admin akiweka password au kuzima akaunti, link ya reset na ombi vinakufa
        if (!isPending && (password || status === 'Inactive')) {
            Object.assign(updateData, { activationTokenHash: null, activationExpiresAt: null, resetRequestedAt: null });
        }

        // Update user
        const user = await prisma.user.update({
            where: { id: parseInt(id) },
            data: updateData,
            select: {
                id: true,
                employeeId: true,
                email: true,
                fullName: true,
                role: true,
                department: true,
                phone: true,
                status: true,
                updatedAt: true
            }
        });

        // Email ya Pending imebadilika: token ya zamani inakufa, link mpya inaenda kwa email mpya
        let activation = null;
        if (emailChanged) {
            activation = await issueActivation(user);
        }

        // Audit log
        await prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'update_user',
                entityType: 'user',
                entityId: String(user.id),
                details: {
                    changes: Object.keys(updateData),
                    ...(activation && { activationResentToNewEmail: true, emailSent: activation.emailSent })
                },
                ipAddress: req.ip || 'unknown'
            }
        });

        res.json({
            message: activation
                ? (activation.emailSent
                    ? 'User updated. A new activation email was sent to the new address.'
                    : 'User updated, but the activation email could not be sent. Use "Resend activation".')
                : 'User updated successfully!',
            ...(activation && { emailSent: activation.emailSent }),
            user
        });

    } catch (err) {
        console.error('❌ Update user error:', err);
        res.status(500).json({ error: 'Failed to update user.' });
    }
}

// ================================================================
// DELETE USER
// DELETE /api/users/:id
// ================================================================
async function deleteUser(req, res) {
    try {
        const { id } = req.params;

        // Check user exists
        const user = await prisma.user.findUnique({
            where: { id: parseInt(id) }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        // Prevent self-deletion
        if (parseInt(id) === req.user.userId) {
            return res.status(400).json({ error: 'Cannot delete your own account.' });
        }

        // Delete user
        await prisma.user.delete({
            where: { id: parseInt(id) }
        });

        // Audit log
        await prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'delete_user',
                entityType: 'user',
                entityId: String(id),
                details: { email: user.email, role: user.role },
                ipAddress: req.ip || 'unknown'
            }
        });

               res.json({ message: 'User deleted successfully.' });

    } catch (err) {
        console.error('❌ Delete user error:', err);
        res.status(500).json({ error: 'Failed to delete user.' });
    }
}
// ================================================================
// UPDATE OWN PROFILE
// PUT /api/users/me
// ================================================================
async function updateOwnProfile(req, res) {
    try {
        console.log('');
        console.log('═══════════════════════════════════════');
        console.log('📥 UPDATE OWN PROFILE');
        console.log('User ID:', req.user.userId);
        console.log('Body keys:', Object.keys(req.body));
        console.log('Phone:', req.body.phone);
        console.log('ProfilePic length:', req.body.profilePic ? req.body.profilePic.length : 'null');
        console.log('═══════════════════════════════════════');

        const userId = req.user.userId;
        const { phone, profilePic } = req.body;

        // Build update data - only allow phone and profilePic
        const updateData = {};
        if (phone !== undefined) updateData.phone = phone;
        if (profilePic !== undefined) updateData.profilePic = profilePic;

        if (Object.keys(updateData).length === 0) {
            return res.status(400).json({ error: 'No valid fields to update.' });
        }

        console.log('📝 Update data:', Object.keys(updateData));

        // Update user
        const user = await prisma.user.update({
            where: { id: userId },
            data: updateData,
            select: {
                id: true,
                employeeId: true,
                email: true,
                fullName: true,
                role: true,
                department: true,
                phone: true,
                profilePic: true,
                status: true
            }
        });

        console.log('✅ User updated. Phone now:', user.phone);
        console.log('');

        // Audit log
        await prisma.auditLog.create({
            data: {
                userId,
                action: 'update_own_profile',
                entityType: 'user',
                entityId: String(userId),
                details: { changes: Object.keys(updateData) },
                ipAddress: req.ip || 'unknown'
            }
        });

        res.json({
            message: 'Profile updated successfully!',
            user
        });

    } catch (err) {
        console.error('❌ Update own profile error:', err);
        res.status(500).json({ error: 'Failed to update profile.' });
    }
}

// ================================================================
// RESEND ACTIVATION (SuperAdmin) — kwa mtumiaji aliye Pending tu
// POST /api/users/:id/resend-activation
// ================================================================
async function resendActivation(req, res) {
    try {
        const id = parseInt(req.params.id);
        const user = await prisma.user.findUnique({ where: { id } });

        if (!user) return res.status(404).json({ error: 'User not found.' });
        if (user.status !== 'Pending') {
            return res.status(400).json({ error: 'This account is already activated.' });
        }

        const activation = await issueActivation(user);

        await prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'activation_resent',
                entityType: 'user',
                entityId: String(user.id),
                details: { email: user.email, emailSent: activation.emailSent },
                ipAddress: req.ip || 'unknown'
            }
        });

        if (!activation.emailSent) {
            return res.status(502).json({ error: 'The email could not be sent. Check the email service and try again.' });
        }
        res.json({ message: `Activation email sent to ${user.email}.`, expiresAt: activation.expiresAt });

    } catch (err) {
        console.error('❌ Resend activation error:', err);
        res.status(500).json({ error: 'Failed to resend activation.' });
    }
}

// ================================================================
// MAOMBI YA PASSWORD (SuperAdmin)
// ================================================================
async function listPasswordRequests(req, res) {
    try {
        const users = await prisma.user.findMany({
            where: {
                resetRequestedAt: { not: null },
                status: { not: 'Inactive' },
                OR: [{ status: 'Pending' }, { activationTokenHash: null }, { activationExpiresAt: { lt: new Date() } }]
            },
            select: { id: true, fullName: true, email: true, role: true, department: true, resetRequestedAt: true },
            orderBy: { resetRequestedAt: 'asc' }
        });
        res.json(users.map(({ resetRequestedAt, ...u }) => ({ ...u, userId: u.id, createdAt: resetRequestedAt })));
    } catch (err) {
        console.error('❌ List password requests error:', err);
        res.status(500).json({ error: 'Failed to fetch password requests.' });
    }
}

// Pending anapata link ya activation; Active anapata link ya reset
async function sendResetLink(req, res) {
    try {
        const user = await prisma.user.findUnique({ where: { id: parseInt(req.params.id) || 0 } });
        if (!user) return res.status(404).json({ error: 'User not found.' });
        if (user.status === 'Inactive') return res.status(400).json({ error: 'This account is disabled.' });

        const result = user.status === 'Pending' ? await issueActivation(user) : await issuePasswordReset(user);

        await prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'password_reset_link_sent',
                entityType: 'user',
                entityId: String(user.id),
                details: { email: user.email, emailSent: result.emailSent },
                ipAddress: req.ip || 'unknown'
            }
        });

        // Email ikishindikana ombi linabaki ili ujaribu tena
        if (!result.emailSent) {
            return res.status(502).json({ error: 'The email could not be sent. Check the email service and try again.' });
        }
        if (user.status === 'Pending') {
            await prisma.user.update({ where: { id: user.id }, data: { resetRequestedAt: null } });
        }
        res.json({ message: `Link sent to ${user.email}.`, expiresAt: result.expiresAt });
    } catch (err) {
        console.error('❌ Send reset link error:', err);
        res.status(500).json({ error: 'Failed to send the link.' });
    }
}

async function dismissPasswordRequest(req, res) {
    try {
        const id = parseInt(req.params.id) || 0;
        const { count } = await prisma.user.updateMany({ where: { id }, data: { resetRequestedAt: null } });
        if (!count) return res.status(404).json({ error: 'User not found.' });

        await prisma.auditLog.create({
            data: {
                userId: req.user.userId,
                action: 'password_reset_dismissed',
                entityType: 'user',
                entityId: String(id),
                ipAddress: req.ip || 'unknown'
            }
        });
        res.json({ message: 'Request dismissed.' });
    } catch (err) {
        console.error('❌ Dismiss password request error:', err);
        res.status(500).json({ error: 'Failed to dismiss the request.' });
    }
}

module.exports = {
    listPasswordRequests,
    sendResetLink,
    dismissPasswordRequest,
    resendActivation,
    listUsers,
    getUser,
    createUser,
    updateUser,
    deleteUser,
    updateOwnProfile
};