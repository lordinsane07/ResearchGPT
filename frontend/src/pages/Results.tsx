/**
 * ResearchGPT — Results Page
 * 5-tab results workspace using extracted sub-components.
 */

import { useEffect, useState, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import OutputTabs from '../components/OutputTabs';
import LiteratureReview from '../components/LiteratureReview';
import CitationMatrix from '../components/CitationMatrix';
import LLMCostDashboard from '../components/LLMCostDashboard';
import { useAnnotationStore } from '../store/annotationStore';
import type { TabId } from '../components/OutputTabs';

interface SessionData {
  id: string;
  query: string;
  status: string;
  outputs: {
    literatureReview: string;
    researchGaps: string[];
    comparativeAnalysis: { headers: string[]; rows: string[][] } | null;
    citationMatrix: { documents: string[]; themes: string[]; matrix: boolean[][] } | null;
    fullReport?: string;
  };
  durationMs: number | null;
}

export default function Results() {
  const { id } = useParams<{ id: string }>();
  const [activeTab, setActiveTab] = useState<TabId>('review');
  const [session, setSession] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingDocx, setDownloadingDocx] = useState(false);

  const allAnnotations = useAnnotationStore((s) => s.annotations);
  const annotations = useMemo(
    () => allAnnotations.filter((a) => a.sessionId === id),
    [allAnnotations, id]
  );
  const addAnnotation = useAnnotationStore((s) => s.addAnnotation);

  useEffect(() => {
    if (!id) return;
    const fetchResults = async () => {
      try {
        const { data } = await axios.get(`/api/research/${id}`);
        setSession(data);
      } catch (err) {
        console.error('Failed to fetch results:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchResults();
  }, [id]);

  const handleDownloadReport = async () => {
    if (!session) return;
    const content = session.outputs.fullReport || '';
    if (!content) return;

    setDownloadingDocx(true);
    try {
      const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx');
      const lines = content.split('\n');
      const docChildren = lines.map((line) => {
        if (line.startsWith('# ')) {
          return new Paragraph({
            text: line.replace('# ', ''),
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 240, after: 120 },
          });
        }
        if (line.startsWith('## ')) {
          return new Paragraph({
            text: line.replace('## ', ''),
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 240, after: 120 },
          });
        }
        if (line.startsWith('### ')) {
          return new Paragraph({
            text: line.replace('### ', ''),
            heading: HeadingLevel.HEADING_3,
            spacing: { before: 240, after: 120 },
          });
        }
        return new Paragraph({
          children: [new TextRun(line)],
          spacing: { after: 120 },
        });
      });

      const doc = new Document({
        sections: [{ children: docChildren }],
      });

      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `research-report-${id}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download report as DOCX:', err);
    } finally {
      setDownloadingDocx(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <svg className="w-8 h-8 mx-auto text-[var(--color-accent-cyan)] animate-spin mb-3" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-sm text-[var(--color-text-muted)]">Loading results…</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-[var(--color-text-secondary)] mb-4">Session not found</p>
          <Link to="/" className="text-[var(--color-accent-cyan)] hover:underline text-sm">← Back to home</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="glass-strong border-b border-[var(--color-border-subtle)] px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div>
            <Link to="/" className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-accent-cyan)] transition-colors mb-1 inline-block">
              ← Back to home
            </Link>
            <h1 className="text-lg font-semibold text-[var(--color-text-primary)] max-w-2xl truncate">
              {session.query}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {session.durationMs && (
              <span className="text-xs text-[var(--color-text-muted)]">
                {(session.durationMs / 1000).toFixed(1)}s
              </span>
            )}
            <span className={`px-2 py-0.5 rounded text-xs font-medium ${session.status === 'complete'
                ? 'bg-[var(--color-accent-emerald)]/10 text-[var(--color-accent-emerald)]'
                : 'bg-[var(--color-accent-amber)]/10 text-[var(--color-accent-amber)]'
              }`}>
              {session.status}
            </span>
          </div>
        </div>
      </header>

      {/* Tab bar */}
      <OutputTabs activeTab={activeTab} onTabChange={setActiveTab} />

      {/* Tab content */}
      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-8">

        {/* Literature Review */}
        {activeTab === 'review' && (
          <LiteratureReview
            content={session.outputs.literatureReview}
            sessionId={id || ''}
            annotations={annotations}
            onAnnotationAdd={addAnnotation}
          />
        )}

        {/* Research Gaps */}
        {activeTab === 'gaps' && (
          <div className="animate-[fade-in_0.3s_ease-out]">
            {session.outputs.researchGaps && session.outputs.researchGaps.length > 0 ? (
              <ol className="space-y-4">
                {session.outputs.researchGaps.map((gap, i) => {
                  // Parse priority tag if present: [CRITICAL], [HIGH], [MODERATE]
                  const priorityMatch = gap.match(/^\[(CRITICAL|HIGH|MODERATE)\]\s*/i);
                  const priority = priorityMatch ? priorityMatch[1].toUpperCase() : null;
                  const gapText = priorityMatch ? gap.slice(priorityMatch[0].length) : gap;

                  const priorityStyles: Record<string, { bg: string; text: string; border: string }> = {
                    CRITICAL: { bg: 'rgba(244, 63, 94, 0.1)', text: 'var(--color-accent-rose)', border: 'rgba(244, 63, 94, 0.3)' },
                    HIGH: { bg: 'rgba(245, 158, 11, 0.1)', text: 'var(--color-accent-amber)', border: 'rgba(245, 158, 11, 0.3)' },
                    MODERATE: { bg: 'rgba(6, 182, 212, 0.1)', text: 'var(--color-accent-cyan)', border: 'rgba(6, 182, 212, 0.3)' },
                  };

                  const style = priority ? priorityStyles[priority] : null;

                  return (
                    <li
                      key={i}
                      className="p-5 glass rounded-xl transition-all hover:scale-[1.005]"
                      style={style ? { borderLeft: `4px solid ${style.border}` } : {}}
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex-shrink-0 w-7 h-7 rounded-full bg-[var(--color-accent-amber)]/15 text-[var(--color-accent-amber)] text-xs font-bold flex items-center justify-center mt-0.5">
                          {i + 1}
                        </span>
                        <div className="flex-1">
                          {priority && (
                            <span
                              className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider mb-2"
                              style={{ background: style!.bg, color: style!.text }}
                            >
                              {priority}
                            </span>
                          )}
                          <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                            {gapText}
                          </p>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <EmptyState message="Research gaps will be identified during the reasoning phase." />
            )}
          </div>
        )}

        {/* Comparative Analysis */}
        {activeTab === 'comparative' && (
          <div className="animate-[fade-in_0.3s_ease-out]">
            {session.outputs.comparativeAnalysis ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      {session.outputs.comparativeAnalysis.headers.map((h, i) => (
                        <th key={i} className="px-4 py-3 text-left font-semibold text-[var(--color-text-secondary)] border-b border-[var(--color-border-subtle)]">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {session.outputs.comparativeAnalysis.rows.map((row, i) => (
                      <tr key={i} className="hover:bg-[var(--color-surface-hover)]/50 transition-colors">
                        {row.map((cell, j) => (
                          <td key={j} className="px-4 py-3 text-[var(--color-text-secondary)] border-b border-[var(--color-border-subtle)]">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState message="Comparative analysis table will appear after synthesis." />
            )}
          </div>
        )}

        {/* Full Report */}
        {activeTab === 'report' && (
          <div className="animate-[fade-in_0.3s_ease-out]">
            {session.outputs.fullReport ? (
              <div>
                <div className="flex justify-end mb-4">
                  <button
                    onClick={handleDownloadReport}
                    disabled={downloadingDocx}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all disabled:opacity-50"
                    style={{
                      background: 'rgba(34, 211, 238, 0.1)',
                      color: 'var(--color-accent-cyan)',
                      border: '1px solid rgba(34, 211, 238, 0.2)',
                    }}
                  >
                    {downloadingDocx ? (
                      <>
                        <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        Downloading…
                      </>
                    ) : (
                      <>⬇ Download Report (.docx)</>
                    )}
                  </button>
                </div>

                <div
                  className="glass rounded-xl p-8 text-sm text-[var(--color-text-secondary)] leading-relaxed full-report-content"
                  style={{ maxHeight: '70vh', overflowY: 'auto' }}
                >
                  <ReactMarkdown
                    rehypePlugins={[rehypeRaw]}
                    components={{
                      h1: ({ children }) => <h1 className="text-2xl font-bold text-[var(--color-text-primary)] mb-4 mt-6 pb-2 border-b border-[var(--color-border-subtle)]">{children}</h1>,
                      h2: ({ children }) => <h2 className="text-xl font-semibold text-[var(--color-text-primary)] mb-3 mt-5">{children}</h2>,
                      h3: ({ children }) => <h3 className="text-lg font-medium text-[var(--color-accent-cyan-light)] mb-2 mt-4">{children}</h3>,
                      p: ({ children }) => <p className="mb-4 leading-relaxed">{children}</p>,
                      ul: ({ children }) => <ul className="mb-4 space-y-1 list-disc list-inside pl-2">{children}</ul>,
                      ol: ({ children }) => <ol className="mb-4 space-y-1 list-decimal list-inside pl-2">{children}</ol>,
                      li: ({ children }) => <li className="text-[var(--color-text-secondary)]">{children}</li>,
                      strong: ({ children }) => <strong className="text-[var(--color-text-primary)] font-semibold">{children}</strong>,
                      em: ({ children }) => <em className="text-[var(--color-accent-cyan-light)] italic">{children}</em>,
                      hr: () => <hr className="my-6 border-[var(--color-border-subtle)]" />,
                      table: ({ children }) => (
                        <div className="overflow-x-auto mb-4 rounded-lg border border-[var(--color-border-subtle)]">
                          <table className="w-full text-sm">{children}</table>
                        </div>
                      ),
                      thead: ({ children }) => <thead className="bg-[var(--color-surface-hover)]">{children}</thead>,
                      th: ({ children }) => <th className="px-4 py-2 text-left font-semibold text-[var(--color-text-primary)] border-b border-[var(--color-border-subtle)]">{children}</th>,
                      td: ({ children }) => <td className="px-4 py-2 border-b border-[var(--color-border-subtle)]">{children}</td>,
                      blockquote: ({ children }) => (
                        <blockquote className="border-l-4 border-[var(--color-accent-cyan)] pl-4 py-1 my-4 bg-[var(--color-surface-hover)]/30 rounded-r-lg">
                          {children}
                        </blockquote>
                      ),
                    }}
                  >
                    {session.outputs.fullReport}
                  </ReactMarkdown>
                </div>
              </div>
            ) : (
              <EmptyState message="Full report will be available after synthesis completes." />
            )}
          </div>
        )}

        {/* Citation Matrix */}
        {activeTab === 'matrix' && (
          <div className="animate-[fade-in_0.3s_ease-out]">
            {session.outputs.citationMatrix ? (
              <CitationMatrix
                documents={session.outputs.citationMatrix.documents}
                themes={session.outputs.citationMatrix.themes}
                matrix={session.outputs.citationMatrix.matrix}
              />
            ) : (
              <EmptyState message="Citation matrix will be generated during synthesis." />
            )}
          </div>
        )}

      </main>

      {annotations.length > 0 && (
        <div className="fixed bottom-4 left-4 glass px-3 py-2 rounded-xl text-xs text-[var(--color-accent-amber)] z-30">
          📝 {annotations.length} annotation{annotations.length !== 1 ? 's' : ''}
        </div>
      )}

      <LLMCostDashboard />
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="text-center">
        <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-[var(--color-surface-hover)] flex items-center justify-center">
          <svg className="w-6 h-6 text-[var(--color-text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
        </div>
        <p className="text-sm text-[var(--color-text-muted)]">{message}</p>
      </div>
    </div>
  );
}