import { Router } from 'express';
import * as AuthController from './auth.controller.js';
import validate from '../../middlewares/validate.js';
import { authenticate } from '../../middlewares/auth.js';
import { loginLimiter } from '../../middlewares/security.js';
import { loginSchema, changePasswordSchema } from './auth.validation.js';

const router = Router();

router.post('/login', loginLimiter, validate(loginSchema), AuthController.login);
router.get('/me', authenticate, AuthController.me);
router.post('/change-password', authenticate, validate(changePasswordSchema), AuthController.changePassword);

export default router;
