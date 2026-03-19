/**
 * ResearchGPT — Session Store (Zustand)
 * Current session, pipeline status, streaming outputs.
 */

import { create } from 'zustand';

export type AgentStatus = 'pending' | 'running' | 'done' | 'failed';
export type SessionStatus = 'pending' | 'running' | 'complete' | 'failed';
export type ResearchDepth = 'surface' | 'standard' | 'deep';

export interface AgentStep {
  agent: string;
  status: AgentStatus;
  startedAt?: number;
  completedAt?: number;
  error?: string;
  provider?: string;
}

export interface ResearchSession {
  _id: string;
  query: string;
  status: SessionStatus;
  depth: ResearchDepth;
  steps: AgentStep[];
  outputs: {
    literatureReview: string;
    researchGaps: string[];
    comparativeAnalysis: { headers: string[]; rows: string[][] } | null;
    citationMatrix: { documents: string[]; themes: string[]; matrix: boolean[][] } | null;
  };
  durationMs?: number;
  createdAt?: string;
}

interface SessionState {
  currentSession: ResearchSession | null;
  activeProvider: string;
  isStreaming: boolean;

  setSession: (session: ResearchSession | any) => void;
  updateStep: (agentName: string, update: Partial<AgentStep>) => void;
  setOutput: (key: string, value: unknown) => void;
  setActiveProvider: (provider: string) => void;
  setStreaming: (streaming: boolean) => void;
  resetSession: () => void;
}

const INITIAL_STEPS: AgentStep[] = [
  { agent: 'Planner', status: 'pending' },
  { agent: 'Retrieval', status: 'pending' },
  { agent: 'Analysis', status: 'pending' },
  { agent: 'Reasoning', status: 'pending' },
  { agent: 'Synthesis', status: 'pending' },
  { agent: 'Memory', status: 'pending' },
];

export const useSessionStore = create<SessionState>((set) => ({
  currentSession: null,
  activeProvider: 'grok',
  isStreaming: false,

  setSession: (session) => set({ currentSession: session }),

  updateStep: (agentName, update) =>
    set((state) => {
      if (!state.currentSession) return state;
      const steps = state.currentSession.steps.map((s) =>
        s.agent === agentName ? { ...s, ...update } : s
      );
      return {
        currentSession: { ...state.currentSession, steps },
      };
    }),

  addStep: (step: AgentStep) =>
    set((state) => {
      if (!state.currentSession) return state;
      return {
        currentSession: {
          ...state.currentSession,
          steps: [...state.currentSession.steps, step],
        },
      };
    }),

  setOutput: (key, value) =>
    set((state) => {
      if (!state.currentSession) return state;
      return {
        currentSession: {
          ...state.currentSession,
          outputs: { ...state.currentSession.outputs, [key]: value },
        },
      };
    }),

  setActiveProvider: (provider) => set({ activeProvider: provider }),
  setStreaming: (streaming) => set({ isStreaming: streaming }),

  resetSession: () =>
    set({
      currentSession: null,
      activeProvider: 'grok',
      isStreaming: false,
    }),
}));

export { INITIAL_STEPS };
