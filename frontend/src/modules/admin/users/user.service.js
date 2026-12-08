import api from '../../../services/api';

export const listUsers = async () => (await api.get('/users')).data.data;

export const createUser = async (payload) => (await api.post('/users', payload)).data.data;

export const updateUser = async (id, payload) => (await api.put(`/users/${id}`, payload)).data.data;
