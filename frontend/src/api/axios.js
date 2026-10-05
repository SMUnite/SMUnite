import axios from 'axios';

const api = axios.create({
  baseURL: (import.meta.env.VITE_API_URL || 'http://localhost:5000') + '/api',
});

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const stored = localStorage.getItem('smunite_user') || sessionStorage.getItem('smunite_user');
  const user = JSON.parse(stored || 'null');
  if (user?.token) {
    config.headers.Authorization = `Bearer ${user.token}`;
  }
  return config;
});

// Redirect to login on 401 (but not during the login request itself)
api.interceptors.response.use(
  (res) => res,
  (err) => {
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
