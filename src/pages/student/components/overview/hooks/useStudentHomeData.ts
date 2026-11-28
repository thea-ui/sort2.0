import { useEffect, useMemo, useState } from 'react';
import type { Offense, Report, SystemSettings, User } from '../../../../../types';
import { apiService } from '../../../../../services/api';
import { cleanLocationName, cleanReportTitle } from '../../../../../utils/reportUtils';
import { formatRelativeTime, parseDateInput, toDateKey } from '../../../../../utils/dateFormat';
import { getGivenName } from '../../../../../utils/userDisplay';
import { greetingFor, statusMeta, todayLabelFor } from '../../../../../components/overview/homeMeta';
import type { HomeActivityItem } from '../../../../../components/overview/types';

interface UseStudentHomeDataArgs {
  currentUser: User;
  reports: Report[];
  offenses: Offense[];
  settings?: SystemSettings | null;
}

function timeValue(timestamp: string): number {
  return parseDateInput(timestamp)?.getTime() ?? 0;
}

/**
 * Single source of truth for every value the Student Home widgets render.
 * Keeps the mobile widget tree and the desktop grid from duplicating counts,
 * timestamps, rank, or offense filtering.
 */
export function useStudentHomeData({
  currentUser,
  reports,
  offenses,
  settings,
}: UseStudentHomeDataArgs) {
  const [leaderboardRank, setLeaderboardRank] = useState<number | null>(null);
  const [rankLoading, setRankLoading] = useState(currentUser.points > 0);

  useEffect(() => {
    let cancelled = false;

    if (currentUser.points <= 0) {
      setLeaderboardRank(null);
      setRankLoading(false);
      return;
    }

    setRankLoading(true);
    apiService
      .getLeaderboard()
      .then((list) => {
        if (cancelled || !Array.isArray(list)) return;
        const index = list.findIndex((entry: { id?: string }) => entry.id === currentUser.id);
        setLeaderboardRank(index >= 0 ? index + 1 : null);
      })
      .catch(() => {
        if (!cancelled) setLeaderboardRank(null);
      })
      .finally(() => {
        if (!cancelled) setRankLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser.id, currentUser.points]);

  const personalReports = useMemo(
    () =>
      reports
        .filter(
          (report) =>
            report.reporterId === currentUser.id ||
            report.reporterName?.toLowerCase() === currentUser.name?.toLowerCase()
        )
        .sort((a, b) => timeValue(b.timestamp) - timeValue(a.timestamp)),
    [reports, currentUser.id, currentUser.name]
  );

  const totalReports = personalReports.length;
  const certThreshold = settings?.certificatePointThreshold ?? 500;
  const progressPercent =
    certThreshold > 0
      ? Math.min(100, Math.round((currentUser.points / certThreshold) * 100))
      : 100;
  const pointsToCertificate = Math.max(0, certThreshold - currentUser.points);

  const userOffenses = useMemo(
    () =>
      offenses.filter(
        (offense) =>
          offense.userId === currentUser.id ||
          (Boolean(currentUser.email) && offense.userId === currentUser.email)
      ),
    [offenses, currentUser.id, currentUser.email]
  );

  const todayKey = toDateKey(new Date());
  const reportsToday = useMemo(
    () => reports.filter((report) => toDateKey(report.timestamp) === todayKey).length,
    [reports, todayKey]
  );

  const recentReports = useMemo<HomeActivityItem[]>(
    () =>
      personalReports.slice(0, 3).map((report) => {
        const meta = statusMeta(report.status);
        return {
          id: report.id,
          title: cleanReportTitle(report.title),
          location: cleanLocationName(report.locationName),
          timestamp: report.timestamp,
          timeLabel: formatRelativeTime(report.timestamp),
          statusLabel: meta.label,
          statusText: meta.text,
          statusDot: meta.dot,
        };
      }),
    [personalReports]
  );

  const gradeLabel = currentUser.gradeLevel
    ? [currentUser.gradeLevel, currentUser.sectionName].filter(Boolean).join(' · ')
    : currentUser.classroomSection || 'Student';
  const firstName = getGivenName(currentUser.name);

  return {
    firstName,
    greeting: greetingFor(),
    todayLabel: todayLabelFor(),
    gradeLabel,
    points: currentUser.points,
    leaderboardRank,
    rankLoading,
    totalReports,
    progressPercent,
    pointsToCertificate,
    certificateUnlocked: currentUser.points >= certThreshold,
    recentReports,
    userOffenses,
    reportsToday,
  };
}
