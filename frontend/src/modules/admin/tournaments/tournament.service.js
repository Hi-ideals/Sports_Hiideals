import api from '../../../services/api';

export const listTournaments = async (params) => (await api.get('/tournaments', { params })).data.data;

export const getTournament = async (id) => (await api.get(`/tournaments/${id}`)).data.data;

export const createTournament = async (payload) => (await api.post('/tournaments', payload)).data.data;

export const updateTournament = async (id, payload) => (await api.put(`/tournaments/${id}`, payload)).data.data;

export const deleteTournament = async (id) => (await api.delete(`/tournaments/${id}`)).data;
