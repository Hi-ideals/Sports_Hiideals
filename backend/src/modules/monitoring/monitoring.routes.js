import { Router } from 'express';
import { z } from 'zod';
import * as MonitoringController from './monitoring.controller.js';
import validate from '../../middlewares/validate.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { idParamSchema } from '../../utils/commonSchemas.js';

const staff = [authenticate, authorize('admin', 'operator')];
const adminOnly = [authenticate, authorize('admin')];

const quotaQuery = z.object({ days: z.coerce.number().int().min(1).max(90).default(14) });
const alertListQuery = z.object({
  status: z.enum(['open', 'resolved', 'all']).default('open'),
  severity: z.enum(['info', 'warning', 'critical']).optional(),
  category: z.string().trim().max(30).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

/** Mounted at /api/system (next to the jobs endpoints). */
export const systemMonitoringRouter = Router();
systemMonitoringRouter.get('/health', staff, MonitoringController.health);
systemMonitoringRouter.get('/quota', staff, validate(quotaQuery, 'query'), MonitoringController.quota);

/** Mounted at /api/alerts. */
export const alertRouter = Router();
alertRouter.get('/summary', staff, MonitoringController.alertSummary);
alertRouter.get('/', staff, validate(alertListQuery, 'query'), MonitoringController.listAlerts);
alertRouter.post('/:id/acknowledge', staff, validate(idParamSchema, 'params'), MonitoringController.acknowledgeAlert);
alertRouter.post('/:id/resolve', adminOnly, validate(idParamSchema, 'params'), MonitoringController.resolveAlert);
