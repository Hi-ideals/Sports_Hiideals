import api from '../../../services/api';

export const getJobsStatus = async () => (await api.get('/system/jobs')).data.data;

export const runJobNow = async (name) => (await api.post(`/system/jobs/${name}/run`)).data.data;
