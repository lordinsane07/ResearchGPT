/**
 * ResearchGPT — Memory Sidebar
 * Persistent, collapsible sidebar showing past sessions, topic graph, and expertise badges.
 * Features: session comparison selection, topic graph visualization.
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useSessionStore } from '../store/sessionStore';
import { useMemoryStore } from '../store/memoryStore';
import TopicGraph from './TopicGraph';

const EXPERTISE_BADGES: Record<string, { label: string; color: string }> = {
  beginner: { label: 'Beginner', color: 'var(--color-accent-amber)' },
  intermediate: { label: 'Intermediate', color: 'var(--color-accent-cyan)' },
  expert: { label: 'Expert', color: 'var(--color-accent-emerald)' },
};

void EXPERTISE_BADGES; // Will be used for expertise level display in future

export default function MemorySidebar() {
  const [isOpen, setIsOpen] = useState(false);
  const [showGraph, setShowGraph] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [selectedForCompare, setSelectedForCompare] = useState<string[]>([]);
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { setSession } = useSessionStore.getState();
  const { profile, history, fetchProfile, fetchHistory } = useMemoryStore();

  useEffect(() => {
    if (user) {
      fetchProfile();
      fetchHistory();
    }
  }, [user, fetchProfile, fetchHistory]);

  if (!user) return null;

  const expertiseAreas = profile?.expertise?.expertiseAreas || [];
  const topicHistory = profile?.expertise?.topicHistory || [];
  const totalSessions = profile?.expertise?.totalSessions || 0;
  const topicGraph = profile?.memory?.topicGraph || { nodes: [], edges: [] };

  const toggleCompareSelection = (sessionId: string) => {
    setSelectedForCompare((prev) => {
      if (prev.includes(sessionId)) return prev.filter((id) => id !== sessionId);
      if (prev.length >= 2) return [prev[1], sessionId]; // replace oldest
      return [...prev, sessionId];
    });
  };

  const handleCompare = () => {
    if (selectedForCompare.length === 2) {
      navigate(`/compare?a=${selectedForCompare[0]}&b=${selectedForCompare[1]}`);
      setIsOpen(false);
      setCompareMode(false);
      setSelectedForCompare([]);
    }
  };

  return (
    <>
      {/* Toggle button */}
      <button
        id="memory-sidebar-toggle"
        onClick={() => setIsOpen(!isOpen)}
        className="fixed top-4 right-4 z-50 p-2.5 rounded-xl transition-all duration-300"
        style={{
          background: 'var(--color-glass-bg)',
          backdropFilter: 'blur(12px)',
          border: '1px solid var(--color-glass-border)',
        }}
        aria-label={isOpen ? 'Close memory sidebar' : 'Open memory sidebar'}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18" height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ color: 'var(--color-accent-cyan)' }}
        >
          {isOpen ? (
            <path d="M18 6L6 18M6 6l12 12" />
          ) : (
            <>
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4l2 2" />
            </>
          )}
        </svg>
      </button>

      {/* Sidebar panel */}
      <div
        className={`fixed top-0 right-0 h-full w-80 z-40 transition-transform duration-300 ease-in-out overflow-y-auto custom-scrollbar ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        style={{
          background: 'var(--color-glass-bg)',
          backdropFilter: 'blur(20px)',
          borderLeft: '1px solid var(--color-glass-border)',
        }}
      >
        <div className="p-6 pt-16">
          {/* Header */}
          <h2
            className="text-sm font-semibold uppercase tracking-wider mb-6"
            style={{ color: 'var(--color-accent-cyan)' }}
          >
            Research Memory
          </h2>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-3 mb-6">
            <div
              className="p-3 rounded-xl text-center"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--color-glass-border)' }}
            >
              <p className="text-2xl font-bold" style={{ color: 'var(--color-text-primary)' }}>
                {totalSessions}
              </p>
              <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Sessions</p>
            </div>
            <div
              className="p-3 rounded-xl text-center"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--color-glass-border)' }}
            >
              <p className="text-2xl font-bold" style={{ color: 'var(--color-text-primary)' }}>
                {expertiseAreas.length}
              </p>
              <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Topics</p>
            </div>
          </div>

          {/* Expertise badges */}
          {expertiseAreas.length > 0 && (
            <div className="mb-6">
              <h3 className="text-xs uppercase tracking-wider mb-3" style={{ color: 'var(--color-text-muted)' }}>
                Expertise
              </h3>
              <div className="flex flex-wrap gap-2">
                {expertiseAreas.map((area: string) => (
                  <span
                    key={area}
                    className="px-2.5 py-1 rounded-full text-xs font-medium"
                    style={{
                      background: 'rgba(34, 211, 238, 0.1)',
                      border: '1px solid rgba(34, 211, 238, 0.2)',
                      color: 'var(--color-accent-cyan)',
                    }}
                  >
                    {area}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Topic Graph / Topic cloud toggle */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>
                {showGraph ? 'Topic Graph' : 'Recent Topics'}
              </h3>
              <button
                onClick={() => setShowGraph(!showGraph)}
                className="text-[10px] px-2 py-1 rounded-md transition-colors"
                style={{
                  background: 'rgba(255,255,255,0.05)',
                  color: 'var(--color-accent-cyan)',
                }}
              >
                {showGraph ? '📝 List' : '🔗 Graph'}
              </button>
            </div>

            {showGraph ? (
              <TopicGraph
                nodes={(topicGraph.nodes as { id?: string; label?: string; topic?: string }[]) || []}
                edges={(topicGraph.edges as { source: string; target: string }[]) || []}
              />
            ) : (
              topicHistory.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {topicHistory.slice(0, 15).map((topic: string, i: number) => (
                    <span
                      key={`${topic}-${i}`}
                      className="px-2 py-0.5 rounded text-xs"
                      style={{
                        background: 'rgba(255,255,255,0.05)',
                        color: 'var(--color-text-secondary)',
                      }}
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              )
            )}
          </div>

          {/* Past sessions */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>
                Past Sessions
              </h3>
              <button
                onClick={() => {
                  setCompareMode(!compareMode);
                  setSelectedForCompare([]);
                }}
                className={`text-[10px] px-2 py-1 rounded-md transition-colors ${
                  compareMode ? 'bg-[var(--color-accent-violet)]/15 text-[var(--color-accent-violet)]' : ''
                }`}
                style={
                  !compareMode
                    ? { background: 'rgba(255,255,255,0.05)', color: 'var(--color-text-muted)' }
                    : undefined
                }
              >
                {compareMode ? '✕ Cancel' : '⚖️ Compare'}
              </button>
            </div>

            {/* Compare action button */}
            {compareMode && selectedForCompare.length === 2 && (
              <button
                onClick={handleCompare}
                className="w-full mb-3 py-2 rounded-xl text-xs font-semibold text-[var(--color-base-900)] bg-gradient-to-r from-[var(--color-accent-cyan)] to-[var(--color-accent-teal)] hover:shadow-[var(--shadow-glow-cyan)] transition-all"
              >
                Compare Selected ({selectedForCompare.length}/2)
              </button>
            )}

            {compareMode && selectedForCompare.length < 2 && (
              <p className="text-[10px] text-[var(--color-text-muted)] mb-3">
                Select {2 - selectedForCompare.length} more session{selectedForCompare.length === 0 ? 's' : ''} to compare
              </p>
            )}

            {history.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                No sessions yet. Start researching!
              </p>
            ) : (
              <div className="space-y-2">
                {history.slice(0, 10).map((session) => (
                  <button
                    key={session._id}
                    onClick={() => {
                      if (compareMode) {
                        toggleCompareSelection(session._id);
                        return;
                      }
                      const sid = session._id;
                      setSession(session as any);
                      if (session.status === 'complete') {
                        navigate(`/session/${sid}/results`);
                      } else {
                        navigate(`/session/${sid}`);
                      }
                      setIsOpen(false);
                    }}
                    className={`w-full text-left p-3 rounded-xl transition-all duration-200 hover:scale-[1.01] ${
                      compareMode && selectedForCompare.includes(session._id)
                        ? 'ring-2 ring-[var(--color-accent-violet)]'
                        : ''
                    }`}
                    style={{
                      background: compareMode && selectedForCompare.includes(session._id)
                        ? 'rgba(139, 92, 246, 0.1)'
                        : 'rgba(255,255,255,0.02)',
                      border: '1px solid var(--color-glass-border)',
                    }}
                  >
                    <div className="flex items-start gap-2">
                      {compareMode && (
                        <div className={`mt-0.5 w-4 h-4 rounded border-2 flex-shrink-0 flex items-center justify-center ${
                          selectedForCompare.includes(session._id)
                            ? 'border-[var(--color-accent-violet)] bg-[var(--color-accent-violet)]'
                            : 'border-[var(--color-text-muted)]'
                        }`}>
                          {selectedForCompare.includes(session._id) && (
                            <svg className="w-2.5 h-2.5 text-white" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                          )}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p
                          className="text-sm font-medium truncate"
                          style={{ color: 'var(--color-text-primary)' }}
                        >
                          {session.query}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className="text-xs"
                            style={{
                              color: session.status === 'complete'
                                ? 'var(--color-accent-emerald)'
                                : session.status === 'failed'
                                ? 'var(--color-accent-rose)'
                                : 'var(--color-accent-amber)',
                            }}
                          >
                            {session.status}
                          </span>
                          <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>·</span>
                          <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                            {session.createdAt
                              ? new Date(session.createdAt).toLocaleDateString()
                              : ''}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-sm"
          onClick={() => setIsOpen(false)}
        />
      )}
    </>
  );
}
