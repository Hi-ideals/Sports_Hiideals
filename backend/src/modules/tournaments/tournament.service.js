import ApiError from '../../utils/ApiError.js';
import { slugify } from '../../utils/helpers.js';
import { withTransaction } from '../../config/db.js';
import * as TournamentModel from './tournament.model.js';
import { logAudit } from '../audit/audit.service.js';

const uniqueSlug = async (base, excludeId) => {
  let slug = base;
  for (let i = 2; await TournamentModel.slugExists(slug, excludeId); i += 1) slug = `${base}-${i}`;
  return slug;
};

const friendlyDuplicate = (err) =>
  err.code === '23505' && err.constraint?.includes('code_prefix')
    ? ApiError.conflict('Another tournament already uses this match code prefix')
    : err;

export const list =(filters, isStaff) => TournamentModel.findAll({ ...filters, includeDrafts: isStaff });

/** Accepts a numeric id or a slug. Draft tournaments are visible to staff only. */
export const getOne = async (idOrSlug, isStaff) => {
  const t = /^\d+$/.test(String(idOrSlug))
    ? await TournamentModel.findById(Number(idOrSlug))
    : await TournamentModel.findBySlug(idOrSlug);
  if (!t || (t.status === 'draft' && !isStaff)) throw ApiError.notFound('Tournament not found');
  return t;
};

export const create = async (req, data) => {
  const slug = await uniqueSlug(data.slug || slugify(data.name));
  const tournament = await TournamentModel.create({ ...data, slug }).catch((err) => {
    throw friendlyDuplicate(err);
  });
  await logAudit({ req, action: 'tournament.create', entityType: 'tournament', entityId: tournament.id, newValues: data });
  return tournament;
};

export const update = async (req, id, data) => {
  const existing = await TournamentModel.findById(id);
  if (!existing) throw ApiError.notFound('Tournament not found');

  // Match codes (e.g. BT2026-M01) are used in YouTube titles, so the prefix is
  // locked once fixtures exist.
  if (data.code_prefix && data.code_prefix !== existing.code_prefix && existing.match_count > 0) {
    throw ApiError.badRequest('Code prefix cannot be changed after fixtures have been created');
  }
  if (data.slug && data.slug !== existing.slug) data.slug = await uniqueSlug(data.slug, id);

  const updated = await TournamentModel.update(id, data).catch((err) => {
    throw friendlyDuplicate(err);
  });
  await logAudit({
    req,
    action: 'tournament.update',
    entityType: 'tournament',
    entityId: id,
    oldValues: Object.fromEntries(Object.keys(data).map((k) => [k, existing[k]])),
    newValues: data,
  });
  return updated;
};

export const remove = async (req, id) => {
  const existing = await TournamentModel.findById(id);
  if (!existing) throw ApiError.notFound('Tournament not found');
  if ((await TournamentModel.countStartedMatches(id)) > 0) {
    throw ApiError.badRequest('Cannot delete a tournament that has live or completed matches. Archive it instead.');
  }
  await withTransaction(async (client) => {
    await client.query('DELETE FROM matches WHERE tournament_id = $1', [id]);
    await client.query('DELETE FROM tournaments WHERE id = $1', [id]);
    await logAudit(
      { req, action: 'tournament.delete', entityType: 'tournament', entityId: id, oldValues: existing },
      client,
    );
  });
};
