/**
 * ResearchGPT — Research Input Component
 * Large focused input with depth selector, smart autocomplete, and submit.
 * Exposes setQuery via forwardRef so Home.tsx can prefill after PDF upload.
 */

import { useState, useRef, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import axios from 'axios';
import type { ResearchDepth } from '../store/sessionStore';

interface ResearchInputProps {
  onSubmit: (query: string, depth: ResearchDepth) => void;
  isLoading?: boolean;
  suggestions?: string[];
}

export interface ResearchInputHandle {
  setQuery: (q: string) => void;
}

interface AutocompleteResult {
  _id: string;
  title: string;
  source: string;
}

const DEPTH_OPTIONS: { value: ResearchDepth; label: string; desc: string; time: string }[] = [
  { value: 'surface', label: 'Quick', desc: 'Top 5 sources, ~15s', time: '~15s' },
  { value: 'standard', label: 'Standard', desc: 'Top 15 sources, full pipeline', time: '~60s' },
  { value: 'deep', label: 'Deep', desc: 'Top 30 sources, multi-pass', time: '~120s' },
];

const ResearchInput = forwardRef<ResearchInputHandle, ResearchInputProps>(
  ({ onSubmit, isLoading = false, suggestions = [] }, ref) => {
    const [query, setQuery] = useState('');
    const [depth, setDepth] = useState<ResearchDepth>('standard');
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [autocompleteResults, setAutocompleteResults] = useState<AutocompleteResult[]>([]);
    const [showAutocomplete, setShowAutocomplete] = useState(false);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Expose setQuery to parent via ref
    useImperativeHandle(ref, () => ({
      setQuery: (q: string) => {
        setQuery(q);
        inputRef.current?.focus();
      },
    }));

    useEffect(() => {
      inputRef.current?.focus();
    }, []);

    const handleQueryChange = useCallback((value: string) => {
      setQuery(value);

      if (debounceTimer.current) clearTimeout(debounceTimer.current);

      if (value.trim().length < 3) {
        setAutocompleteResults([]);
        setShowAutocomplete(false);
        return;
      }

      debounceTimer.current = setTimeout(async () => {
        try {
          const { data } = await axios.get('/api/documents/search', {
            params: { q: value.trim() },
          });
          const results = (data.documents || data.results || []).slice(0, 3);
          setAutocompleteResults(results);
          setShowAutocomplete(results.length > 0);
        } catch {
          setAutocompleteResults([]);
          setShowAutocomplete(false);
        }
      }, 300);
    }, []);

    useEffect(() => {
      return () => {
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
      };
    }, []);

    const handleSubmit = () => {
      if (query.trim().length === 0 || isLoading) return;
      setShowAutocomplete(false);
      onSubmit(query.trim(), depth);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSubmit();
      }
      if (e.key === 'Escape') {
        setShowAutocomplete(false);
      }
    };

    return (
      <div className="w-full max-w-3xl mx-auto animate-[fade-in_0.4s_ease-out]">
        <div className="relative group">
          <div className="absolute -inset-0.5 bg-gradient-to-r from-[var(--color-accent-cyan)] to-[var(--color-accent-teal)] rounded-2xl opacity-20 group-hover:opacity-30 transition-opacity blur" />
          <div className="relative glass-strong rounded-2xl p-1">
            <textarea
              ref={inputRef}
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={() => autocompleteResults.length > 0 && setShowAutocomplete(true)}
              onBlur={() => setTimeout(() => setShowAutocomplete(false), 200)}
              placeholder="What would you like to research?"
              rows={3}
              aria-label="Research query input"
              className="w-full bg-transparent text-[var(--color-text-primary)] text-lg px-6 py-4 rounded-xl resize-none placeholder:text-[var(--color-text-muted)] focus:outline-none"
              disabled={isLoading}
            />

            <div className="flex items-center justify-between px-4 pb-3">
              <button
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-all"
                aria-label="Toggle depth selector"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                </svg>
                <span>Depth: {DEPTH_OPTIONS.find(d => d.value === depth)?.label}</span>
                <svg className={`w-3 h-3 transition-transform ${showAdvanced ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              <button
                onClick={handleSubmit}
                disabled={query.trim().length === 0 || isLoading}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-sm bg-gradient-to-r from-[var(--color-accent-cyan)] to-[var(--color-accent-teal)] text-[var(--color-base-900)] hover:shadow-[var(--shadow-glow-cyan)] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                aria-label="Start research"
              >
                {isLoading ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span>Researching…</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <span>Research</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {showAutocomplete && autocompleteResults.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-2 z-20 glass-strong rounded-xl overflow-hidden shadow-xl border border-[var(--color-border-subtle)] animate-[slide-up_0.15s_ease-out]">
              <div className="px-4 py-2 border-b border-[var(--color-border-subtle)]">
                <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">📚 From your library</p>
              </div>
              {autocompleteResults.map((doc) => (
                <button
                  key={doc._id}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setQuery(doc.title);
                    setShowAutocomplete(false);
                  }}
                  className="w-full text-left px-4 py-3 hover:bg-[var(--color-surface-hover)]/50 transition-colors flex items-center gap-3"
                >
                  <svg className="w-4 h-4 flex-shrink-0 text-[var(--color-accent-cyan)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <div className="min-w-0">
                    <p className="text-sm text-[var(--color-text-primary)] truncate">{doc.title}</p>
                    <p className="text-[10px] text-[var(--color-text-muted)]">{doc.source}</p>
                  </div>
                </button>
              ))}
              <div className="px-4 py-2 border-t border-[var(--color-border-subtle)]">
                <button
                  onMouseDown={(e) => { e.preventDefault(); handleSubmit(); }}
                  className="text-xs text-[var(--color-accent-cyan)] hover:underline"
                >
                  🔬 Research "{query.trim().slice(0, 40)}" as a topic instead →
                </button>
              </div>
            </div>
          )}
        </div>

        {showAdvanced && (
          <div className="mt-3 glass rounded-xl p-4 animate-[slide-up_0.3s_ease-out]">
            <p className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wider mb-3">Research Depth</p>
            <div className="grid grid-cols-3 gap-2">
              {DEPTH_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setDepth(opt.value)}
                  className={`p-3 rounded-lg text-left transition-all ${
                    depth === opt.value
                      ? 'bg-[var(--color-accent-cyan)]/10 border border-[var(--color-accent-cyan)]/40 text-[var(--color-text-accent)]'
                      : 'bg-[var(--color-surface-hover)]/50 border border-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
                  }`}
                  aria-label={`Set depth to ${opt.label}`}
                >
                  <span className="block font-medium text-sm">{opt.label}</span>
                  <span className="block text-xs mt-1 opacity-70">{opt.desc}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {suggestions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestions.map((s, i) => (
              <button
                key={i}
                onClick={() => setQuery(s)}
                className="px-3 py-1.5 rounded-lg text-xs glass text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-accent-cyan)]/30 transition-all"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <p className="mt-4 text-center text-xs text-[var(--color-text-muted)]">
          Press <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-surface-card)] text-[var(--color-text-secondary)] font-mono text-[10px]">Enter</kbd> to search · <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-surface-card)] text-[var(--color-text-secondary)] font-mono text-[10px]">Shift+Enter</kbd> for new line
        </p>
      </div>
    );
  }
);

ResearchInput.displayName = 'ResearchInput';
export default ResearchInput;