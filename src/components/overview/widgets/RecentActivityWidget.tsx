import React from 'react';
import { Clock, FileText } from 'lucide-react';
import type { HomeActivityItem } from '../types';
import { WidgetHeader, WidgetShell } from '../ui/WidgetShell';

interface RecentActivityWidgetProps {
  items: HomeActivityItem[];
  title?: string;
  onOpenReport: (reportId: string) => void;
  onReport: () => void;
  className?: string;
}

export const RecentActivityWidget: React.FC<RecentActivityWidgetProps> = ({
  items,
  title = 'Recent activity',
  onOpenReport,
  onReport,
  className = '',
}) => (
  <WidgetShell className={className} ariaLabel={title}>
    <WidgetHeader title={title} icon={Clock} />

    {items.length > 0 ? (
      <ul className="divide-y divide-[var(--primary)]/10 border-t border-[var(--primary)]/10">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onOpenReport(item.id)}
              aria-label={`Open ${item.title}. ${item.statusLabel}. ${item.location}, ${item.timeLabel}.`}
              className="flex min-h-[58px] w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors active:bg-[var(--accent)]/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]/40"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--accent)]/10 text-[var(--accent-darker)]">
                <FileText size={15} aria-hidden="true" />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] font-bold leading-snug text-[var(--text-strong)]">
                  {item.title}
                </span>
                <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[10.5px] font-medium text-[var(--text-strong)]/55">
                  <span className="truncate">{item.location}</span>
                  <span aria-hidden="true">·</span>
                  <time
                    dateTime={item.timestamp}
                    className="shrink-0 font-mono text-[9.5px] tabular-nums"
                  >
                    {item.timeLabel}
                  </time>
                  <span
                    className={`ml-0.5 inline-flex shrink-0 items-center gap-1 text-[9px] font-extrabold uppercase tracking-wide ${item.statusText}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${item.statusDot}`}
                      aria-hidden="true"
                    />
                    {item.statusLabel}
                  </span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    ) : (
      <div className="border-t border-[var(--primary)]/10 px-4 pb-6 pt-5 text-center">
        <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-[var(--accent)]/10 text-[var(--accent-darker)]">
          <FileText size={17} aria-hidden="true" />
        </span>
        <p className="mt-3 text-[12px] font-bold text-[var(--text-strong)]">No reports yet</p>
        <p className="mx-auto mt-1 max-w-[220px] text-[11px] font-medium leading-relaxed text-[var(--text-strong)]/55">
          Report a full bin and start earning eco-points.
        </p>
        <button
          type="button"
          onClick={onReport}
          className="mt-3 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-[var(--accent-darker)] px-4 text-[11px] font-extrabold text-white transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40"
        >
          Report a bin
        </button>
      </div>
    )}
  </WidgetShell>
);
