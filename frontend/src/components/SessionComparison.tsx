/**
 * ResearchGPT — Session Comparison
 * Side-by-side diff of findings and gaps from two research sessions.
 */

import { useState, useEffect } from 'react';
import axios from 'axios';

interface SessionDetail {
  _id: string;
  query: string;
  status: string;
  outputs: {
    literatureReview: string;
    researchGaps: string[];
    comparativeAnalysis: { headers: string[]; rows: string[][] } | null;
    citationMatrix: { documents: string[]; themes: string[]; matrix: boolean[][] } | null;
  };
  findings?: Array<{ keyFindings: string[]; themes: string[] }>;
  durationMs: number | null;
  createdAt: string;
}

interface SessionComparisonProps {
  sessionIdA: string;
  sessionIdB: string;
}

export default function SessionComparison({ sessionIdA, sessionIdB }: SessionComparisonProps) {
  const [sessionA, setSessionA] = useState<SessionDetail | null>(null);
  const [sessionB, setSessionB] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<'gaps' | 'findings' | 'themes'>('gaps');

  useEffect(() => {
    const fetchBoth = async () => {
      try {
        const [a, b] = await Promise.all([
          axios.get(`/api/research/${sessionIdA}`),
          axios.get(`/api/research/${sessionIdB}`),
        ]);
        setSessionA(a.data);
        setSessionB(b.data);
      } catch (err) {
        console.error('Failed to fetch sessions for comparison:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchBoth();
  }, [sessionIdA, sessionIdB]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <svg className="w-8 h-8 mx-auto text-[var(--color-accent-cyan)] animate-spin mb-3" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-sm text-[var(--color-text-muted)]">Loading comparison…</p>
        </div>
      </div>
    );
  }

  if (!sessionA || !sessionB) {
    return (
      <div className="text-center py-20">
        <p className="text-[var(--color-text-muted)]">Could not load one or both sessions.</p>
      </div>
    );
  }

  const gapsA = sessionA.outputs.researchGaps || [];
  const gapsB = sessionB.outputs.researchGaps || [];
  const newGaps = gapsB.filter((g) => !gapsA.some((a) => a.toLowerCase() === g.toLowerCase()));
  const resolvedGaps = gapsA.filter((g) => !gapsB.some((b) => b.toLowerCase() === g.toLowerCase()));
  const persistentGaps = gapsA.filter((g) => gapsB.some((b) => b.toLowerCase() === g.toLowerCase()));

  // Extract themes from findings
  const themesA = new Set(sessionA.findings?.flatMap((f) => f.themes || []) || []);
  const themesB = new Set(sessionB.findings?.flatMap((f) => f.themes || []) || []);
  const newThemes = [...themesB].filter((t) => !themesA.has(t));
  const droppedThemes = [...themesA].filter((t) => !themesB.has(t));
  const commonThemes = [...themesA].filter((t) => themesB.has(t));

  return (
    <div className="min-h-screen px-6 py-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-xl font-bold text-[var(--color-text-primary)] mb-2">
            Session Comparison
          </h1>
          <div className="flex gap-4 text-sm">
            <div className="glass px-3 py-2 rounded-lg flex-1">
              <span className="text-[var(--color-accent-cyan)] font-medium">A: </span>
              <span className="text-[var(--color-text-secondary)] truncate">{sessionA.query}</span>
            </div>
            <div className="glass px-3 py-2 rounded-lg flex-1">
              <span className="text-[var(--color-accent-violet)] font-medium">B: </span>
              <span className="text-[var(--color-text-secondary)] truncate">{sessionB.query}</span>
            </div>
          </div>
        </div>

        {/* View toggle */}
        <div className="flex gap-2 mb-6">
          {(['gaps', 'findings', 'themes'] as const).map((view) => (
            <button
              key={view}
              onClick={() => setActiveView(view)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeView === view
                  ? 'bg-[var(--color-accent-cyan)]/10 text-[var(--color-accent-cyan)] border border-[var(--color-accent-cyan)]/30'
                  : 'glass text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]'
              }`}
            >
              {view.charAt(0).toUpperCase() + view.slice(1)}
            </button>
          ))}
        </div>

        {/* Gaps comparison */}
        {activeView === 'gaps' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* New gaps */}
            <div className="glass rounded-xl p-4">
              <h3 className="text-xs uppercase tracking-wider text-[var(--color-accent-emerald)] mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[var(--color-accent-emerald)]" />
                New in B ({newGaps.length})
              </h3>
              {newGaps.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">No new gaps found</p>
              ) : (
                <ul className="space-y-2">
                  {newGaps.map((gap, i) => (
                    <li key={i} className="text-xs text-[var(--color-text-secondary)] p-2 rounded-lg bg-[var(--color-accent-emerald)]/5 border border-[var(--color-accent-emerald)]/10">
                      {gap}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Persistent gaps */}
            <div className="glass rounded-xl p-4">
              <h3 className="text-xs uppercase tracking-wider text-[var(--color-accent-amber)] mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[var(--color-accent-amber)]" />
                Persistent ({persistentGaps.length})
              </h3>
              {persistentGaps.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">No persistent gaps</p>
              ) : (
                <ul className="space-y-2">
                  {persistentGaps.map((gap, i) => (
                    <li key={i} className="text-xs text-[var(--color-text-secondary)] p-2 rounded-lg bg-[var(--color-accent-amber)]/5 border border-[var(--color-accent-amber)]/10">
                      {gap}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Resolved gaps */}
            <div className="glass rounded-xl p-4">
              <h3 className="text-xs uppercase tracking-wider text-[var(--color-accent-rose)] mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[var(--color-accent-rose)]" />
                Resolved ({resolvedGaps.length})
              </h3>
              {resolvedGaps.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">No resolved gaps</p>
              ) : (
                <ul className="space-y-2">
                  {resolvedGaps.map((gap, i) => (
                    <li key={i} className="text-xs text-[var(--color-text-secondary)] p-2 rounded-lg bg-[var(--color-accent-rose)]/5 border border-[var(--color-accent-rose)]/10 line-through opacity-70">
                      {gap}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Findings side-by-side */}
        {activeView === 'findings' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass rounded-xl p-4">
              <h3 className="text-xs uppercase tracking-wider text-[var(--color-accent-cyan)] mb-3">
                Session A — Literature Review
              </h3>
              <div className="text-xs text-[var(--color-text-secondary)] whitespace-pre-wrap leading-relaxed max-h-[500px] overflow-y-auto custom-scrollbar">
                {sessionA.outputs.literatureReview || 'No review available'}
              </div>
            </div>
            <div className="glass rounded-xl p-4">
              <h3 className="text-xs uppercase tracking-wider text-[var(--color-accent-violet)] mb-3">
                Session B — Literature Review
              </h3>
              <div className="text-xs text-[var(--color-text-secondary)] whitespace-pre-wrap leading-relaxed max-h-[500px] overflow-y-auto custom-scrollbar">
                {sessionB.outputs.literatureReview || 'No review available'}
              </div>
            </div>
          </div>
        )}

        {/* Themes diff */}
        {activeView === 'themes' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="glass rounded-xl p-4">
              <h3 className="text-xs uppercase tracking-wider text-[var(--color-accent-emerald)] mb-3">
                New Themes in B ({newThemes.length})
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {newThemes.map((t, i) => (
                  <span key={i} className="px-2 py-0.5 rounded text-xs bg-[var(--color-accent-emerald)]/10 text-[var(--color-accent-emerald)] border border-[var(--color-accent-emerald)]/20">
                    {t}
                  </span>
                ))}
                {newThemes.length === 0 && <p className="text-xs text-[var(--color-text-muted)]">None</p>}
              </div>
            </div>
            <div className="glass rounded-xl p-4">
              <h3 className="text-xs uppercase tracking-wider text-[var(--color-text-muted)] mb-3">
                Common ({commonThemes.length})
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {commonThemes.map((t, i) => (
                  <span key={i} className="px-2 py-0.5 rounded text-xs bg-[rgba(255,255,255,0.05)] text-[var(--color-text-secondary)]">
                    {t}
                  </span>
                ))}
                {commonThemes.length === 0 && <p className="text-xs text-[var(--color-text-muted)]">None</p>}
              </div>
            </div>
            <div className="glass rounded-xl p-4">
              <h3 className="text-xs uppercase tracking-wider text-[var(--color-accent-rose)] mb-3">
                Dropped from A ({droppedThemes.length})
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {droppedThemes.map((t, i) => (
                  <span key={i} className="px-2 py-0.5 rounded text-xs bg-[var(--color-accent-rose)]/10 text-[var(--color-accent-rose)] border border-[var(--color-accent-rose)]/20 line-through">
                    {t}
                  </span>
                ))}
                {droppedThemes.length === 0 && <p className="text-xs text-[var(--color-text-muted)]">None</p>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
