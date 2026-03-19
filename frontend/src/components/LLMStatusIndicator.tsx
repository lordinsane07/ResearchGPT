/**
 * ResearchGPT — LLM Status Indicator
 * Floating badge showing active LLM provider + token usage.
 */

import { useSessionStore } from '../store/sessionStore';

export default function LLMStatusIndicator() {
  const activeProvider = useSessionStore((s) => s.activeProvider);
  const isStreaming = useSessionStore((s) => s.isStreaming);

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <div className="glass rounded-lg px-3 py-2 flex items-center gap-2 text-xs shadow-[var(--shadow-elevated)]">
        <div className={`w-2 h-2 rounded-full ${
          isStreaming
            ? 'bg-[var(--color-accent-cyan)] animate-pulse'
            : 'bg-[var(--color-accent-emerald)]'
        }`} />
        <span className="text-[var(--color-text-muted)]">
          {isStreaming ? 'Streaming' : 'Ready'}
        </span>
        <span className="text-[var(--color-text-muted)]">·</span>
        <span className="text-[var(--color-text-secondary)] font-medium">
          {activeProvider === 'grok' ? 'Grok' : 'Gemini'}
        </span>
      </div>
    </div>
  );
}
