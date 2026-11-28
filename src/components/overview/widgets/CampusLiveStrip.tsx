import React from 'react';
import { CalendarDays } from 'lucide-react';
import { widgetSurface } from '../ui/WidgetShell';

interface CampusLiveStripProps {
  reportsToday: number;
  className?: string;
}

/**
 * Read-only campus pulse. Deliberately not a button: the Bin Map tab already
 * owns navigation, so this strip only provides a live glance.
 */
export const CampusLiveStrip: React.FC<CampusLiveStripProps> = ({
  reportsToday,
  className = '',
}) => (
  <section
    aria-label={`Today's campus reports: ${reportsToday}`}
    className={`${widgetSurface} relative flex min-h-16 w-full items-center justify-between gap-3 overflow-hidden px-4 py-3 xl:min-h-0 xl:flex-col xl:items-start xl:justify-center xl:px-5 xl:py-5 ${className}`}
  >
    <CalendarDays
      size={44}
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-1 -right-1 hidden text-[var(--success)]/10 xl:block"
    />

    <div className="relative min-w-0">
      <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-strong)]/55">
        Campus activity
      </p>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className="font-mono text-[24px] font-bold leading-none tabular-nums text-[var(--text-strong)]">
          {reportsToday}
        </span>
        <span className="text-[11px] font-semibold text-[var(--text-strong)]/55">
          {reportsToday === 1 ? 'report today' : 'reports today'}
        </span>
      </p>
    </div>

    <div className="relative flex shrink-0 items-center gap-1.5">
      {reportsToday > 0 ? (
        <>
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" aria-hidden="true" />
          <span className="text-[9.5px] font-bold uppercase tracking-wide text-[var(--text-strong)]/60">
            Live
          </span>
        </>
      ) : (
        <span className="text-[10px] font-semibold text-[var(--text-strong)]/50">Quiet day</span>
      )}
    </div>
  </section>
);
