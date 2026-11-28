import { useMemo } from 'react';
import type { Report, User } from '../../../../../types';
import { cleanLocationName, cleanReportTitle } from '../../../../../utils/reportUtils';
import {
  formatRelativeTime,
  parseDateInput,
} from '../../../../../utils/dateFormat';
import { getGivenName } from '../../../../../utils/userDisplay';
import {
  greetingFor,
  statusMeta,
  todayLabelFor,
} from '../../../../../components/overview/homeMeta';
import type { HomeActivityItem } from '../../../../../components/overview/types';

interface UseTeacherHomeDataArgs {
  currentUser: User;
  personalReports: Report[];
  reportsToday: number;
  wasteReports: number;
  wasteResolved: number;
  assetReports: number;
  assetResolved: number;
  getDisplayStatus: (status: string, title: string) => string;
}

function timeValue(timestamp: string): number {
  return parseDateInput(timestamp)?.getTime() ?? 0;
}

/**
 * Teacher Home derived data. Mirrors the student hook, but the snapshot tracks
 * the faculty member's reporting/resolution record instead of eco-points.
 */
export function useTeacherHomeData({
  currentUser,
  personalReports,
  reportsToday,
  wasteReports,
  wasteResolved,
  assetReports,
  assetResolved,
  getDisplayStatus,
}: UseTeacherHomeDataArgs) {
  const totalReports = wasteReports + assetReports;
  const resolvedReports = wasteResolved + assetResolved;
  const progressPercent =
    totalReports > 0
      ? Math.min(100, Math.round((resolvedReports / totalReports) * 100))
      : 0;

  const advisory = currentUser.classroomSection
    ? currentUser.classroomSection
    : [currentUser.gradeLevel, currentUser.sectionName].filter(Boolean).join(' · ');
  const facultyLabel = advisory ? `Faculty · ${advisory}` : 'Faculty';

  const recentReports = useMemo<HomeActivityItem[]>(
    () =>
      [...personalReports]
        .sort((a, b) => timeValue(b.timestamp) - timeValue(a.timestamp))
        .slice(0, 3)
        .map((report) => {
          const meta = statusMeta(report.status);
          return {
            id: report.id,
            title: cleanReportTitle(report.title),
            location: cleanLocationName(report.locationName),
            timestamp: report.timestamp,
            timeLabel: formatRelativeTime(report.timestamp),
            statusLabel: getDisplayStatus(report.status, report.title),
            statusText: meta.text,
            statusDot: meta.dot,
          };
        }),
    [personalReports, getDisplayStatus]
  );

  return {
    firstName: getGivenName(currentUser.name),
    greeting: greetingFor(),
    todayLabel: todayLabelFor(),
    facultyLabel,
    totalReports,
    resolvedReports,
    progressPercent,
    wasteReports,
    assetReports,
    reportsToday,
    recentReports,
  };
}
