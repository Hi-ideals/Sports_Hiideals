import * as AuthService from './auth.service.js';
import { sendSuccess } from '../../utils/response.js';

export const login = async (req, res) => {
  const result = await AuthService.login(req.body);
  sendSuccess(res, result, { message: 'Logged in successfully' });
};

export const me = async (req, res) => {
  sendSuccess(res, req.user);
};

export const changePassword = async (req, res) => {
  await AuthService.changePassword(req.user.id, req.body);
  sendSuccess(res, null, { message: 'Password updated' });
};
