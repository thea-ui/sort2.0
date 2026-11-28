/** Minimal report projection notifications need; keeps callers free to pass rows. */
export interface ReportNoticeTarget {
  id: string;
  reporterId: string;
  locationName: string;
  category?: string | null;
  reportType?: string | null;
  reporterRole?: string | null;
}

export interface ReportAwardNotice {
  reportId: string;
  userId: string;
  amount: number;
}

export interface ReporterGroup {
  first: ReportNoticeTarget;
  count: number;
}

/**
 * Groups stream rows by reporter and keeps one deep-link target per user, so
 * one collection/dispatch action never spams the same person per sibling row.
 */
export function groupReportsByReporter(
  reports: ReportNoticeTarget[]
): Map<string, ReporterGroup> {
  const grouped = new Map<string, ReporterGroup>();
  for (const report of reports) {
    if (!report.reporterId) continue;
    const existing = grouped.get(report.reporterId);
    if (existing) {
      existing.count += 1;
      continue;
    }
    grouped.set(report.reporterId, { first: report, count: 1 });
  }
  return grouped;
}

/** Sums awards per recipient so one notification can quote the credited total. */
export function sumAwardsByUser(awards: ReportAwardNotice[]): Map<string, number> {
  const sums = new Map<string, number>();
  for (const award of awards) {
    if (!award.userId || !Number.isFinite(award.amount)) continue;
    sums.set(award.userId, (sums.get(award.userId) ?? 0) + award.amount);
  }
  return sums;
}
