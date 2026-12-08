import api from '../../../services/api';

export const getYoutubeStatus = async () => (await api.get('/youtube/status')).data.data;

/** Returns the Google consent URL to send the browser to. */
export const getConnectUrl = async () => (await api.get('/youtube/connect')).data.data.url;

export const disconnectChannel = async (id) => (await api.delete(`/youtube/connections/${id}`)).data;

export const listChannelBroadcasts = async (params) => (await api.get('/youtube/broadcasts', { params })).data.data;

// ---- Phase 4
/** Scan for new uploads, then check every due replay. Returns { discovery, archive }. */
export const syncNow = async () => (await api.post('/youtube/sync')).data.data;

export const getPushStatus = async () => (await api.get('/youtube/push')).data.data;

export const subscribePush = async () => (await api.post('/youtube/push/subscribe')).data;
