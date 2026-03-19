/**
 * ResearchGPT — Memory Store (Zustand)
 * User profile, expertise, topic graph, session history.
 */

import { create } from 'zustand';
import axios from 'axios';

const API_BASE = '/api';

interface SessionSummary {
  _id: string;
  query: string;
  status: string;
  depth: string;
  durationMs: number | null;
  createdAt: string;
}

interface MemoryProfile {
  expertise: {
    expertiseAreas: string[];
    preferredOutputFormat: string;
    totalSessions: number;
    topicHistory: string[];
  } | null;
  memory: {
    sessionSummaries: string[];
    topicGraph: { nodes: unknown[]; edges: unknown[] };
    hasExpertiseVector: boolean;
  } | null;
}

interface MemoryState {
  profile: MemoryProfile | null;
  history: SessionSummary[];
  historyPage: number;
  historyTotal: number;
  isLoading: boolean;

  fetchProfile: () => Promise<void>;
  fetchHistory: (page?: number) => Promise<void>;
  updatePreferences: (prefs: { preferredOutputFormat?: string; expertiseAreas?: string[] }) => Promise<void>;
}

export const useMemoryStore = create<MemoryState>((set) => ({
  profile: null,
  history: [],
  historyPage: 1,
  historyTotal: 0,
  isLoading: false,

  fetchProfile: async () => {
    try {
      const { data } = await axios.get(`${API_BASE}/memory/profile`);
      set({ profile: data });
    } catch (err) {
      console.error('Failed to fetch profile:', err);
    }
  },

  fetchHistory: async (page = 1) => {
    set({ isLoading: true });
    try {
      const { data } = await axios.get(`${API_BASE}/research`, {
        params: { page, limit: 20 },
      });
      set({
        history: data.sessions,
        historyPage: data.pagination.page,
        historyTotal: data.pagination.total,
        isLoading: false,
      });
    } catch (err) {
      console.error('Failed to fetch history:', err);
      set({ isLoading: false });
    }
  },

  updatePreferences: async (prefs) => {
    try {
      await axios.patch(`${API_BASE}/memory/preferences`, prefs);
    } catch (err) {
      console.error('Failed to update preferences:', err);
    }
  },
}));
