/**
 * ResearchGPT — Auth Store (Zustand)
 * JWT token, user info, login/logout with localStorage persistence.
 */

import { create } from 'zustand';
import axios from 'axios';

const API_BASE = '/api';

interface User {
  id: string;
  email: string;
  researchProfile: {
    expertiseAreas: string[];
    preferredOutputFormat: string;
    totalSessions: number;
    topicHistory: string[];
  };
}

interface AuthState {
  token: string | null;
  user: User | null;
  isLoading: boolean;
  error: string | null;

  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => void;
  clearError: () => void;
  hydrate: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  isLoading: false,
  error: null,

  hydrate: () => {
    const token = localStorage.getItem('rgpt_token');
    const userStr = localStorage.getItem('rgpt_user');
    if (token && userStr) {
      try {
        const user = JSON.parse(userStr);
        set({ token, user });
        axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      } catch {
        localStorage.removeItem('rgpt_token');
        localStorage.removeItem('rgpt_user');
      }
    }
  },

  login: async (email: string, password: string) => {
    set({ isLoading: true, error: null });
    try {
      const { data } = await axios.post(`${API_BASE}/auth/login`, { email, password });
      localStorage.setItem('rgpt_token', data.token);
      localStorage.setItem('rgpt_user', JSON.stringify(data.user));
      axios.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
      set({ token: data.token, user: data.user, isLoading: false });
    } catch (err: unknown) {
      const msg = axios.isAxiosError(err) ? err.response?.data?.error || 'Login failed' : 'Login failed';
      set({ error: msg, isLoading: false });
    }
  },

  register: async (email: string, password: string) => {
    set({ isLoading: true, error: null });
    try {
      const { data } = await axios.post(`${API_BASE}/auth/register`, { email, password });
      localStorage.setItem('rgpt_token', data.token);
      localStorage.setItem('rgpt_user', JSON.stringify(data.user));
      axios.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
      set({ token: data.token, user: data.user, isLoading: false });
    } catch (err: unknown) {
      const msg = axios.isAxiosError(err) ? err.response?.data?.error || 'Registration failed' : 'Registration failed';
      set({ error: msg, isLoading: false });
    }
  },

  logout: () => {
    localStorage.removeItem('rgpt_token');
    localStorage.removeItem('rgpt_user');
    delete axios.defaults.headers.common['Authorization'];
    set({ token: null, user: null });
  },

  clearError: () => set({ error: null }),
}));
