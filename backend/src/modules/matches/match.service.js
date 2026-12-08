import ApiError from '../../utils/ApiError.js';
import { withTransaction } from '../../config/db.js';
import { buildMatchCode } from '../../utils/helpers.js';
import * as MatchModel from './match.model.js';
import * as TournamentModel from '../tournaments/tournament.model.js';
import * as TeamModel from '../teams/team.model.js';
import { logAudit } from '../audit/audit.service.js';
import { MATCH_STATUS, ADMIN_ONLY_STATUSES, STATUS_GROUPS } from './match.constants.js';
import * as Lifecycle from './matchLifecycle.service.js';

/**
 * Public visitors never see FAILED / UNMATCHED or the internal reason.
 * Such a match is shown as UPCOMING (not started yet) or ENDED (time has passed).
 */
const embedUrl = (videoId) => `https://www.youtube.com/embed/${videoId}`;
const watchUrl = (videoId) => `https://www.youtube.com/watch?v=${videoId}`;

/**
 * What the public match page should play (FR-06, FR-07, FR-13, FR-15).
 * - LIVE: the primary broadcast's video, unless YouTube says it is private.
 * - REPLAY_AVAILABLE: the published full replay (Phase 4 publishes it after readiness checks).
 * Anything else: no player.
 */
export const buildPlayer = (m) => {
  const b = m.primary_broadcast;
  if (m.match_status === MATCH_STATUS.LIVE && b?.youtube_video_id && b.privacy_status !== 'private') {
    return { mode: 'live', youtube_video_id: b.youtube_video_id, embed_url: embedUrl(b.youtube_video_id), watch_url: watchUrl(b.youtube_video_id) };
  }
  if (m.match_status === MATCH_STATUS.REPLAY_AVAILABLE && m.replay?.youtube_video_id) {
    const id = m.replay.youtube_video_id;
    return { mode: 'replay', youtube_video_id: id, embed_url: embedUrl(id), watch_url: watchUrl(id), duration_seconds: m.replay.duration_seconds };
  }
  return null;
};

const toPublic = (m) => {
  const { status_reason, broadcast_count, video_count, tournament_status, primary_broadcast, replay, scorecard, ...rest } = m;
  if (ADMIN_ONLY_STATUSES.includes(m.match_status)) {
    rest.match_status = new Date(m.scheduled_at) > new Date() ? MATCH_STATUS.UPCOMING : MATCH_STATUS.ENDED;
  }
  rest.player = ADMIN_ONLY_STATUSES.includes(m.match_status) ? null : buildPlayer(m);
  rest.scorecard = scorecard?.scorecard_url || scorecard?.result_text ? { scorecard_url: scorecard.scorecard_url, result_text: scorecard.result_text } : null;
  return rest;
};

const toStaff = (m) => ({ ...m, player: buildPlayer(m) });

const ensureTournament = async (id) => {
  const t = await TournamentModel.findById(id);
  if (!t) throw ApiError.notFound('Tournament not found');
  return t;
};

const ensureTeamsInTournament = async (tournamentId, teamIds) => {
  for (const teamId of teamIds) {
    const team = await TeamModel.findById(teamId);
    if (!team || team.tournament_id !== tournamentId) {
      throw ApiError.badRequest(`Team ${teamId} does not belong to this tournament`);
    }
  }
};

const duplicateNumber = (err) =>
  err.code === '23505' ? ApiError.conflict('A fixture with this match number already exists in the tournament') : err;

// ------------------------------------------------------------------ queries

export const list = async (filters, isStaff) => {
  const page = filters.page || 1;
  const limit = filters.limit || 100;
  let statuses = filters.status;
  if (filters.group) statuses = STATUS_GROUPS[filters.group];
  if (!isStaff && statuses) statuses = statuses.filter((s) => !ADMIN_ONLY_STATUSES.includes(s));

  const { rows, total } = await MatchModel.findAll({
    ...filters,
    statuses,
    includeDrafts: isStaff,
    limit,
    offset: (page - 1) * limit,
  });
  return {
    data: isStaff ? rows.map(toStaff) : rows.map(toPublic),
    meta: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

export const getOne = async (id, isStaff) => {
  const match = await MatchModel.findById(id);
  if (!match || (!isStaff && match.tournament_status === 'draft')) throw ApiError.notFound('Match not found');
  return isStaff ? toStaff(match) : toPublic(match);
};

export const getByCode = async (code, isStaff) => {
  const match = await MatchModel.findByCode(code);
  if (!match || (!isStaff && match.tournament_status === 'draft')) throw ApiError.notFound('Match not found');
  return isStaff ? toStaff(match) : toPublic(match);
};

export const summary = (tournamentId) => MatchModel.statusSummary(tournamentId);

// ---------------------------------------------------------------- mutations

const insertFixture = async (client, tournament, fixture) => {
  const matchNumber = fixture.match_number ?? (await MatchModel.nextMatchNumber(tournament.id, client));
  const id = await MatchModel.insert(
    {
      ...fixture,
      tournament_id: tournament.id,
      match_number: matchNumber,
      match_code: buildMatchCode(tournament.code_prefix, matchNumber),
      venue: fixture.venue ?? tournament.venue,
    },
    client,
  );
  return id;
};

export const create = async (req, data) => {
  const tournament = await ensureTournament(data.tournament_id);
  await ensureTeamsInTournament(tournament.id, [data.team_a_id, data.team_b_id]);
  try {
    const match = await withTransaction(async (client) => {
      const id = await insertFixture(client, tournament, data);
      const created = await MatchModel.findById(id, client);
      await logAudit(
        { req, action: 'match.create', entityType: 'match', entityId: id, newValues: { ...data, match_code: created.match_code } },
        client,
      );
      return created;
    });
    return match;
  } catch (err) {
    throw duplicateNumber(err);
  }
};

/** Create many fixtures in one transaction (all or nothing). */
export const bulkCreate = async (req, { tournament_id, fixtures }) => {
  const tournament = await ensureTournament(tournament_id);
  const teamIds = [...new Set(fixtures.flatMap((f) => [f.team_a_id, f.team_b_id]))];
  await ensureTeamsInTournament(tournament.id, teamIds);
  try {
    return await withTransaction(async (client) => {
      const created = [];
      for (const fixture of fixtures) created.push(await insertFixture(client, tournament, fixture));
      await logAudit(
        { req, action: 'match.bulk_create', entityType: 'tournament', entityId: tournament.id, newValues: { count: created.length } },
        client,
      );
      return { created: created.length, ids: created };
    });
  } catch (err) {
    throw duplicateNumber(err);
  }
};

export const update = async (req, id, data) => {
  const existing = await MatchModel.findById(id);
  if (!existing) throw ApiError.notFound('Match not found');

  const fields = { ...data };
  if (fields.team_a_id || fields.team_b_id) {
    const a = fields.team_a_id ?? existing.team_a_id;
    const b = fields.team_b_id ?? existing.team_b_id;
    if (a === b) throw ApiError.badRequest('Team A and Team B must be different');
    await ensureTeamsInTournament(existing.tournament_id, [a, b]);
  }

  // The match code is a stable external identifier (used in YouTube titles).
  // It may only change while the fixture is untouched by any broadcast.
  if (fields.match_number && fields.match_number !== existing.match_number) {
    if (existing.match_status !== MATCH_STATUS.UPCOMING || existing.broadcast_count > 0 || existing.video_count > 0) {
      throw ApiError.badRequest('Match number cannot change once a broadcast or video is linked or the match has started');
    }
    fields.match_code = buildMatchCode(existing.code_prefix, fields.match_number);
  }

  try {
    await MatchModel.update(id, fields);
  } catch (err) {
    throw duplicateNumber(err);
  }
  await logAudit({
    req,
    action: 'match.update',
    entityType: 'match',
    entityId: id,
    oldValues: Object.fromEntries(Object.keys(fields).map((k) => [k, existing[k]])),
    newValues: fields,
  });
  return MatchModel.findById(id);
};

/** Manual status override by an admin (exception handling). Always audited. */
export const updateStatus = async (req, id, { match_status, reason }) => {
  const existing = await MatchModel.findById(id);
  if (!existing) throw ApiError.notFound('Match not found');
  if (existing.match_status === match_status) return existing;

  await MatchModel.update(id, { match_status, status_reason: reason ?? null, status_changed_at: new Date() });
  await logAudit({
    req,
    action: 'match.status_override',
    entityType: 'match',
    entityId: id,
    oldValues: { match_status: existing.match_status },
    newValues: { match_status, reason },
  });
  return MatchModel.findById(id);
};

export const remove = async (req, id) => {
  const existing = await MatchModel.findById(id);
  if (!existing) throw ApiError.notFound('Match not found');
  if (existing.match_status !== MATCH_STATUS.UPCOMING || existing.broadcast_count > 0 || existing.video_count > 0) {
    throw ApiError.badRequest('Only upcoming fixtures with no linked broadcast or video can be deleted');
  }
  await MatchModel.remove(id);
  await logAudit({ req, action: 'match.delete', entityType: 'match', entityId: id, oldValues: existing });
};

// ------------------------------------------------------------ live operations

/** POST /api/matches/:id/live/confirm — operator/admin confirms the match is live. */
export const confirmLive = async (req, id) => {
  const match = await MatchModel.findById(id);
  if (!match) throw ApiError.notFound('Match not found');
  await Lifecycle.confirmLive(req, match);
  return toStaff(await MatchModel.findById(id));
};

/** POST /api/matches/:id/end/confirm — operator/admin confirms the broadcast has ended. */
export const confirmEnded = async (req, id) => {
  const match = await MatchModel.findById(id);
  if (!match) throw ApiError.notFound('Match not found');
  await Lifecycle.confirmEnded(req, match);
  return toStaff(await MatchModel.findById(id));
};

/** PUT /api/matches/:id/scorecard — scorecard link and result text shown on the match page. */
export const updateScorecard = async (req, id, data) => {
  const match = await MatchModel.findById(id);
  if (!match) throw ApiError.notFound('Match not found');
  await MatchModel.upsertScorecard(id, data);
  await logAudit({ req, action: 'match.scorecard_update', entityType: 'match', entityId: id, oldValues: match.scorecard, newValues: data });
  return toStaff(await MatchModel.findById(id));
};
