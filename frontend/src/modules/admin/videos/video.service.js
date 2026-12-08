import api from '../../../services/api';

export const listVideos = async (matchId) => (await api.get(`/matches/${matchId}/videos`)).data.data;

export const linkVideo = async (matchId, payload) => (await api.post(`/matches/${matchId}/videos`, payload)).data.data;

export const refreshVideo = async (matchId, id) => (await api.post(`/matches/${matchId}/videos/${id}/refresh`)).data.data;

export const unlinkVideo = async (matchId, id) => (await api.delete(`/matches/${matchId}/videos/${id}`)).data;

// ---- Phase 4: publishing controls
export const unpublishVideo = async (matchId, id) => (await api.post(`/matches/${matchId}/videos/${id}/unpublish`)).data.data;

export const retryVideo = async (matchId, id) => (await api.post(`/matches/${matchId}/videos/${id}/retry`)).data.data;

// ---- Phase 4: replay queues across all matches
export const getQueueSummary = async () => (await api.get('/videos/summary')).data.data;

/** Returns { data, meta } */
export const listQueue = async (params) => {
  const res = await api.get('/videos', { params });
  return { data: res.data.data, meta: res.data.meta };
};

export const mapVideo = async (id, payload) => (await api.post(`/videos/${id}/map`, payload)).data.data;

export const setVideoIgnored = async (id, ignored) => (await api.post(`/videos/${id}/ignore`, { ignored })).data.data;
