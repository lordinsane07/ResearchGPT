/**
 * ResearchGPT — Compare Page
 * Route: /compare?a=sessionId1&b=sessionId2
 * Side-by-side comparison of two research sessions.
 */

import { Link, useSearchParams } from 'react-router-dom';
import SessionComparison from '../components/SessionComparison';

export default function Compare() {
  const [searchParams] = useSearchParams();
  const sessionA = searchParams.get('a');
  const sessionB = searchParams.get('b');

  if (!sessionA || !sessionB) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-[var(--color-text-secondary)] mb-2">
            Select two sessions to compare.
          </p>
          <p className="text-xs text-[var(--color-text-muted)] mb-4">
            Use the Memory Sidebar to select sessions for comparison.
          </p>
          <Link
            to="/"
            className="text-sm text-[var(--color-accent-cyan)] hover:underline"
          >
            ← Back to home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="glass-strong border-b border-[var(--color-border-subtle)] px-6 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Link
            to="/"
            className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-accent-cyan)] transition-colors"
          >
            ← Back to home
          </Link>
          <span className="text-xs text-[var(--color-text-muted)]">
            Comparing 2 sessions
          </span>
        </div>
      </header>
      <SessionComparison sessionIdA={sessionA} sessionIdB={sessionB} />
    </div>
  );
}
