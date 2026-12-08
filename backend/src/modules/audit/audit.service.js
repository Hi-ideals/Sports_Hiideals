import { query } from '../../config/db.js';

/**
 * Record an admin action in audit_logs.
 * Pass a transaction client as `db` to write inside an existing transaction.
 */
export const logAudit = async (
  { req, action, entityType, entityId = null, oldValues = null, newValues = null },
  db = { query },
) => {
  await db.query(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_values, new_values, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      req?.user?.id ?? null,
      action,
      entityType,
      entityId,
      oldValues ? JSON.stringify(oldValues) : null,
      newValues ? JSON.stringify(newValues) : null,
      req?.ip ?? null,
    ],
  );
};

// ================================================================ audit log screen (Phase 5)

const buildWhere = ({ action, entity_type: entityType, entity_id: entityId, user_id: userId, from, to, search }) => {
  const where = [];
  const params = [];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (action) add(action.endsWith('.') ? 'a.action LIKE ?' : 'a.action = ?', action.endsWith('.') ? `${action}%` : action);
  if (entityType) add('a.entity_type = ?', entityType);
  if (entityId) add('a.entity_id = ?', entityId);
  if (userId) add('a.user_id = ?', userId);
  if (from) add('a.created_at >= ?', from);
  if (to) add('a.created_at <= ?', to);
  if (search) add('(a.old_values::text ILIKE ? OR a.new_values::text ILIKE $__ OR u.name ILIKE $__)', `%${search}%`);
  // the search term is used three times
  const sql = where.join(' AND ').replaceAll('$__', `$${params.length}`);
  return { whereSql: sql ? `WHERE ${sql}` : '', params };
};

const SELECT = `
  SELECT a.id, a.action, a.entity_type, a.entity_id, a.old_values, a.new_values, a.ip_address, a.created_at,
         a.user_id, u.name AS user_name, u.email AS user_email,
         CASE WHEN a.entity_type = 'match' THEN m.match_code END AS match_code
    FROM audit_logs a
    LEFT JOIN users u ON u.id = a.user_id
    LEFT JOIN matches m ON a.entity_type = 'match' AND m.id = a.entity_id`;

export const listAuditLogs = async (filters) => {
  const { page, limit } = filters;
  const { whereSql, params } = buildWhere(filters);
  const total = (await query(`SELECT COUNT(*)::int AS n FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ${whereSql}`, params)).rows[0].n;
  const { rows } = await query(
    `${SELECT} ${whereSql} ORDER BY a.created_at DESC, a.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit],
  );
  return { data: rows, meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 } };
};

/** Values for the filter dropdowns. */
export const auditFacets = async () => {
  const [actions, entities, users] = await Promise.all([
    query('SELECT action, COUNT(*)::int AS count FROM audit_logs GROUP BY action ORDER BY action'),
    query('SELECT entity_type, COUNT(*)::int AS count FROM audit_logs GROUP BY entity_type ORDER BY entity_type'),
    query(
      `SELECT u.id, u.name, COUNT(*)::int AS count FROM audit_logs a JOIN users u ON u.id = a.user_id
        GROUP BY u.id, u.name ORDER BY u.name`,
    ),
  ]);
  return { actions: actions.rows, entity_types: entities.rows, users: users.rows };
};

const csvCell = (v) => {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  // Quote, and neutralise spreadsheet formulas (CSV injection).
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replaceAll('"', '""')}"`;
};

/** CSV of the filtered log (max 10,000 rows, newest first). */
export const exportAuditCsv = async (filters) => {
  const { whereSql, params } = buildWhere(filters);
  const { rows } = await query(`${SELECT} ${whereSql} ORDER BY a.created_at DESC, a.id DESC LIMIT 10000`, params);
  const cols = ['id', 'created_at', 'user_name', 'user_email', 'action', 'entity_type', 'entity_id', 'match_code', 'ip_address', 'old_values', 'new_values'];
  const lines = [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(c === 'created_at' ? r[c]?.toISOString() : r[c])).join(','))];
  return lines.join('\r\n');
};
