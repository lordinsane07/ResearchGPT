/**
 * ResearchGPT — Citation Matrix Component
 * Interactive document × theme boolean grid with hover tooltips.
 */

import { useState } from 'react';

interface CitationMatrixProps {
  documents: string[];
  themes: string[];
  matrix: boolean[][];
}

export default function CitationMatrix({ documents, themes, matrix }: CitationMatrixProps) {
  const [hoveredCell, setHoveredCell] = useState<{ row: number; col: number } | null>(null);

  if (!documents.length || !themes.length) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-[var(--color-surface-hover)] flex items-center justify-center">
            <svg className="w-6 h-6 text-[var(--color-text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          </div>
          <p className="text-sm text-[var(--color-text-muted)]">
            Citation matrix will be generated during synthesis.
          </p>
        </div>
      </div>
    );
  }

  // Calculate coverage stats
  const themeCoverage = themes.map((_, colIdx) =>
    documents.reduce((count, _, rowIdx) => count + (matrix[rowIdx]?.[colIdx] ? 1 : 0), 0),
  );
  const docCoverage = documents.map((_, rowIdx) =>
    themes.reduce((count, _, colIdx) => count + (matrix[rowIdx]?.[colIdx] ? 1 : 0), 0),
  );

  return (
    <div className="animate-[fade-in_0.3s_ease-out]">
      {/* Summary stats */}
      <div className="flex gap-4 mb-4">
        <div className="glass px-3 py-2 rounded-lg">
          <span className="text-xs text-[var(--color-text-muted)]">Documents: </span>
          <span className="text-sm font-semibold text-[var(--color-text-primary)]">{documents.length}</span>
        </div>
        <div className="glass px-3 py-2 rounded-lg">
          <span className="text-xs text-[var(--color-text-muted)]">Themes: </span>
          <span className="text-sm font-semibold text-[var(--color-text-primary)]">{themes.length}</span>
        </div>
        <div className="glass px-3 py-2 rounded-lg">
          <span className="text-xs text-[var(--color-text-muted)]">Coverage: </span>
          <span className="text-sm font-semibold text-[var(--color-accent-emerald)]">
            {Math.round(
              (matrix.flat().filter(Boolean).length / (documents.length * themes.length)) * 100,
            )}
            %
          </span>
        </div>
      </div>

      {/* Matrix grid */}
      <div className="overflow-x-auto rounded-xl glass p-1">
        <table className="text-xs w-full">
          <thead>
            <tr>
              <th className="px-3 py-2 text-left font-semibold text-[var(--color-text-muted)] sticky left-0 bg-[var(--color-surface-primary)] z-10 min-w-[180px]">
                Document
              </th>
              {themes.map((t, i) => (
                <th
                  key={i}
                  className="px-3 py-2 text-center font-medium text-[var(--color-text-secondary)] max-w-[100px]"
                >
                  <div className="truncate" title={t}>{t}</div>
                  <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
                    {themeCoverage[i]}/{documents.length}
                  </div>
                </th>
              ))}
              <th className="px-3 py-2 text-center font-medium text-[var(--color-text-muted)]">
                Score
              </th>
            </tr>
          </thead>
          <tbody>
            {documents.map((doc, rowIdx) => (
              <tr
                key={rowIdx}
                className="hover:bg-[var(--color-surface-hover)]/50 transition-colors"
              >
                <td
                  className="px-3 py-2 font-medium text-[var(--color-text-secondary)] max-w-[200px] truncate sticky left-0 bg-[var(--color-surface-primary)] z-10"
                  title={doc}
                >
                  {doc}
                </td>
                {matrix[rowIdx]?.map((val, colIdx) => (
                  <td
                    key={colIdx}
                    className="px-3 py-2 text-center relative"
                    onMouseEnter={() => setHoveredCell({ row: rowIdx, col: colIdx })}
                    onMouseLeave={() => setHoveredCell(null)}
                  >
                    {val ? (
                      <span className="inline-block w-5 h-5 rounded-md bg-[var(--color-accent-cyan)]/20 border border-[var(--color-accent-cyan)]/40 hover:bg-[var(--color-accent-cyan)]/30 transition-colors cursor-default">
                        <svg className="w-3 h-3 mx-auto mt-1 text-[var(--color-accent-cyan)]" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      </span>
                    ) : (
                      <span className="inline-block w-5 h-5 rounded-md bg-[var(--color-surface-hover)] cursor-default" />
                    )}

                    {/* Hover tooltip */}
                    {hoveredCell?.row === rowIdx && hoveredCell?.col === colIdx && (
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 rounded-lg bg-[var(--color-base-800)] border border-[var(--color-border-subtle)] shadow-lg text-left whitespace-nowrap z-20 pointer-events-none">
                        <p className="text-[11px] font-medium text-[var(--color-text-primary)] truncate max-w-[200px]">
                          {doc}
                        </p>
                        <p className="text-[10px] text-[var(--color-text-muted)]">
                          {themes[colIdx]}: {val ? '✅ Covered' : '❌ Not covered'}
                        </p>
                      </div>
                    )}
                  </td>
                ))}
                <td className="px-3 py-2 text-center">
                  <span className={`text-xs font-semibold ${docCoverage[rowIdx] / themes.length > 0.6
                      ? 'text-[var(--color-accent-emerald)]'
                      : docCoverage[rowIdx] / themes.length > 0.3
                        ? 'text-[var(--color-accent-amber)]'
                        : 'text-[var(--color-accent-rose)]'
                    }`}>
                    {docCoverage[rowIdx]}/{themes.length}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
