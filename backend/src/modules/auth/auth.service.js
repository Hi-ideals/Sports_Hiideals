import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import env from '../../config/env.js';
import ApiError from '../../utils/ApiError.js';
import * as UserModel from '../users/user.model.js';

const signToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, env.jwt.secret, { expiresIn: env.jwt.expiresIn });

export const login = async ({ email, password }) => {
  const user = await UserModel.findByEmailWithHash(email);
  // Same message for unknown email and wrong password to avoid account enumeration.
  const valid = user && (await bcrypt.compare(password, user.password_hash));
  if (!valid) throw ApiError.unauthorized('Invalid email or password');
  if (!user.is_active) throw ApiError.forbidden('This account has been disabled');

  await UserModel.touchLastLogin(user.id);
  return {
    token: signToken(user),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  };
};

export const changePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await UserModel.findByIdWithHash(userId);
  if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
    throw ApiError.badRequest('Current password is incorrect');
  }
  await UserModel.updatePassword(userId, await bcrypt.hash(newPassword, 12));
};
