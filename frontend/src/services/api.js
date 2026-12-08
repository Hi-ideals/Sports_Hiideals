import axios from 'axios';

export const TOKEN_KEY = 'hi_cricket_token';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Session expired: clear the token and send the user back to the login page.
    if (error.response?.status === 401 && localStorage.getItem(TOKEN_KEY)) {
      localStorage.removeItem(TOKEN_KEY);
      if (window.location.pathname.startsWith('/admin')) window.location.assign('/admin/login');
    }
    return Promise.reject(error);
  },
);

/** Turn an axios error into a readable message (includes field validation details). */
export const getErrorMessage = (error, fallback = 'Something went wrong') => {
  const data = error?.response?.data;
  if (!data) return error?.message === 'Network Error' ? 'Cannot reach the server' : fallback;
  if (Array.isArray(data.details) && data.details.length) {
    return data.details.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message)).join('\n');
  }
  return data.message || fallback;
};

/** Field errors keyed by field name, for showing under form inputs. */
export const getFieldErrors = (error) => {
  const details = error?.response?.data?.details;
  if (!Array.isArray(details)) return {};
  return Object.fromEntries(details.filter((d) => d.field).map((d) => [d.field, d.message]));
};

export default api;
