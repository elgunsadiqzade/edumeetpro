import { create } from 'zustand';
import { api } from '../services/api';
import type { Role, User } from '../types';

type AuthState = {
  user?: User;
  token?: string;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, role: Role) => Promise<void>;
  loadMe: () => Promise<void>;
  logout: () => void;
};

export const useAuth = create<AuthState>((set) => ({
  user: undefined,
  token: localStorage.getItem('token') || undefined,
  loading: false,
  login: async (email, password) => {
    set({ loading: true });
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('token', data.token);
    set({ user: data.user, token: data.token, loading: false });
  },
  register: async (name, email, password, role) => {
    set({ loading: true });
    const { data } = await api.post('/auth/register', { name, email, password, role });
    localStorage.setItem('token', data.token);
    set({ user: data.user, token: data.token, loading: false });
  },
  loadMe: async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try { const { data } = await api.get('/auth/me'); set({ user: data.user, token }); } catch { localStorage.removeItem('token'); set({ user: undefined, token: undefined }); }
  },
  logout: () => { localStorage.removeItem('token'); set({ user: undefined, token: undefined }); }
}));
