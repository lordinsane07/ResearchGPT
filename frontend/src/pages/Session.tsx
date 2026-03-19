/**
 * ResearchGPT — Session Page (Agent Pipeline Dashboard)
 * Displays the 6-step agent pipeline progress with WebSocket streaming.
 */

import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import AgentPipeline from '../components/AgentPipeline';
import { useSessionStore, INITIAL_STEPS } from '../store/sessionStore';
import { useWebSocket } from '../hooks/useWebSocket';
import LLMCostDashboard from '../components/LLMCostDashboard';

export default function Session() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const currentSession = useSessionStore((s) => s.currentSession);
  const setSession = useSessionStore((s) => s.setSession);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('pending');
  const [error, setError] = useState('');

  // WebSocket for real-time updates
  const { isConnected } = useWebSocket({
    sessionId: id || '',
    enabled: !!id && status !== 'complete' && status !== 'failed',
  });

  // Get steps from the session store (updated by WebSocket)
  const steps = currentSession?.steps || INITIAL_STEPS;

  useEffect(() => {
    if (!id) return;

    const fetchSession = async () => {
      try {
        const { data } = await axios.get(`/api/research/${id}`);
        setQuery(data.query);
        setStatus(data.status);

        if (data.status === 'complete') {
          navigate(`/session/${id}/results`);
          return;
        }

        setSession({
          id: data.id || id,
          query: data.query,
          status: data.status,
          depth: data.depth,
          steps: INITIAL_STEPS,
          outputs: data.outputs || {
            literatureReview: '',
            researchGaps: [],
            comparativeAnalysis: null,
            citationMatrix: null,
          },
          durationMs: data.durationMs,
          createdAt: data.createdAt,
        });
      } catch {
        setError('Failed to load session');
      }
    };

    fetchSession();
  }, [id, navigate, setSession]);

  // Watch for session completion via store updates
  useEffect(() => {
    if (currentSession?.status === 'complete') {
      setStatus('complete');
      setTimeout(() => navigate(`/session/${id}/results`), 1500);
    }
    if (currentSession?.status === 'failed') {
      setStatus('failed');
    }
  }, [currentSession?.status, id, navigate]);

  // HTTP polling — always on as a reliable fallback
  useEffect(() => {
    // We only want to start the interval if we are pending or running
    if (!id || status === 'complete' || status === 'failed') return;

    const interval = setInterval(async () => {
      try {
        const { data } = await axios.get(`/api/research/${id}`);
        
        // Only update local status to avoid unnecessary re-renders
        // if it hasn't changed, but if it's complete, navigate right away.
        if (data.status === 'complete') {
          clearInterval(interval);
          setStatus('complete');
          navigate(`/session/${id}/results`);
        } else if (data.status === 'failed') {
          clearInterval(interval);
          setStatus('failed');
        } else if (data.status !== status) {
          setStatus(data.status);
        }
      } catch {
        // Ignore polling errors
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [id, status, navigate]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-16">
      {/* Background effect */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-gradient-to-b from-[var(--color-accent-cyan)]/5 to-transparent rounded-full blur-3xl pointer-events-none" />

      {/* Query display */}
      <div className="text-center mb-10 relative z-10 animate-[fade-in_0.4s_ease-out]">
        <p className="text-xs uppercase tracking-wider text-[var(--color-text-muted)] mb-2">Researching</p>
        <h1 className="text-xl font-semibold text-[var(--color-text-primary)] max-w-lg">
          {query || 'Loading...'}
        </h1>
      </div>

      {/* Error state */}
      {error && (
        <div className="mb-6 p-4 rounded-xl bg-[var(--color-accent-rose)]/10 border border-[var(--color-accent-rose)]/20 text-[var(--color-accent-rose)] text-sm max-w-md text-center">
          {error}
          <button
            onClick={() => navigate('/')}
            className="block mx-auto mt-3 px-4 py-1.5 rounded-lg bg-[var(--color-accent-rose)]/20 hover:bg-[var(--color-accent-rose)]/30 transition-colors text-sm font-medium"
          >
            Back to Home
          </button>
        </div>
      )}

      {/* Pipeline progress */}
      <div className="relative z-10 w-full">
        <AgentPipeline steps={steps} />
      </div>

      {/* Status footer */}
      <div className="mt-10 text-center relative z-10 animate-[fade-in_0.4s_ease-out]">
        <div className="flex items-center justify-center gap-2 text-xs text-[var(--color-text-muted)]">
          <div className={`w-1.5 h-1.5 rounded-full ${
            isConnected ? 'bg-[var(--color-accent-emerald)]' : 'bg-[var(--color-accent-amber)]'
          }`} />
          <span>{isConnected ? 'Live' : 'Polling'}</span>
          <span>·</span>
          <span>
            {status === 'pending' && 'Waiting to start...'}
            {status === 'running' && 'Pipeline running — results stream in real-time'}
            {status === 'complete' && 'Research complete! Redirecting…'}
            {status === 'failed' && 'Research failed. Please try again.'}
          </span>
        </div>
      </div>
      
      {/* Cost Dashboard */}
      <LLMCostDashboard />
    </div>
  );
}
