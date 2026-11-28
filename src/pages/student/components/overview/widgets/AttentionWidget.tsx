import React from 'react';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import type { Offense } from '../../../../../types';

interface AttentionWidgetProps {
  offenses: Offense[];
  onOpen: (reportId?: string | null) => void;
  className?: string;
}

export const AttentionWidget: React.FC<AttentionWidgetProps> = ({
  offenses,
  onOpen,
  className = '',
}) => {
  if (offenses.length === 0) return null;
  const first = offenses[0];

  return (
    <button
      type="button"
      onClick={() => onOpen(first.reportId)}
      aria-label={`Open the report linked to ${first.description}`}
      className={`flex min-h-[60px] w-full cursor-pointer items-center gap-3 rounded-2xl border border-[var(--warning)]/30 bg-[var(--warning)]/5 p-3 text-left transition-all duration-150 hover:bg-[var(--warning)]/10 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40 ${className}`}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--warning)]/15 text-[var(--warning-strong)]">
        <AlertTriangle size={15} aria-hidden="true" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-[11.5px] font-extrabold text-[var(--warning-strong)]">
          {offenses.length} offense{offenses.length === 1 ? '' : 's'} on record
        </span>
        <span className="mt-0.5 block truncate text-[10.5px] font-medium text-[var(--text-strong)]/60">
          {first.description}
        </span>
      </span>

      <ChevronRight size={15} className="shrink-0 text-[var(--warning-strong)]/50" aria-hidden="true" />
    </button>
  );
};
