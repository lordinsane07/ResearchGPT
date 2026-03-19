import { useState, useCallback, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import InlineAnnotation from './InlineAnnotation';
import type { Annotation } from '../store/annotationStore';

interface LiteratureReviewProps {
  content: string;
  sessionId: string;
  annotations?: Annotation[];
  onAnnotationAdd?: (annotation: Omit<Annotation, 'id' | 'createdAt'>) => void;
}

export default function LiteratureReview({
  content,
  sessionId,
  annotations = [],
  onAnnotationAdd,
}: LiteratureReviewProps) {
  const [selectedText, setSelectedText] = useState('');
  const [selectionRect, setSelectionRect] = useState<DOMRect | null>(null);

  const handleTextSelect = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) {
      setSelectedText('');
      setSelectionRect(null);
      return;
    }

    const text = selection.toString().trim();
    if (text.length < 3) return;

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    setSelectedText(text);
    setSelectionRect(rect);
  }, []);

  const handleAnnotationSubmit = useCallback(
    (note: string) => {
      if (onAnnotationAdd && selectedText) {
        onAnnotationAdd({
          sessionId,
          selectedText,
          note,
          tab: 'review',
        });
      }
      setSelectedText('');
      setSelectionRect(null);
      window.getSelection()?.removeAllRanges();
    },
    [onAnnotationAdd, selectedText, sessionId],
  );

  const handleAnnotationDismiss = useCallback(() => {
    setSelectedText('');
    setSelectionRect(null);
  }, []);

  if (!content) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-[var(--color-surface-hover)] flex items-center justify-center">
            <svg className="w-6 h-6 text-[var(--color-text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          </div>
          <p className="text-sm text-[var(--color-text-muted)]">
            Literature review will appear here once synthesis is complete.
          </p>
        </div>
      </div>
    );
  }

  // Pre-process content to inject mark tags for annotations
  // We do this BEFORE markdown rendering so that markdown doesn't break our tags
  const processedContent = useMemo(() => {
    let highlighted = content;
    const sortedAnnotations = [...annotations]
      .filter((a) => a.tab === 'review')
      .sort((a, b) => b.selectedText.length - a.selectedText.length);

    for (const ann of sortedAnnotations) {
      const escaped = ann.selectedText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      highlighted = highlighted.replace(
        new RegExp(escaped, 'g'),
        `<mark class="annotation-highlight" title="${ann.note.replace(/"/g, '&quot;')}">${ann.selectedText}</mark>`,
      );
    }
    return highlighted;
  }, [content, annotations]);

  return (
    <div className="prose prose-invert max-w-none animate-[fade-in_0.3s_ease-out] relative">
      <div
        className="text-[var(--color-text-secondary)] leading-relaxed literature-review-content"
        onMouseUp={handleTextSelect}
      >
        <ReactMarkdown
          rehypePlugins={[rehypeRaw]}
          components={{
            p: ({ children }) => <p className="mb-4 whitespace-pre-wrap">{children}</p>,
          }}
        >
          {processedContent}
        </ReactMarkdown>
      </div>

      {/* Annotation toolbar */}
      {selectedText && selectionRect && (
        <InlineAnnotation
          selectedText={selectedText}
          rect={selectionRect}
          onSubmit={handleAnnotationSubmit}
          onDismiss={handleAnnotationDismiss}
        />
      )}

      <style>{`
        .annotation-highlight {
          background: rgba(250, 204, 21, 0.2);
          border-bottom: 2px solid rgba(250, 204, 21, 0.5);
          padding: 0 2px;
          border-radius: 2px;
          cursor: help;
        }
      `}</style>
    </div>
  );
}
