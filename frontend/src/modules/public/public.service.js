import axios from 'axios';

// Public pages never send the admin token, so visitors and logged-in admins see the same public view.
const publicApi = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL || '/api', timeout: 15000 });

export const listPublicTournaments = async () => (await publicApi.get('/tournaments')).data.data;

export const listTournamentMatches = async (tournamentId, params = {}) =>
  (await publicApi.get(`/tournaments/${tournamentId}/matches`, { params: { limit: 200, ...params } })).data.data;

export const getMatchByCode = async (code) => (await publicApi.get(`/matches/code/${encodeURIComponent(code)}`)).data.data;

export const listPublishedVideos = async (matchId) => (await publicApi.get(`/matches/${matchId}/videos`)).data.data;
