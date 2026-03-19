/**
 * ResearchGPT — Annotation Store (Zustand)
 * Stores inline text annotations per session, persisted to localStorage.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface Annotation {
  id: string;
  sessionId: string;
  selectedText: string;
  note: string;
  tab: string;
  createdAt: string;
}

interface AnnotationState {
  annotations: Annotation[];
  addAnnotation: (annotation: Omit<Annotation, 'id' | 'createdAt'>) => void;
  removeAnnotation: (id: string) => void;
  getSessionAnnotations: (sessionId: string) => Annotation[];
}

export const useAnnotationStore = create<AnnotationState>()(
  persist(
    (set, get) => ({
      annotations: [],

      addAnnotation: (data) => {
        const annotation: Annotation = {
          ...data,
          id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({
          annotations: [...state.annotations, annotation],
        }));
      },

      removeAnnotation: (id) => {
        set((state) => ({
          annotations: state.annotations.filter((a) => a.id !== id),
        }));
      },

      getSessionAnnotations: (sessionId) => {
        return get().annotations.filter((a) => a.sessionId === sessionId);
      },
    }),
    {
      name: 'researchgpt-annotations',
    },
  ),
);
