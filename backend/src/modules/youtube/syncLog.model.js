import { query } from '../../config/db.js';

export const insertSyncLog = ({ tournamentId = null, syncType, status, message = null, videosFound = 0, quotaUsed = 0, details = null }) =>
  query(
    `INSERT INTO youtube_sync_logs (tournament_id, sync_type, status, message, videos_found, quota_used, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [tournamentId, syncType, status, message, videosFound, quotaUsed, details ? JSON.stringify(details) : null],
  );

export const recentSyncLogs = async (limit = 20) =>
  (
    await query(
      `SELECT l.*, t.name AS tournament_name FROM youtube_sync_logs l
         LEFT JOIN tournaments t ON t.id = l.tournament_id
        ORDER BY l.created_at DESC LIMIT $1`,
      [limit],
    )
  ).rows;
