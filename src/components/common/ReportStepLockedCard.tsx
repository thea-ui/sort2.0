import React from 'react';
import { Lock } from 'lucide-react';

interface ReportStepLockedCardProps {
  step: number;
  title: string;
  hint: string;
}

export const ReportStepLockedCard: React.FC<ReportStepLockedCardProps> = ({
  step,
  title,
  hint,
}) => (
  <div className="rounded-2xl border border-dashed border-[var(--primary)]/20 bg-white p-4 sm:p-5">
    <div className="flex items-center gap-2">
      <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--accent)]/10 text-[var(--accent)]">
        <Lock size={14} />
      </div>
      <h3 className="text-sm font-heading font-bold text-[var(--text-strong)]">
        {step}. {title}
        <span className="ml-1 text-rose-500">*</span>
      </h3>
      <span className="ml-auto rounded-full bg-[var(--accent)]/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[var(--accent)]">
        Locked
      </span>
    </div>
    <p className="mt-2 text-[11px] font-medium leading-relaxed text-[var(--text-strong)]/55">
      {hint}
    </p>
  </div>
);
