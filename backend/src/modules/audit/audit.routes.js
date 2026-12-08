import { Router } from 'express';
import { z } from 'zod';
import validate from '../../middlewares/validate.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { sendSuccess } from '../../utils/response.js';
import { listAuditLogs, auditFacets, exportAuditCsv, logAudit } from './audit.service.js';

// Mounted at /api/audit-logs. Admin only: the trail includes IPs and before/after values.
const router = Router();
const adminOnly = [authenticate, authorize('admin')];

const filters = z.object({
  action: z.string().trim().max(60).optional(),
  entity_type: z.string().trim().max(40).optional(),
  entity_id: z.coerce.number().int().positive().optional(),
  user_id: z.coerce.number().int().positive().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

router.get('/facets', adminOnly, async (_req, res) => sendSuccess(res, await auditFacets()));

router.get('/export.csv', adminOnly, validate(filters, 'query'), async (req, res) => {
  const csv = await exportAuditCsv(req.validatedQuery);
  await logAudit({ req, action: 'audit.export', entityType: 'audit_log', newValues: { filters: req.validatedQuery } });
  res
    .type('text/csv')
    .set('Content-Disposition', `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`)
    .send(`\uFEFF${csv}`);
});

router.get('/', adminOnly, validate(filters, 'query'), async (req, res) => {
  const { data, meta } = await listAuditLogs(req.validatedQuery);
  sendSuccess(res, data, { meta });
});

export default router;
