import axios from 'axios';
import { createId, enqueueOfflineRequest, shouldQueueRequest } from './offlineOutbox';

// On Vercel: use relative URL (same domain, /api routes to backend)
// Locally: use localhost:5000
const baseURL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL + '/api'
  : (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:5000/api'
    : '/api';

const api = axios.create({ baseURL, timeout: 10000 }); // 10s timeout

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const stored = localStorage.getItem('smunite_user') || sessionStorage.getItem('smunite_user');
  const user = JSON.parse(stored || 'null');
  if (user?.token) {
    config.headers.Authorization = `Bearer ${user.token}`;
  }
  if (['post', 'put', 'patch', 'delete'].includes(config.method?.toLowerCase())
    && !config.headers.get?.('Idempotency-Key')
    && !config.headers['Idempotency-Key']) {
    config.headers['Idempotency-Key'] = createId();
  }
  return config;
});

// Redirect to login on 401 (but not during the login request itself)
api.interceptors.response.use(
  (res) => res,
  async (err) => {
    if (err.config && !err.response && shouldQueueRequest(err.config)) {
      try {
        const item = await enqueueOfflineRequest(err.config);
        if (item) {
          return {
            data: { offlineQueued: true, outboxId: item.id },
            status: 202,
            statusText: 'Accepted for offline sync',
            headers: {},
            config: err.config,
            request: err.request,
          };
        }
      } catch (queueError) {
        console.error('Unable to queue the offline change:', queueError);
        return Promise.reject(queueError);
      }
    }

    const isLoginRequest = err.config?.url?.includes('/auth/login');
    if (err.response?.status === 401 && !isLoginRequest) {
      localStorage.removeItem('smunite_user');
      sessionStorage.removeItem('smunite_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;
