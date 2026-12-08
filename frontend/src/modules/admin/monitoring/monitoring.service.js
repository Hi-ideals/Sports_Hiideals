import api from '../../../services/api';

export const getHealth = async () => (await api.get('/system/health', { validateStatus: (s) => s === 200 || s === 503 })).data.data;

export const getQuota = async (days = 14) => (await api.get('/system/quota', { params: { days } })).data.data;

export const getAlertSummary = async () => (await api.get('/alerts/summary')).data.data;

/** Returns { data, meta } */
export const listAlerts = async (params) => {
  const res = await api.get('/alerts', { params });
  return { data: res.data.data, meta: res.data.meta };
};

export const acknowledgeAlert = async (id) => (await api.post(`/alerts/${id}/acknowledge`)).data;

export const resolveAlert = async (id) => (await api.post(`/alerts/${id}/resolve`)).data;

// ---- audit log (admin)
/** Returns { data, meta } */
export const listAuditLogs = async (params) => {
  const res = await api.get('/audit-logs', { params });
  return { data: res.data.data, meta: res.data.meta };
};

export const getAuditFacets = async () => (await api.get('/audit-logs/facets')).data.data;

/** Download the filtered audit log as CSV (uses the auth header, so not a plain link). */
export const downloadAuditCsv = async (params) => {
  const res = await api.get('/audit-logs/export.csv', { params, responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};
