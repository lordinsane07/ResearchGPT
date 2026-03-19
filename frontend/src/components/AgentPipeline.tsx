/**
 * ResearchGPT — Agent Pipeline Progress
 * 6-step pipeline with status indicators, elapsed time, and active LLM.
 */

import type { AgentStep } from '../store/sessionStore';
import { useSessionStore } from '../store/sessionStore';

const AGENT_ICONS: Record<string, string> = {
  Planner: '🧠',
  Retrieval: '🔍',
  Analysis: '📊',
  Reasoning: '💡',
  Synthesis: '✍️',
  Memory: '🧬',
};

const AGENT_DESCRIPTIONS: Record<string, string> = {
  Planner: 'Decomposing question into sub-tasks',
  Retrieval: 'Searching documents & external sources',
  Analysis: 'Extracting findings from sources',
  Reasoning: 'Detecting contradictions & gaps',
  Synthesis: 'Generating research outputs',
  Memory: 'Updating expertise profile',
};

interface AgentPipelineProps {
  steps: AgentStep[];
}

export default function AgentPipeline({ steps }: AgentPipelineProps) {
  const activeProvider = useSessionStore((s) => s.activeProvider);

  return (
    <div className="w-full max-w-2xl mx-auto">
      {/* LLM Provider indicator */}
      <div className="flex items-center justify-center gap-2 mb-8">
        <div className={`w-2 h-2 rounded-full ${activeProvider === 'grok' ? 'bg-[var(--color-accent-emerald)]' : 'bg-[var(--color-accent-amber)]'} animate-pulse`} />
        <span className="text-xs text-[var(--color-text-muted)]">
          Powered by <span className="text-[var(--color-text-secondary)] font-medium">{activeProvider === 'grok' ? 'Grok' : 'Gemini Flash'}</span>
          {activeProvider !== 'grok' && <span className="text-[var(--color-accent-amber)] ml-1">(fallback)</span>}
        </span>
      </div>

      {/* Pipeline steps */}
      <div className="space-y-3">
        {steps.map((step, idx) => (
          <div key={step.agent} className="relative">
            {/* Connector line */}
            {idx < steps.length - 1 && (
              <div className={`absolute left-6 top-14 w-0.5 h-5 transition-colors duration-500 ${
                step.status === 'done' ? 'bg-[var(--color-accent-emerald)]' : 'bg-[var(--color-border-subtle)]'
              }`} />
            )}

            <div className={`flex items-center gap-4 p-4 rounded-xl transition-all duration-300 ${
              step.status === 'running'
                ? 'glass-strong shadow-[var(--shadow-glow-cyan)] border border-[var(--color-accent-cyan)]/30'
                : step.status === 'done'
                ? 'bg-[var(--color-surface-card)]/50'
                : step.status === 'failed'
                ? 'bg-[var(--color-accent-rose)]/5 border border-[var(--color-accent-rose)]/20'
                : 'bg-[var(--color-surface-card)]/30'
            }`}>
              {/* Status icon */}
              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg flex-shrink-0 ${
                step.status === 'running'
                  ? 'bg-[var(--color-accent-cyan)]/15 animate-[pulse-glow_2s_ease-in-out_infinite]'
                  : step.status === 'done'
                  ? 'bg-[var(--color-accent-emerald)]/15'
                  : step.status === 'failed'
                  ? 'bg-[var(--color-accent-rose)]/15'
                  : 'bg-[var(--color-surface-hover)]'
              }`}>
                {step.status === 'done' ? (
                  <svg className="w-5 h-5 text-[var(--color-accent-emerald)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                  </svg>
                ) : step.status === 'failed' ? (
                  <svg className="w-5 h-5 text-[var(--color-accent-rose)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                ) : step.status === 'running' ? (
                  <svg className="w-5 h-5 text-[var(--color-accent-cyan)] animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                ) : (
                  <span className="opacity-40">{AGENT_ICONS[step.agent] || '⚙️'}</span>
                )}
              </div>

              {/* Step info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`font-semibold text-sm ${
                    step.status === 'running' ? 'text-[var(--color-text-accent)]' :
                    step.status === 'done' ? 'text-[var(--color-text-primary)]' :
                    step.status === 'failed' ? 'text-[var(--color-accent-rose)]' :
                    'text-[var(--color-text-muted)]'
                  }`}>
                    {step.agent}
                  </span>
                  {step.provider && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]">
                      {step.provider}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  {step.status === 'failed' ? step.error : AGENT_DESCRIPTIONS[step.agent]}
                </p>
              </div>

              {/* Elapsed time */}
              <div className="text-right flex-shrink-0">
                {step.status === 'done' && step.startedAt && step.completedAt && (
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {((step.completedAt - step.startedAt) / 1000).toFixed(1)}s
                  </span>
                )}
                {step.status === 'running' && (
                  <span className="text-xs text-[var(--color-accent-cyan)] animate-pulse">
                    running…
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
