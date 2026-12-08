import ApiError from '../../utils/ApiError.js';
import * as TeamModel from './team.model.js';
import * as TournamentModel from '../tournaments/tournament.model.js';
import { logAudit } from '../audit/audit.service.js';

const ensureTournament = async (tournamentId) => {
  const t = await TournamentModel.findById(tournamentId);
  if (!t) throw ApiError.notFound('Tournament not found');
  return t;
};

const friendlyDuplicate = (err) => {
  if (err.code === '23505') {
    const field = err.constraint?.includes('short') ? 'short name' : 'name';
    return ApiError.conflict(`A team with this ${field} already exists in the tournament`);
  }
  return err;
};

export const listByTournament = async (tournamentId) => {
  await ensureTournament(tournamentId);
  return TeamModel.findByTournament(tournamentId);
};

export const create = async (req, tournamentId, data) => {
  await ensureTournament(tournamentId);
  try {
    const team = await TeamModel.create(tournamentId, data);
    await logAudit({ req, action: 'team.create', entityType: 'team', entityId: team.id, newValues: data });
    return team;
  } catch (err) {
    throw friendlyDuplicate(err);
  }
};

export const update = async (req, id, data) => {
  const existing = await TeamModel.findById(id);
  if (!existing) throw ApiError.notFound('Team not found');
  try {
    const team = await TeamModel.update(id, data);
    await logAudit({
      req,
      action: 'team.update',
      entityType: 'team',
      entityId: id,
      oldValues: Object.fromEntries(Object.keys(data).map((k) => [k, existing[k]])),
      newValues: data,
    });
    return team;
  } catch (err) {
    throw friendlyDuplicate(err);
  }
};

export const remove = async (req, id) => {
  const existing = await TeamModel.findById(id);
  if (!existing) throw ApiError.notFound('Team not found');
  if (existing.match_count > 0) {
    throw ApiError.badRequest(`This team is used in ${existing.match_count} fixture(s). Remove those fixtures first.`);
  }
  await TeamModel.remove(id);
  await logAudit({ req, action: 'team.delete', entityType: 'team', entityId: id, oldValues: existing });
};
