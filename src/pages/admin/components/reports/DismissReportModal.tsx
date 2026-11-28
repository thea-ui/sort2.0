import React from 'react';
import { AlertOctagon } from 'lucide-react';
import { Report, User as UserType } from '../../../../types';
import { AppModal } from '../../../../components/common/AppModal';
import { useOffensePolicy } from '../../../../hooks/useOffensePolicy';
import { offenseLevelLabel, tierForOffenseCount } from '../../../../utils/offensePolicy';
import { hasFacultyReporter } from '../../../../utils/reportQueueUtils';

interface DismissReportModalProps {
  report: Report;
  users: UserType[];
  justification: string;
  onJustificationChange: (value: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export const DismissReportModal: React.FC<DismissReportModalProps> = ({
  report,
  users,
  justification,
  onJustificationChange,
  onConfirm,
  onClose,
}) => {
  const reporter = users.find((u) => u.id === report.reporterId);
  const facultyReporter = hasFacultyReporter(report, users);
  const policy = useOffensePolicy();
  const { level: offenseLevel, tier } = tierForOffenseCount(policy, reporter?.warningsCount ?? 0);

  const effectLabel =
    tier.action === 'WARNING'
      ? 'Log only (no points change)'
      : tier.action === 'DEDUCT'
        ? `Deduct ${tier.points} point${tier.points === 1 ? '' : 's'}`
        : `Suspend account for ${tier.hours} hour${tier.hours === 1 ? '' : 's'}`;

  const confirmLabel = facultyReporter
    ? 'Confirm Dismissal'
    : tier.action === 'WARNING'
      ? 'Confirm Warning'
      : tier.action === 'DEDUCT'
        ? `Confirm (-${tier.points} pts)`
        : `Confirm (${tier.hours}h Suspension)`;

  return (
    <AppModal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      icon={<AlertOctagon size={18} />}
      title="Report Dismissal"
      description={
        facultyReporter
          ? 'Faculty reports are dismissed without an offense sanction.'
          : 'The sanction is applied automatically from the offense policy.'
      }
      size="sm"
      destructive
      confirmLabel={confirmLabel}
      onConfirm={onConfirm}
    >
      <div className="space-y-5">
        <div className="bg-[var(--background)] rounded-2xl p-4 border border-[var(--primary)]/5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[var(--text-strong)]/40 uppercase tracking-wider">
              Reporter
            </span>
            {facultyReporter ? (
              <span className="px-2 py-0.5 bg-[var(--accent)]/10 text-[var(--accent-dark)] rounded-full text-[9px] font-black uppercase border border-[var(--accent)]/25">
                No Sanction
              </span>
            ) : (
              <span className="px-2 py-0.5 bg-rose-100 text-rose-700 rounded-full text-[9px] font-black uppercase border border-rose-200">
                False Report
              </span>
            )}
          </div>
          <p className="text-sm font-extrabold text-[var(--text-strong)]">{report.reporterName}</p>
          <p className="text-[11px] text-[var(--text-strong)]/50 font-medium leading-relaxed line-clamp-2">
            "{report.title}" at {report.locationName}
          </p>
        </div>

        {facultyReporter ? (
          <div className="space-y-2.5">
            <label className="text-[10px] font-bold text-[var(--text-strong)]/40 uppercase tracking-wider">
              Sanction
            </label>
            <div className="rounded-2xl border border-[var(--accent)]/20 bg-[var(--accent)]/5 p-4">
              <p className="text-sm font-extrabold text-[var(--text-strong)]">
                Dismissed without an offense
              </p>
              <p className="mt-1 text-[10px] font-semibold leading-relaxed text-[var(--text-strong)]/55">
                The offense ladder applies only to student waste reports. Faculty waste and asset
                reports are closed with an audit note — no points, warning, or suspension is applied.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[10px] font-bold text-[var(--text-strong)]/40 uppercase tracking-wider">
                Offense Level (from policy)
              </label>
              <span className="rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[var(--accent-dark)]">
                Automatic
              </span>
            </div>
            <div className="rounded-2xl border border-[var(--primary)]/10 bg-[var(--background)] p-4">
              <p className="text-sm font-extrabold text-[var(--text-strong)]">
                {offenseLevelLabel(offenseLevel)}: {effectLabel}
              </p>
              <p className="mt-1 text-[10px] font-semibold text-[var(--text-strong)]/50">
                This comes from the offense ladder. Edit it in Settings &gt; Points &amp; Rewards &gt; Offenses.
              </p>
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="dismiss-justification"
            className="text-[10px] font-bold text-[var(--text-strong)]/40 uppercase tracking-wider block mb-1.5"
          >
            {facultyReporter ? 'Dismissal Note' : 'Offense Justification Note'}
          </label>
          <textarea
            id="dismiss-justification"
            value={justification}
            onChange={(e) => onJustificationChange(e.target.value)}
            rows={3}
            required
            className="w-full px-3 py-2 rounded-xl border border-[var(--primary)]/10 focus:border-rose-500 outline-none resize-none font-medium text-xs text-[var(--text-strong)]"
            placeholder={
              facultyReporter
                ? 'Reason for dismissing this faculty report...'
                : 'Enter justification for this offense...'
            }
          />
        </div>
      </div>
    </AppModal>
  );
};
