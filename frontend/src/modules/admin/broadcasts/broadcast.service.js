import api from '../../../services/api';

export const listBroadcasts = async (matchId) => (await api.get(`/matches/${matchId}/broadcasts`)).data.data;

export const linkBroadcast = async (matchId, payload) => (await api.post(`/matches/${matchId}/broadcasts`, payload)).data.data;

export const refreshBroadcast = async (matchId, id) =>
  (await api.post(`/matches/${matchId}/broadcasts/${id}/refresh`)).data.data;

export const makePrimaryBroadcast = async (matchId, id) =>
  (await api.post(`/matches/${matchId}/broadcasts/${id}/primary`)).data.data;

export const unlinkBroadcast = async (matchId, id) => (await api.delete(`/matches/${matchId}/broadcasts/${id}`)).data;
