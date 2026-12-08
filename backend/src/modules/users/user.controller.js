import * as UserService from './user.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

export const list = async (_req, res) => sendSuccess(res, await UserService.list());

export const create = async (req, res) => sendCreated(res, await UserService.create(req, req.body), 'User created');

export const update = async (req, res) =>
  sendSuccess(res, await UserService.update(req, Number(req.params.id), req.body), { message: 'User updated' });
