import axios from 'axios';

function resolveApiUrl() {
  const envApiUrl = import.meta.env.VITE_API_URL as string | undefined;
  if (envApiUrl && envApiUrl.trim().length > 0) return envApiUrl.trim().replace(/\/$/, '');

  // HTTPS dev mode uses Vite proxy: /api, /uploads and /socket.io stay on the same secure origin.
  // This avoids browser mixed-content blocks and allows camera permission on phones.
  if (window.location.protocol === 'https:') return '';

  // HTTP desktop/LAN mode calls backend directly.
  return `${window.location.protocol}//${window.location.hostname}:5000`;
}

export const API_URL = resolveApiUrl();
export const api = axios.create({ baseURL: `${API_URL}/api`, timeout: 30000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  response => response,
  error => {
    const message = error?.code === 'ECONNABORTED'
      ? 'Server cavabı gecikdi. Backend terminalında Server ready yazısını yoxlayın.'
      : error?.response?.data?.message || error?.message || 'Server bağlantı xətası';
    return Promise.reject(Object.assign(error, { friendlyMessage: message }));
  }
);
