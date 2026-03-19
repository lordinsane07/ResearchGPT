/**
 * ResearchGPT — Output Tabs
 * Reusable tab bar for the 5-tab results workspace.
 */

type TabId = 'review' | 'gaps' | 'comparative' | 'report' | 'matrix';

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'review', label: 'Literature Review', icon: '📄' },
  { id: 'gaps', label: 'Research Gaps', icon: '🔍' },
  { id: 'comparative', label: 'Comparative', icon: '📊' },
  { id: 'report', label: 'Full Report', icon: '📋' },
  { id: 'matrix', label: 'Citation Matrix', icon: '🗺️' },
];

interface OutputTabsProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
}

export type { TabId };

export default function OutputTabs({ activeTab, onTabChange }: OutputTabsProps) {
  return (
    <nav
      className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-primary)]"
      aria-label="Result tabs"
    >
      <div className="max-w-6xl mx-auto flex overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-all whitespace-nowrap ${
              activeTab === tab.id
                ? 'border-[var(--color-accent-cyan)] text-[var(--color-accent-cyan)]'
                : 'border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]'
            }`}
            aria-label={`View ${tab.label}`}
            aria-selected={activeTab === tab.id}
            role="tab"
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
