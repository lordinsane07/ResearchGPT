import { useState, useCallback, useRef } from 'react';
import axios from 'axios';
import { useAuthStore } from '../store/authStore';

interface UploadedDoc {
  id: string;
  title: string;
  chunks: number;
}

interface DocumentUploadProps {
  onUploaded?: (title: string) => void;
}

export default function DocumentUpload({ onUploaded }: DocumentUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploaded, setUploaded] = useState<UploadedDoc[]>([]);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const token = useAuthStore((s) => s.token);

  const handleUpload = useCallback(async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Only PDF files are supported');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('File size must be under 20MB');
      return;
    }

    setError('');
    setIsUploading(true);
    setProgress(0);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const { data } = await axios.post('/api/documents/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          Authorization: `Bearer ${token}`,
        },
        onUploadProgress: (e) => {
          if (e.total) setProgress(Math.round((e.loaded / e.total) * 100));
        },
      });

      const doc: UploadedDoc = {
        id: data.documentId,
        title: data.title || file.name,
        chunks: data.chunks || 0,
      };

      setUploaded((prev) => [...prev, doc]);
      onUploaded?.(doc.title);

    } catch (err: any) {
      setError(err.response?.data?.error || 'Upload failed');
    } finally {
      setIsUploading(false);
      setProgress(0);
    }
  }, [token, onUploaded]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleUpload(file);
  }, [handleUpload]);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const onDragLeave = useCallback(() => setIsDragging(false), []);

  return (
    <div className="w-full max-w-lg mx-auto">
      <div
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onClick={() => fileRef.current?.click()}
        className="relative p-8 rounded-2xl cursor-pointer transition-all duration-300 text-center"
        style={{
          background: isDragging ? 'rgba(34, 211, 238, 0.08)' : 'rgba(255, 255, 255, 0.02)',
          border: `2px dashed ${isDragging ? 'var(--color-accent-cyan)' : 'var(--color-glass-border)'}`,
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".pdf"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleUpload(file);
          }}
          className="hidden"
        />

        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="1.5" className="mx-auto mb-3"
          style={{ color: isDragging ? 'var(--color-accent-cyan)' : 'var(--color-text-muted)' }}
        >
          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>

        <p className="text-sm font-medium" style={{ color: 'var(--color-text-primary)' }}>
          {isDragging ? 'Drop PDF here' : 'Drop PDF or click to upload'}
        </p>
        <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
          Max 20MB · PDF only · Auto-chunked & embedded
        </p>

        {isUploading && (
          <div className="mt-4">
            <div className="h-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.1)' }}>
              <div className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progress}%`,
                  background: 'linear-gradient(90deg, var(--color-accent-cyan), var(--color-accent-teal))',
                }}
              />
            </div>
            <p className="text-xs mt-1" style={{ color: 'var(--color-accent-cyan)' }}>
              {progress}% — Processing...
            </p>
          </div>
        )}
      </div>

      {error && (
        <p className="mt-3 text-xs text-center" style={{ color: 'var(--color-accent-rose)' }}>
          {error}
        </p>
      )}

      {uploaded.length > 0 && (
        <div className="mt-4 space-y-2">
          {uploaded.map((doc) => (
            <div key={doc.id} className="flex items-center gap-3 p-3 rounded-xl"
              style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--color-glass-border)' }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" strokeWidth="2"
                style={{ color: 'var(--color-accent-emerald)', flexShrink: 0 }}
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <div className="flex-1 min-w-0">
                <p className="text-sm truncate" style={{ color: 'var(--color-text-primary)' }}>{doc.title}</p>
                <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{doc.chunks} chunks indexed</p>
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); onUploaded?.(doc.title); }}
                className="flex-shrink-0 px-3 py-1 rounded-lg text-xs font-medium transition-colors"
                style={{
                  background: 'rgba(34, 211, 238, 0.1)',
                  color: 'var(--color-accent-cyan)',
                  border: '1px solid rgba(34, 211, 238, 0.2)',
                }}
              >
                Research this →
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}