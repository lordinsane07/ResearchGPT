/**
 * ResearchGPT — Evidence Confidence Badge
 * Visual indicator of finding reliability based on source count, recency, and citations.
 */

interface EvidenceConfidenceBadgeProps {
  /** Number of sources corroborating this finding */
  sourceCount: number;
  /** Year of the most recent supporting source */
  recentYear?: number;
  /** Total citation count across supporting sources */
  citationCount?: number;
  /** Size variant */
  size?: 'sm' | 'md';
}

export default function EvidenceConfidenceBadge({
  sourceCount,
  recentYear,
  citationCount = 0,
  size = 'sm',
}: EvidenceConfidenceBadgeProps) {
  // Calculate confidence score (0-1)
  const score = calculateConfidence(sourceCount, recentYear, citationCount);
  const { label, color, bgColor } = getConfidenceLevel(score);

  const sizeClasses = size === 'sm' ? 'text-[10px] px-1.5 py-0.5' : 'text-xs px-2 py-1';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-medium ${sizeClasses}`}
      style={{ color, background: bgColor, border: `1px solid ${color}33` }}
      title={`Confidence: ${Math.round(score * 100)}% (${sourceCount} sources${recentYear ? `, latest ${recentYear}` : ''}${citationCount ? `, ${citationCount} citations` : ''})`}
    >
      {/* Dot indicator */}
      <span
        className="w-1.5 h-1.5 rounded-full"
        style={{ background: color }}
      />
      {label}
    </span>
  );
}

function calculateConfidence(
  sourceCount: number,
  recentYear?: number,
  citationCount: number = 0,
): number {
  let score = 0;

  // Source count factor (0-0.4): more sources = higher confidence
  score += Math.min(sourceCount / 5, 1) * 0.4;

  // Recency factor (0-0.3): more recent = higher confidence
  if (recentYear) {
    const currentYear = new Date().getFullYear();
    const age = currentYear - recentYear;
    score += Math.max(0, 1 - age / 10) * 0.3;
  } else {
    score += 0.1; // Base recency if unknown
  }

  // Citation count factor (0-0.3): more citations = higher confidence
  score += Math.min(citationCount / 50, 1) * 0.3;

  return Math.min(score, 1);
}

function getConfidenceLevel(score: number): { label: string; color: string; bgColor: string } {
  if (score >= 0.7) {
    return { label: 'High', color: '#34d399', bgColor: 'rgba(52, 211, 153, 0.1)' };
  }
  if (score >= 0.4) {
    return { label: 'Medium', color: '#fbbf24', bgColor: 'rgba(251, 191, 36, 0.1)' };
  }
  return { label: 'Low', color: '#f87171', bgColor: 'rgba(248, 113, 113, 0.1)' };
}
