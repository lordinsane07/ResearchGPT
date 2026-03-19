/**
 * ResearchGPT — Inline Annotation Component
 * Floating toolbar that appears on text selection, allowing users to add notes.
 */

import { useState, useRef, useEffect } from 'react';

interface InlineAnnotationProps {
  selectedText: string;
  rect: DOMRect;
  onSubmit: (note: string) => void;
  onDismiss: () => void;
}

export default function InlineAnnotation({
  selectedText,
  rect,
  onSubmit,
  onDismiss,
}: InlineAnnotationProps) {
  const [note, setNote] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Position the toolbar above the selection
  const top = rect.top + window.scrollY - 8;
  const left = Math.max(16, Math.min(rect.left + rect.width / 2, window.innerWidth - 180));

  useEffect(() => {
    if (isExpanded && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isExpanded]);

  // Close on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onDismiss();
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onDismiss]);

  const handleSubmit = () => {
    if (note.trim()) {
      onSubmit(note.trim());
      setNote('');
      setIsExpanded(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
    if (e.key === 'Escape') {
      onDismiss();
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed z-50 animate-[slide-up_0.15s_ease-out]"
      style={{
        top: `${top}px`,
        left: `${left}px`,
        transform: 'translate(-50%, -100%)',
      }}
    >
      {!isExpanded ? (
        /* Quick toolbar */
        <div className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[var(--color-base-800)] border border-[var(--color-border-subtle)] shadow-xl">
          <button
            onClick={() => setIsExpanded(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--color-accent-amber)] hover:bg-[var(--color-accent-amber)]/10 transition-colors"
            aria-label="Add annotation"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
            </svg>
            Annotate
          </button>
          <button
            onClick={onDismiss}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors"
            aria-label="Dismiss"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ) : (
        /* Expanded note input */
        <div className="w-72 rounded-xl bg-[var(--color-base-800)] border border-[var(--color-border-subtle)] shadow-xl overflow-hidden">
          <div className="px-3 py-2 border-b border-[var(--color-border-subtle)]">
            <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Annotating
            </p>
            <p className="text-xs text-[var(--color-text-secondary)] line-clamp-2 italic">
              "{selectedText.slice(0, 100)}{selectedText.length > 100 ? '…' : ''}"
            </p>
          </div>
          <div className="p-3">
            <textarea
              ref={inputRef}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Add your note…"
              rows={2}
              className="w-full bg-[var(--color-surface-hover)] text-sm text-[var(--color-text-primary)] rounded-lg px-3 py-2 resize-none placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--color-accent-amber)]/50"
            />
            <div className="flex items-center justify-between mt-2">
              <button
                onClick={onDismiss}
                className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                disabled={!note.trim()}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-accent-amber)]/15 text-[var(--color-accent-amber)] hover:bg-[var(--color-accent-amber)]/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Save Note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
