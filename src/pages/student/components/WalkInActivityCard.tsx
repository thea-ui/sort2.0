import React, { useEffect, useState } from 'react';
import { Recycle, Loader2, Scale, GlassWater, CupSoda, Newspaper } from 'lucide-react';
import { apiService } from '../../../services/api';
import { WalkInProgress, WalkInTurnover } from '../../../types';
import { formatLitres, WALK_IN_MATERIALS } from '../../../hooks/useWalkInTurnover';

export const WalkInActivityCard: React.FC = () => {
  const [turnovers, setTurnovers] = useState<WalkInTurnover[]>([]);
  const [progress, setProgress] = useState<WalkInProgress | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    apiService
      .getMyWalkIns(10)
      .then((res) => {
        if (cancelled) return;
        setTurnovers(res.turnovers || []);
        setProgress(res.progress || null);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-3.5 rounded-2xl border border-[var(--primary)]/10 bg-white p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--eco)]/10 text-[var(--eco)]">
            <Recycle size={17} />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold leading-tight text-[var(--text-strong)]">
              Recyclable turn-ins
            </h3>
            <p className="mt-0.5 text-[11px] font-medium text-[var(--text-strong)]/50">
              Every deposit earns points
            </p>
          </div>
        </div>
        {progress && progress.yearGrams > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--eco)]/20 bg-[var(--eco)]/10 px-2.5 py-1 text-[10px] font-black tabular-nums text-[var(--eco)]">
            <Scale size={11} /> {(progress.yearGrams / 1000).toFixed(2)} kg this year
          </span>
        )}
      </div>

      {loading ? (
        <div className="py-6 text-center">
          <Loader2 size={18} className="mx-auto animate-spin text-[var(--eco)]" />
        </div>
      ) : turnovers.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--primary)]/15 bg-[var(--background)]/40 px-4 py-8 text-center">
          <Recycle size={22} className="text-[var(--eco)]/50" />
          <p className="max-w-[300px] text-xs font-medium leading-relaxed text-[var(--text-strong)]/50">
            No turn-ins yet. Bring plastic bottles, aluminum cans, or paper &amp; cardboard to the
            MRF Walk-in Station to earn points and unlock prizes.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--primary)]/8 overflow-hidden rounded-xl border border-[var(--primary)]/10">
          {turnovers.map((turnover) => {
            const turnoverMaterial = turnover.material ?? 'pet_plastic';
            const label = WALK_IN_MATERIALS.find((option) => option.code === turnoverMaterial)?.label ?? 'Plastic Bottles';
            const isWeighed = turnoverMaterial === 'cardboard';
            const dateLabel = new Date(turnover.createdAt).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
            });
            const MaterialIcon =
              turnoverMaterial === 'aluminum_cans'
                ? CupSoda
                : turnoverMaterial === 'cardboard'
                  ? Newspaper
                  : GlassWater;
            const detail = isWeighed
              ? `${(turnover.totalGrams / 1000).toFixed(2)} kg`
              : `${turnover.totalBottles} ${turnoverMaterial === 'aluminum_cans' ? 'can' : 'bottle'}${turnover.totalBottles === 1 ? '' : 's'} · ${formatLitres(turnover.totalMl)} L · ${(turnover.totalGrams / 1000).toFixed(2)} kg`;

            return (
              <div
                key={turnover.id}
                className="flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-[var(--background)]/50"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--eco)]/10 text-[var(--eco)]">
                  <MaterialIcon size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-[var(--text-strong)]">{label}</p>
                  <p className="mt-0.5 truncate text-[10.5px] font-medium text-[var(--text-strong)]/50">
                    {dateLabel} · {detail}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[var(--accent)]/10 px-2.5 py-1 text-[10.5px] font-black tabular-nums text-[var(--accent)]">
                  +{turnover.pointsAwarded} pts
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
