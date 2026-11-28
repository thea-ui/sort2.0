import React from 'react';
import { CheckCircle2, Layers, Recycle } from 'lucide-react';

interface TeacherSnapshotWidgetProps {
  totalReports: number;
  resolvedReports: number;
  progressPercent: number;
  wasteReports: number;
  assetReports: number;
  className?: string;
}

const RING_RADIUS = 26;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const TeacherSnapshotWidget: React.FC<TeacherSnapshotWidgetProps> = ({
  totalReports,
  resolvedReports,
  progressPercent,
  wasteReports,
  assetReports,
  className = '',
}) => {
  const clampedProgress = Math.min(100, Math.max(0, progressPercent));
  const ringOffset = RING_CIRCUMFERENCE * (1 - clampedProgress / 100);

  return (
    <section
      aria-label="Your faculty snapshot"
      className={`relative overflow-hidden rounded-3xl border border-[var(--on-primary)]/10 bg-[var(--primary)] p-5 text-[var(--on-primary)] shadow-[0_24px_48px_-20px_rgba(15,23,42,0.55)] ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 240 120"
        className="pointer-events-none absolute -bottom-5 -right-8 h-28 w-60 text-[var(--accent-bright)]"
      >
        <path
          d="M0 82c28-26 56 18 88-2 30-19 46-50 86-46 26 3 48 20 66 34v52H0V82Z"
          fill="currentColor"
          fillOpacity="0.14"
        />
        <path
          d="M0 102c34-20 62 10 96-6 32-15 60-42 100-30 18 5 32 16 44 26v28H0v-18Z"
          fill="var(--gold)"
          fillOpacity="0.1"
        />
      </svg>

      <div className="relative">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[var(--on-primary)] opacity-55">
          Your faculty snapshot
        </p>

        <div className="mt-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-end gap-1.5">
              <span className="font-mono text-[36px] font-bold leading-none tabular-nums text-[var(--on-primary)]">
                {totalReports}
              </span>
              <span className="pb-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--on-primary)] opacity-55">
                Reports filed
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex min-h-6 items-center gap-1 rounded-full border border-[var(--on-primary)]/10 bg-[var(--on-primary)]/10 px-2 py-0.5 text-[10px] font-bold text-[var(--on-primary)] opacity-90">
                <Recycle size={11} aria-hidden="true" />
                <span className="font-mono tabular-nums">{wasteReports}</span>
                <span className="opacity-70">waste</span>
              </span>

              <span className="inline-flex min-h-6 items-center gap-1 rounded-full border border-[var(--on-primary)]/10 bg-[var(--on-primary)]/10 px-2 py-0.5 text-[10px] font-bold text-[var(--on-primary)] opacity-90">
                <Layers size={11} aria-hidden="true" />
                <span className="font-mono tabular-nums">{assetReports}</span>
                <span className="opacity-70">assets</span>
              </span>
            </div>
          </div>

          {totalReports > 0 && (
            <div className="relative grid h-16 w-16 shrink-0 place-items-center">
              <svg
                viewBox="0 0 64 64"
                role="img"
                aria-label={`${clampedProgress}% of reports resolved`}
                className="h-16 w-16 -rotate-90"
              >
                <circle
                  cx="32"
                  cy="32"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="var(--on-primary)"
                  strokeOpacity="0.14"
                  strokeWidth="5.5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="var(--success)"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                  style={{
                    transition:
                      'stroke-dashoffset 700ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                />
              </svg>
              <span className="absolute inset-0 grid place-items-center font-mono text-[13px] font-bold tabular-nums text-[var(--on-primary)]">
                {clampedProgress}%
              </span>
            </div>
          )}
        </div>

        <div className="mt-4 flex min-h-12 items-center gap-3 rounded-2xl border border-[var(--on-primary)]/10 bg-[var(--on-primary)]/10 p-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--on-primary)]/10 text-[var(--success)]">
            <CheckCircle2 size={15} aria-hidden="true" />
          </span>

          <div className="min-w-0 flex-1">
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--on-primary)] opacity-60">
              Resolution progress
            </span>
            <span className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-[var(--on-primary)]/15">
              <span
                className="block h-full rounded-full bg-[var(--success)] transition-[width] duration-700"
                style={{ width: `${clampedProgress}%` }}
              />
            </span>
            <span className="mt-1.5 block text-[10.5px] font-semibold text-[var(--on-primary)] opacity-65">
              {totalReports > 0
                ? `${resolvedReports} of ${totalReports} reports resolved`
                : 'No reports filed yet'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
