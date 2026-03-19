/**
 * ResearchGPT — useResearchQuery Hook
 * Handles submitting research queries and managing the submission lifecycle.
 */

import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useSessionStore, INITIAL_STEPS } from '../store/sessionStore';

interface UseResearchQueryOptions {
  onSuccess?: (sessionId: string) => void;
  onError?: (error: string) => void;
}

export function useResearchQuery(options?: UseResearchQueryOptions) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { setSession } = useSessionStore.getState();

  const submitQuery = useCallback(
    async (query: string, depth: 'surface' | 'standard' | 'deep' = 'standard') => {
      if (!query.trim()) {
        setError('Please enter a research query');
        return;
      }

      setIsSubmitting(true);
      setError(null);

      try {
        const { data } = await axios.post('/api/research/query', { query, depth });
        const sessionId = data.sessionId;

        // Initialize session in store
        setSession({
          id: sessionId,
          query,
          status: 'pending',
          depth,
          steps: INITIAL_STEPS,
          outputs: {
            literatureReview: '',
            researchGaps: [],
            comparativeAnalysis: null,
            citationMatrix: null,
          },
          durationMs: null,
          createdAt: new Date().toISOString(),
        });

        options?.onSuccess?.(sessionId);
        navigate(`/session/${sessionId}`);
      } catch (err: any) {
        const msg = err.response?.data?.error || 'Failed to start research';
        setError(msg);
        options?.onError?.(msg);
      } finally {
        setIsSubmitting(false);
      }
    },
    [navigate, setSession, options]
  );

  return { submitQuery, isSubmitting, error, clearError: () => setError(null) };
}
