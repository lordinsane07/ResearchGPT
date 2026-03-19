/**
 * ResearchGPT — LLM Cost Dashboard
 * Floating indicator showing token usage and estimated cost per session.
 */

import { useState } from 'react';
import { useSessionStore } from '../store/sessionStore';

interface CostEstimate {
  provider: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCost: number;
}

export default function LLMCostDashboard() {
  const [isExpanded, setIsExpanded] = useState(false);
  const currentSession = useSessionStore((s) => s.currentSession);

  // Mock cost data from session pipeline steps
  const costs: CostEstimate[] = (currentSession?.steps || [])
    .filter((s) => s.status === 'done' && s.provider)
    .map((s) => ({
      provider: s.provider || 'unknown',
      inputTokens: 0, // Would be populated from real API response
      outputTokens: 0,
      estimatedCost: 0, // All free tier
    }));

  const totalCost = costs.reduce((sum, c) => sum + c.estimatedCost, 0);
  const activeSteps = costs.length;

  if (!currentSession) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40">
      {/* Collapsed badge */}
      <button
        id="llm-cost-toggle"
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center gap-2 px-3 py-2 rounded-xl transition-all duration-300 hover:scale-105"
        style={{
          background: 'var(--color-glass-bg)',
          backdropFilter: 'blur(12px)',
          border: '1px solid var(--color-glass-border)',
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="14" height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          style={{ color: 'var(--color-accent-emerald)' }}
        >
          <line x1="12" y1="1" x2="12" y2="23" />
          <path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
        </svg>
        <span className="text-xs font-medium" style={{ color: 'var(--color-accent-emerald)' }}>
          ${totalCost.toFixed(4)}
        </span>
        <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          · {activeSteps} agents
        </span>
      </button>

      {/* Expanded panel */}
      {isExpanded && (
        <div
          className="absolute bottom-full right-0 mb-2 w-72 p-4 rounded-2xl animate-[fade-in_0.2s_ease-out]"
          style={{
            background: 'var(--color-glass-bg)',
            backdropFilter: 'blur(20px)',
            border: '1px solid var(--color-glass-border)',
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <h3
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--color-accent-cyan)' }}
            >
              LLM Usage
            </h3>
            <span
              className="text-[10px] px-2 py-0.5 rounded-full font-medium"
              style={{
                background: 'rgba(52, 211, 153, 0.1)',
                color: 'var(--color-accent-emerald)',
                border: '1px solid rgba(52, 211, 153, 0.2)',
              }}
            >
              Free Tier
            </span>
          </div>

          {/* Provider breakdown */}
          <div className="space-y-2 mb-3">
            {currentSession.steps
              .filter((s) => s.provider)
              .map((s, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-2 rounded-lg"
                  style={{ background: 'rgba(255,255,255,0.02)' }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        background:
                          s.status === 'done'
                            ? 'var(--color-accent-emerald)'
                            : s.status === 'running'
                            ? 'var(--color-accent-cyan)'
                            : 'var(--color-text-muted)',
                      }}
                    />
                    <span className="text-xs capitalize" style={{ color: 'var(--color-text-secondary)' }}>
                      {s.agent}
                    </span>
                  </div>
                  <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                    {s.provider === 'none' ? 'No LLM' : s.provider || '—'}
                  </span>
                </div>
              ))}
          </div>

          {/* Summary */}
          <div
            className="pt-2 text-center"
            style={{ borderTop: '1px solid var(--color-glass-border)' }}
          >
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              All models running on <strong>free tiers</strong>
            </p>
            <p className="text-[10px] mt-1" style={{ color: 'var(--color-text-muted)' }}>
              Grok (xAI) · Gemini Flash · Nomic (local)
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
