import api from '../../../services/api';

export const login = async (email, password) => (await api.post('/auth/login', { email, password })).data.data;

export const me = async () => (await api.get('/auth/me')).data.data;

export const changePassword = async (currentPassword, newPassword) =>
  (await api.post('/auth/change-password', { currentPassword, newPassword })).data;
