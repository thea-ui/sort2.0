import React from 'react';
import { ArrowRight, Award, FileText, Trophy } from 'lucide-react';

interface EcoSnapshotWidgetProps {
  points: number;
  rank: number | null;
  rankLoading: boolean;
  totalReports: number;
  progressPercent: number;
  pointsToCertificate: number;
  certificateUnlocked: boolean;
  milestoneEarned: boolean;
  onOpenVault: () => void;
  className?: string;
}

const RING_RADIUS = 26;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const EcoSnapshotWidget: React.FC<EcoSnapshotWidgetProps> = ({
  points,
  rank,
  rankLoading,
  totalReports,
  progressPercent,
  pointsToCertificate,
  certificateUnlocked,
  milestoneEarned,
  onOpenVault,
  className = '',
}) => {
  const clampedProgress = Math.min(100, Math.max(0, progressPercent));
  const ringOffset = RING_CIRCUMFERENCE * (1 - clampedProgress / 100);

  return (
    <section
      aria-label="Your eco snapshot"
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
          Your eco snapshot
        </p>

        <div className="mt-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-end gap-1.5">
              <span className="font-mono text-[36px] font-bold leading-none tabular-nums text-[var(--on-primary)]">
                {points}
              </span>
              <span className="pb-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--on-primary)] opacity-55">
                Eco-points
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex min-h-6 items-center gap-1 rounded-full bg-[var(--gold-strong)] px-2 py-0.5 text-[10px] font-extrabold text-white">
                <Trophy size={11} aria-hidden="true" />
                {rankLoading ? (
                  <span className="inline-block h-2 w-5 animate-pulse rounded bg-white/30 motion-reduce:animate-none" />
                ) : (
                  <span className="font-mono tabular-nums">{rank ? `#${rank}` : '\u2014'}</span>
                )}
                <span className="font-bold opacity-70">rank</span>
              </span>

              <span className="inline-flex min-h-6 items-center gap-1 rounded-full border border-[var(--on-primary)]/10 bg-[var(--on-primary)]/10 px-2 py-0.5 text-[10px] font-bold text-[var(--on-primary)] opacity-90">
                <FileText size={11} aria-hidden="true" />
                <span className="font-mono tabular-nums">{totalReports}</span>
                <span className="opacity-70">reports</span>
              </span>
            </div>
          </div>

          {!milestoneEarned && (
            <div className="relative grid h-16 w-16 shrink-0 place-items-center">
              <svg
                viewBox="0 0 64 64"
                role="img"
                aria-label={`${clampedProgress}% of the Eco-Milestone goal`}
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
                  stroke="var(--gold)"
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

        <button
          type="button"
          onClick={onOpenVault}
          aria-label={
            milestoneEarned
              ? 'Open your certificate vault'
              : `Open certificate vault. ${pointsToCertificate} points to unlock.`
          }
          className="mt-4 flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl border border-[var(--on-primary)]/10 bg-[var(--on-primary)]/10 p-3 text-left transition-all duration-150 hover:bg-[var(--on-primary)]/[0.15] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--on-primary)]/40"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--on-primary)]/10 text-[var(--on-primary)]">
            <Award size={15} aria-hidden="true" />
          </span>

          <span className="min-w-0 flex-1">
            {milestoneEarned ? (
              <span className="block text-[11px] font-extrabold text-[var(--on-primary)]">
                Eco-Milestone earned
              </span>
            ) : (
              <>
                <span className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--on-primary)] opacity-60">
                  Eco-Milestone
                </span>
                <span className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-[var(--on-primary)]/15">
                  <span
                    className="block h-full rounded-full bg-[var(--gold)] transition-[width] duration-700"
                    style={{ width: `${clampedProgress}%` }}
                  />
                </span>
                <span className="mt-1.5 block text-[10.5px] font-semibold text-[var(--on-primary)] opacity-65">
                  {certificateUnlocked
                    ? 'Certificate unlocked \u2014 claim it in your vault'
                    : `${pointsToCertificate} pts to unlock`}
                </span>
              </>
            )}
          </span>

          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--on-primary)]/10 text-[var(--on-primary)]">
            <ArrowRight size={14} aria-hidden="true" />
          </span>
        </button>
      </div>
    </section>
  );
};
