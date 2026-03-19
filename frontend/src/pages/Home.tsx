import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import ResearchInput from '../components/ResearchInput';
import DocumentUpload from '../components/DocumentUpload';
import type { ResearchDepth } from '../store/sessionStore';
import { useAuthStore } from '../store/authStore';

export default function Home() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const researchInputRef = useRef<{ setQuery: (q: string) => void } | null>(null);

  const handleSubmit = async (query: string, depth: ResearchDepth) => {
    try {
      const { data } = await axios.post('/api/research/query', { query, depth });
      navigate(`/session/${data.sessionId}`);
    } catch (err) {
      console.error('Failed to start research:', err);
    }
  };

  const handleDocumentUploaded = (title: string) => {
    const query = `Analyze and summarize the key findings from my uploaded document: "${title}"`;
    researchInputRef.current?.setQuery(query);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-16 relative overflow-hidden">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-gradient-to-b from-[var(--color-accent-cyan)]/5 to-transparent rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-gradient-to-tl from-[var(--color-accent-violet)]/5 to-transparent rounded-full blur-3xl pointer-events-none" />

      <div className="text-center mb-12 animate-[slide-up_0.5s_ease-out] relative z-10">
        <div className="flex items-center justify-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[var(--color-accent-cyan)] to-[var(--color-accent-teal)] flex items-center justify-center">
            <svg className="w-6 h-6 text-[var(--color-base-900)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-[var(--color-text-primary)] to-[var(--color-text-secondary)] bg-clip-text text-transparent">
            ResearchGPT
          </h1>
        </div>
        <p className="text-[var(--color-text-muted)] text-base max-w-md mx-auto">
          Autonomous research intelligence. Deep, citation-grounded synthesis in seconds.
        </p>
      </div>

      <div className="relative z-10 w-full mb-12">
        <ResearchInput
          ref={researchInputRef}
          onSubmit={handleSubmit}
          suggestions={[
            'Compare transformer architectures for NLP',
            'State of federated learning in healthcare',
            'Recent advances in quantum error correction',
          ]}
        />
      </div>

      <div className="relative z-10 w-full mb-16 animate-[fade-in_0.6s_ease-out]">
        <div className="flex items-center gap-4 max-w-lg mx-auto mb-6">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[var(--color-glass-border)]" />
          <span className="text-xs uppercase tracking-wider text-[var(--color-text-muted)]">Or analyze custom documents</span>
          <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[var(--color-glass-border)]" />
        </div>
        <DocumentUpload onUploaded={handleDocumentUploaded} />
      </div>

      {user && (
        <div className="mt-16 flex items-center gap-8 text-xs text-[var(--color-text-muted)] animate-[fade-in_0.4s_ease-out] relative z-10">
          <div className="flex items-center gap-1.5">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>{user.researchProfile.totalSessions} sessions</span>
          </div>
          <div className="flex items-center gap-1.5">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
            </svg>
            <span>{user.researchProfile.expertiseAreas.length} expertise areas</span>
          </div>
        </div>
      )}
    </div>
  );
}