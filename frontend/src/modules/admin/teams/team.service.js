import api from '../../../services/api';

export const listTeams = async (tournamentId) => (await api.get(`/tournaments/${tournamentId}/teams`)).data.data;

export const createTeam = async (tournamentId, payload) =>
  (await api.post(`/tournaments/${tournamentId}/teams`, payload)).data.data;

export const updateTeam = async (id, payload) => (await api.put(`/teams/${id}`, payload)).data.data;

export const deleteTeam = async (id) => (await api.delete(`/teams/${id}`)).data;
