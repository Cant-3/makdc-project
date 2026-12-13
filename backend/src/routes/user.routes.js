const express = require('express');
const router = express.Router();

const userController = require('../controllers/user.controller');
const { authenticate, requireRole, requireSuperAdmin, requireAnyRole } = require('../middleware/auth');
const {
    createUserSchema,
    updateUserSchema,
    updateOwnProfileSchema,
    validate
} = require('../validators/user.validator');

router.use(authenticate);

router.put('/me', validate(updateOwnProfileSchema), userController.updateOwnProfile);
router.get('/', requireAnyRole, userController.listUsers);

// Maombi ya password: Super Admin pekee (lazima yawe juu ya /:id)
const onlySuperAdmin = requireRole('SuperAdmin');
router.get('/password-requests', onlySuperAdmin, userController.listPasswordRequests);
router.post('/password-requests/:id/send-link', onlySuperAdmin, userController.sendResetLink);
router.delete('/password-requests/:id', onlySuperAdmin, userController.dismissPasswordRequest);
router.post('/:id/send-reset-link', onlySuperAdmin, userController.sendResetLink);

router.post('/', requireSuperAdmin, validate(createUserSchema), userController.createUser);
router.post('/:id/resend-activation', requireSuperAdmin, userController.resendActivation);

router.get('/:id', requireSuperAdmin, userController.getUser);
router.put('/:id', requireSuperAdmin, validate(updateUserSchema), userController.updateUser);
router.delete('/:id', requireSuperAdmin, userController.deleteUser);

module.exports = router;