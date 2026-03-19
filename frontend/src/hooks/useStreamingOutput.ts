/**
 * ResearchGPT — useStreamingOutput Hook
 * Manages streaming output reception and buffering for the results view.
 */

import { useState, useCallback, useRef, useEffect } from 'react';

interface StreamingState {
  literatureReview: string;
  researchGaps: string[];
  comparativeAnalysis: { headers: string[]; rows: string[][] } | null;
  citationMatrix: { documents: string[]; themes: string[]; matrix: boolean[][] } | null;
  isStreaming: boolean;
}

const INITIAL_STATE: StreamingState = {
  literatureReview: '',
  researchGaps: [],
  comparativeAnalysis: null,
  citationMatrix: null,
  isStreaming: false,
};

export function useStreamingOutput(sessionId: string) {
  const [state, setState] = useState<StreamingState>(INITIAL_STATE);
  const bufferRef = useRef<string>('');

  // Append chunk to literature review (simulates streaming)
  const appendReviewChunk = useCallback((chunk: string) => {
    bufferRef.current += chunk;
    setState((prev) => ({
      ...prev,
      literatureReview: bufferRef.current,
      isStreaming: true,
    }));
  }, []);

  // Set complete outputs at once
  const setOutputs = useCallback(
    (outputs: Partial<StreamingState>) => {
      setState((prev) => ({
        ...prev,
        ...outputs,
        isStreaming: false,
      }));
    },
    []
  );

  // Reset on session change
  useEffect(() => {
    setState(INITIAL_STATE);
    bufferRef.current = '';
  }, [sessionId]);

  return {
    ...state,
    appendReviewChunk,
    setOutputs,
    reset: () => {
      setState(INITIAL_STATE);
      bufferRef.current = '';
    },
  };
}
