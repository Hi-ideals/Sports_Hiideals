import bcrypt from 'bcryptjs';
import ApiError from '../../utils/ApiError.js';
import * as UserModel from './user.model.js';
import { logAudit } from '../audit/audit.service.js';

export const list = () => UserModel.findAll();

export const create = async (req, { name, email, password, role }) => {
  if (await UserModel.findByEmailWithHash(email)) throw ApiError.conflict('A user with this email already exists');
  const user = await UserModel.create({ name, email, role, passwordHash: await bcrypt.hash(password, 12) });
  await logAudit({ req, action: 'user.create', entityType: 'user', entityId: user.id, newValues: { name, email, role } });
  return user;
};

export const update = async (req, id, { password, ...fields }) => {
  const existing = await UserModel.findById(id);
  if (!existing) throw ApiError.notFound('User not found');

  // Never leave the system without an active admin.
  const losingAdmin =
    existing.role === 'admin' && existing.is_active && (fields.role === 'operator' || fields.is_active === false);
  if (losingAdmin && (await UserModel.countActiveAdmins()) <= 1) {
    throw ApiError.badRequest('At least one active admin account is required');
  }

  if (password) await UserModel.updatePassword(id, await bcrypt.hash(password, 12));
  const user = Object.keys(fields).length ? await UserModel.update(id, fields) : existing;

  await logAudit({
    req,
    action: 'user.update',
    entityType: 'user',
    entityId: id,
    oldValues: { role: existing.role, is_active: existing.is_active, name: existing.name },
    newValues: { ...fields, ...(password && { password: '[changed]' }) },
  });
  return user;
};
