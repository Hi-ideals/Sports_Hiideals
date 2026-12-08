import { Router } from 'express';
import * as SystemController from './system.controller.js';
import { authenticate, authorize } from '../../middlewares/auth.js';

const router = Router();

router.get('/jobs', authenticate, SystemController.jobs);
router.post('/jobs/:name/run', authenticate, authorize('admin', 'operator'), SystemController.runNow);

export default router;
