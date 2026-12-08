import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { query } from '../config/db.js';
import ApiError from '../utils/ApiError.js';

const getBearerToken = (req) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  return scheme === 'Bearer' && token ? token : null;
};

const resolveUser = async (token) => {
  let payload;
  try {
    payload = jwt.verify(token, env.jwt.secret);
  } catch {
    throw ApiError.unauthorized('Session expired or invalid. Please log in again.');
  }
  const { rows } = await query('SELECT id, name, email, role, is_active FROM users WHERE id = $1', [
    payload.sub,
  ]);
  const user = rows[0];
  if (!user || !user.is_active) throw ApiError.unauthorized('Account is disabled or no longer exists');
  return { id: user.id, name: user.name, email: user.email, role: user.role };
};

/** Require a valid Bearer token; attaches req.user = { id, name, email, role }. */
export const authenticate = async (req, _res, next) => {
  const token = getBearerToken(req);
  if (!token) throw ApiError.unauthorized();
  req.user = await resolveUser(token);
  next();
};

/** Attach req.user when a valid token is sent; otherwise continue as a public visitor. */
export const optionalAuth = async (req, _res, next) => {
  const token = getBearerToken(req);
  if (token) {
    try {
      req.user = await resolveUser(token);
    } catch {
      req.user = undefined;
    }
  }
  next();
};

/** Role-based authorization. Usage: authorize('admin') or authorize('admin', 'operator'). */
export const authorize =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) throw ApiError.unauthorized();
    if (!roles.includes(req.user.role)) throw ApiError.forbidden();
    next();
  };
