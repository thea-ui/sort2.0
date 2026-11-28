import { ReportStatus, Role } from '@prisma/client';
import { notifyRole, notifyRoles, notifyUser } from './notification.service.js';
import {
  groupReportsByReporter,
  sumAwardsByUser,
  type ReportAwardNotice,
  type ReportNoticeTarget,
} from './notification-targets.js';

export type { ReportAwardNotice, ReportNoticeTarget } from './notification-targets.js';

const CATEGORY_LABEL: Record<string, string> = {
  RECYCLABLE: 'recyclable waste',
  BIODEGRADABLE: 'biodegradable waste',
  NON_BIODEGRADABLE: 'non-biodegradable waste',
};

function categoryLabel(category?: string | null): string {
  return CATEGORY_LABEL[String(category ?? '').toUpperCase()] ?? 'waste';
}

function reportVerb(report: ReportNoticeTarget): string {
  return String(report.reportType ?? '').toUpperCase() === 'ASSET' ? 'resolve the asset report' : 'collect the waste';
}

function reportSuffix(count: number): string {
  return count > 1 ? ` (${count} reports)` : '';
}

/**
 * Emits the reporter acknowledgement and the admin review-queue alert for a
 * newly submitted report.
 */
export async function emitReportSubmitted(report: {
  id: string;
  title: string;
  locationName: string;
  reporterId: string;
  reporterName?: string | null;
  schoolYearId?: string | null;
}): Promise<void> {
  await notifyUser(report.reporterId, {
    type: 'REPORT_SUBMITTED',
    title: 'Report Submitted',
    message: `Your report "${report.title}" at ${report.locationName} is pending admin review.`,
    reportId: report.id,
    schoolYearId: report.schoolYearId,
  });

  await notifyRole(Role.ADMIN, {
    type: 'REPORT_SUBMITTED',
    title: 'New Report Submitted',
    message: `${report.reporterName || 'A user'} reported ${report.title} at ${report.locationName}.`,
    reportId: report.id,
    schoolYearId: report.schoolYearId,
  });
}

/**
 * Emits one alert per reporter whose report moved to verified. Points may have
 * been credited during this same call when a collected report was awaiting
 * approval; otherwise the copy explains that credits arrive on collection.
 */
export async function emitVerificationNotifications(
  reports: ReportNoticeTarget[],
  awards: ReportAwardNotice[]
): Promise<void> {
  const grouped = groupReportsByReporter(reports);
  if (grouped.size === 0) return;
  const pointsByUser = sumAwardsByUser(awards);

  await Promise.all(
    [...grouped.entries()].map(([reporterId, group]) => {
      const points = pointsByUser.get(reporterId) ?? 0;
      const isFaculty = ['TEACHER', 'ADMIN', 'MRF'].includes(
        String(group.first.reporterRole ?? '').toUpperCase()
      );
      const message =
        points > 0
          ? `Your report at ${group.first.locationName}${reportSuffix(group.count)} was verified. +${points} pts credited.`
          : isFaculty
            ? `Your report at ${group.first.locationName}${reportSuffix(group.count)} was verified.`
            : `Your report at ${group.first.locationName}${reportSuffix(group.count)} was verified. Points will be credited after MRF collection.`;
      return notifyUser(reporterId, {
        type: 'REPORT_VERIFIED',
        title: 'Report Verified',
        message,
        reportId: group.first.id,
      });
    })
  );
}

/**
 * Notifies each reporter in a dispatched stream and the assigned MRF staffer.
 * A collector confirming their own task never sends themselves an alert.
 */
export async function emitDispatchNotifications(
  reports: ReportNoticeTarget[],
  options: {
    locationName: string;
    assigneeId?: string | null;
    assigneeName?: string | null;
    actorId?: string | null;
    schoolYearId?: string | null;
  }
): Promise<void> {
  const grouped = groupReportsByReporter(reports);
  const assigneeName = options.assigneeName || 'MRF personnel';
  const first = reports[0];

  await Promise.all(
    [...grouped.entries()].map(([reporterId, group]) => {
      if (reporterId === options.actorId) return Promise.resolve();
      return notifyUser(reporterId, {
        type: 'REPORT_DISPATCHED',
        title: 'MRF Collector Dispatched',
        message: `MRF staff ${assigneeName} has been assigned to ${reportVerb(group.first)} at ${options.locationName}.`,
        reportId: group.first.id,
        schoolYearId: options.schoolYearId,
      });
    })
  );

  if (options.assigneeId && options.assigneeId !== options.actorId) {
    await notifyUser(options.assigneeId, {
      type: 'REPORT_DISPATCHED',
      title: 'New Dispatch Assigned',
      message: `You have been dispatched to ${options.locationName} (${categoryLabel(first?.category)}). Open Dispatch to start.`,
      reportId: first?.id ?? null,
      schoolYearId: options.schoolYearId,
    });
  }
}

/**
 * Notifies every reporter collected in this action with their credited total,
 * and tells admins what the MRF completed (only when MRF performed the action).
 */
export async function emitCollectionNotifications(
  reports: ReportNoticeTarget[],
  options: {
    status: Extract<ReportStatus, 'COLLECTED' | 'RESOLVED'>;
    locationName: string;
    weight?: number | null;
    awards: ReportAwardNotice[];
    actorId?: string | null;
    actorRole?: string | null;
    actorName?: string | null;
    schoolYearId?: string | null;
  }
): Promise<void> {
  const grouped = groupReportsByReporter(reports);
  const pointsByUser = sumAwardsByUser(options.awards);
  const asset = options.status === 'RESOLVED';

  await Promise.all(
    [...grouped.entries()].map(([reporterId, group]) => {
      const points = pointsByUser.get(reporterId) ?? 0;
      const pointsCopy = points > 0 ? ` +${points} pts credited.` : '';
      return notifyUser(reporterId, {
        type: 'REPORT_COMPLETED',
        title: asset ? 'Asset Report Resolved' : 'Cleanup Completed',
        message: asset
          ? `MRF resolved your asset report at ${options.locationName}.${pointsCopy}`
          : `MRF collected the waste at ${options.locationName}.${pointsCopy}`,
        reportId: group.first.id,
        schoolYearId: options.schoolYearId,
      });
    })
  );

  if (String(options.actorRole ?? '').toUpperCase() !== Role.MRF) return;

  const totalPoints = options.awards.reduce((sum, award) => sum + Math.max(award.amount, 0), 0);
  const reporterCount = grouped.size;
  const weightCopy =
    options.weight && options.weight > 0 ? ` ${options.weight} kg logged.` : '';
  const pointsCopy =
    totalPoints > 0
      ? ` ${totalPoints} pts credited to ${reporterCount} reporter${reporterCount === 1 ? '' : 's'}.`
      : '';
  const first = reports[0];

  await notifyRole(Role.ADMIN, {
    type: 'REPORT_COMPLETED',
    title: asset ? 'MRF Resolved Asset Report' : 'MRF Completed Collection',
    message: `${options.actorName || 'MRF staff'} marked ${asset ? 'an asset report' : 'a waste collection'} at ${options.locationName} as ${options.status.toLowerCase()}.${weightCopy}${pointsCopy}`,
    reportId: first?.id ?? null,
    schoolYearId: options.schoolYearId,
  });
}

/** Notifies the reporter when an admin dismisses their report. */
export async function emitDismissedNotification(report: {
  id: string;
  reporterId: string;
  locationName: string;
}): Promise<void> {
  await notifyUser(report.reporterId, {
    type: 'REPORT_DISMISSED',
    title: 'Report Dismissed',
    message: `Your report at ${report.locationName} was dismissed by admin.`,
    reportId: report.id,
  });
}

/** Announces newly published campus news to learners and faculty only. */
export async function emitCampusNewsNotification(
  news: { id: string; title: string; tag: string },
  actorName?: string | null
): Promise<void> {
  await notifyRoles([Role.STUDENT, Role.TEACHER], {
    type: 'CAMPUS_NEWS',
    title: 'New Campus News',
    message: `"${news.title}" — ${String(news.tag || 'campus').toLowerCase()} update posted by ${actorName || 'campus staff'}.`,
    campusNewsId: news.id,
  });
}
