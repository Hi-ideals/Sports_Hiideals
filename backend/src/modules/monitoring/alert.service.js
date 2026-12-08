/**
 * Admin alerts (SRS section 12: "alert admin", FR-16).
 *
 * An alert is identified by a stable key (e.g. "job.archive-check" or
 * "replay.stuck.17"). While it is open, raising it again only updates it.
 * The health-check job resolves alerts automatically once the problem is gone;
 * admins can also acknowledge or resolve them by hand.
 */
import env from '../../config/env.js';
import { query } from '../../config/db.js';
import ApiError from '../../utils/ApiError.js';
import { logAudit } from '../audit/audit.service.js';

const SEVERITY_RANK = { info: 0, warning: 1, critical: 2 };

/** Create or refresh an open alert. Returns { alert, isNew }. */
export const raiseAlert = async ({ key, severity = 'warning', category, title, message = null, entityType = null, entityId = null }) => {
  const { rows } = await query(
    `INSERT INTO alerts (alert_key, severity, category, title, message, entity_type, entity_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (alert_key) WHERE resolved_at IS NULL DO UPDATE SET
       severity     = EXCLUDED.severity,
       title        = EXCLUDED.title,
       message      = EXCLUDED.message,
       last_seen_at = NOW(),
       occurrences  = alerts.occurrences + 1
     RETURNING *, (xmax = 0) AS is_new`,
    [key, severity, category, title, message, entityType, entityId],
  );
  const alert = rows[0];
  if (alert.is_new && SEVERITY_RANK[severity] >= SEVERITY_RANK.warning) notify(alert);
  return { alert, isNew: alert.is_new };
};

/** Resolve one open alert by key (automatic resolution when userId is null). */
export const resolveAlert = (key, userId = null) =>
  query('UPDATE alerts SET resolved_at = NOW(), resolved_by = $2 WHERE alert_key = $1 AND resolved_at IS NULL', [key, userId]);

/**
 * Make the open alerts under these key prefixes match `desired` exactly:
 * raise every desired alert, auto-resolve every other open one.
 * Returns { raised, resolved } counts.
 */
export const syncAlerts = async (prefixes, desired) => {
  let raised = 0;
  for (const a of desired) {
    const { isNew } = await raiseAlert(a);
    if (isNew) raised += 1;
  }
  const keep = desired.map((a) => a.key);
  const { rowCount } = await query(
    `UPDATE alerts SET resolved_at = NOW()
      WHERE resolved_at IS NULL
        AND alert_key LIKE ANY($1)
        AND NOT (alert_key = ANY($2))`,
    [prefixes.map((p) => `${p}%`), keep],
  );
  return { raised, resolved: rowCount };
};

// ------------------------------------------------------------ optional webhook

/**
 * Best-effort POST to ALERT_WEBHOOK_URL for new warning / critical alerts.
 * The body works with Slack, Google Chat and Microsoft Teams incoming webhooks
 * ({ text }) and also carries the structured alert.
 */
const notify = (alert) => {
  if (!env.alerts.webhookUrl) return;
  const text = `[${alert.severity.toUpperCase()}] ${alert.title}${alert.message ? ` - ${alert.message}` : ''}`;
  fetch(env.alerts.webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, alert: { id: alert.id, key: alert.alert_key, severity: alert.severity, category: alert.category, title: alert.title, message: alert.message } }),
    signal: AbortSignal.timeout(5000),
  })
    .then((res) => {
      if (!res.ok) throw new Error(`webhook answered ${res.status}`);
      return query('UPDATE alerts SET notified_at = NOW() WHERE id = $1', [alert.id]);
    })
    .catch((err) => console.warn('[alerts] webhook failed:', err.message));
};

// ------------------------------------------------------------ admin API

export const summary = async () =>
  (
    await query(
      `SELECT COUNT(*) FILTER (WHERE resolved_at IS NULL)::int AS open,
              COUNT(*) FILTER (WHERE resolved_at IS NULL AND severity = 'critical')::int AS critical,
              COUNT(*) FILTER (WHERE resolved_at IS NULL AND severity = 'warning')::int AS warning,
              COUNT(*) FILTER (WHERE resolved_at IS NULL AND severity = 'info')::int AS info,
              COUNT(*) FILTER (WHERE resolved_at IS NULL AND acknowledged_at IS NULL AND severity <> 'info')::int AS unacknowledged
         FROM alerts`,
    )
  ).rows[0];

export const list = async ({ status, severity, category, page, limit }) => {
  const where = [];
  const params = [];
  if (status === 'open') where.push('a.resolved_at IS NULL');
  if (status === 'resolved') where.push('a.resolved_at IS NOT NULL');
  if (severity) {
    params.push(severity);
    where.push(`a.severity = $${params.length}`);
  }
  if (category) {
    params.push(category);
    where.push(`a.category = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = (await query(`SELECT COUNT(*)::int AS n FROM alerts a ${whereSql}`, params)).rows[0].n;
  params.push(limit, (page - 1) * limit);
  const { rows } = await query(
    `SELECT a.*, ua.name AS acknowledged_by_name, ur.name AS resolved_by_name
       FROM alerts a
       LEFT JOIN users ua ON ua.id = a.acknowledged_by
       LEFT JOIN users ur ON ur.id = a.resolved_by
       ${whereSql}
      ORDER BY (a.resolved_at IS NULL) DESC,
               CASE a.severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END,
               a.last_seen_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { data: rows, meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 } };
};

const findOpen = async (id) => {
  const alert = (await query('SELECT * FROM alerts WHERE id = $1', [id])).rows[0];
  if (!alert) throw ApiError.notFound('Alert not found');
  if (alert.resolved_at) throw ApiError.badRequest('This alert is already resolved');
  return alert;
};

export const acknowledge = async (req, id) => {
  const alert = await findOpen(id);
  await query('UPDATE alerts SET acknowledged_at = NOW(), acknowledged_by = $2 WHERE id = $1', [id, req.user.id]);
  await logAudit({ req, action: 'alert.acknowledge', entityType: 'alert', entityId: id, newValues: { key: alert.alert_key } });
};

/** Manual resolve. If the problem still exists, the next health check raises it again. */
export const resolve = async (req, id) => {
  const alert = await findOpen(id);
  await query('UPDATE alerts SET resolved_at = NOW(), resolved_by = $2 WHERE id = $1', [id, req.user.id]);
  await logAudit({ req, action: 'alert.resolve', entityType: 'alert', entityId: id, newValues: { key: alert.alert_key } });
};
