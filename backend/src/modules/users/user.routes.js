import { Router } from 'express';
import * as UserController from './user.controller.js';
import validate from '../../middlewares/validate.js';
import { idParamSchema } from '../../utils/commonSchemas.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { createUserSchema, updateUserSchema } from './user.validation.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/', UserController.list);
router.post('/', validate(createUserSchema), UserController.create);
router.put('/:id', validate(idParamSchema, 'params'), validate(updateUserSchema), UserController.update);

export default router;
