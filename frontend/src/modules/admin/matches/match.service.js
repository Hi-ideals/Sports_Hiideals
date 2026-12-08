import api from '../../../services/api';

/** Returns { data, meta } */
export const listMatches = async (params) => {
  const res = await api.get('/matches', { params });
  return { data: res.data.data, meta: res.data.meta };
};

export const getMatchSummary = async (tournamentId) =>
  (await api.get('/matches/summary', { params: tournamentId ? { tournament_id: tournamentId } : {} })).data.data;

export const createMatch = async (payload) => (await api.post('/matches', payload)).data.data;

export const updateMatch = async (id, payload) => (await api.put(`/matches/${id}`, payload)).data.data;

export const updateMatchStatus = async (id, payload) => (await api.patch(`/matches/${id}/status`, payload)).data.data;

export const deleteMatch = async (id) => (await api.delete(`/matches/${id}`)).data;

export const getMatch = async (id) => (await api.get(`/matches/${id}`)).data.data;

export const confirmLive = async (id) => (await api.post(`/matches/${id}/live/confirm`)).data.data;

export const confirmEnded = async (id) => (await api.post(`/matches/${id}/end/confirm`)).data.data;

export const saveScorecard = async (id, payload) => (await api.put(`/matches/${id}/scorecard`, payload)).data.data;
