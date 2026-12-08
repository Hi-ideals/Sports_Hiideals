import * as AlertService from './alert.service.js';
import { getHealth } from './health.service.js';
import { getQuotaState, quotaHistory } from './quota.service.js';
import { sendSuccess } from '../../utils/response.js';

export const health = async (_req, res) => {
  const report = await getHealth();
  sendSuccess(res, report, { status: report.status === 'down' ? 503 : 200 });
};

export const quota = async (req, res) =>
  sendSuccess(res, { today: await getQuotaState(), history: await quotaHistory(req.validatedQuery?.days ?? 14) });

export const alertSummary = async (_req, res) => sendSuccess(res, await AlertService.summary());

export const listAlerts = async (req, res) => {
  const { data, meta } = await AlertService.list(req.validatedQuery);
  sendSuccess(res, data, { meta });
};

export const acknowledgeAlert = async (req, res) => {
  await AlertService.acknowledge(req, Number(req.params.id));
  sendSuccess(res, null, { message: 'Alert acknowledged' });
};

export const resolveAlert = async (req, res) => {
  await AlertService.resolve(req, Number(req.params.id));
  sendSuccess(res, null, { message: 'Alert resolved. It comes back at the next health check if the problem remains.' });
};
