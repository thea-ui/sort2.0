import React from 'react';
import type { Offense, Report, SystemSettings, User } from '../../../types';
import { useCertificates } from '../../../hooks/useCertificates';
import { useStudentHomeData } from './overview/hooks/useStudentHomeData';
import { HomeGreeting } from '../../../components/overview/widgets/HomeGreeting';
import { EcoSnapshotWidget } from './overview/widgets/EcoSnapshotWidget';
import { CampusLiveStrip } from '../../../components/overview/widgets/CampusLiveStrip';
import { AttentionWidget } from './overview/widgets/AttentionWidget';
import { RecentActivityWidget } from '../../../components/overview/widgets/RecentActivityWidget';
import { CampusNewsRail } from '../../../components/overview/widgets/CampusNewsRail';

interface OverviewTabProps {
  currentUser: User;
  reports: Report[];
  offenses?: Offense[];
  settings?: SystemSettings | null;
  setActiveTab?: (tab: string) => void;
  onOpenOffense?: (reportId?: string | null) => void;
  onOpenReport?: (reportId?: string | null) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  currentUser,
  reports,
  offenses = [],
  settings,
  setActiveTab,
  onOpenOffense,
  onOpenReport,
}) => {
  const { milestoneEarned } = useCertificates(currentUser.id);
  const home = useStudentHomeData({ currentUser, reports, offenses, settings });

  const navigate = (tab: string) => setActiveTab?.(tab);

  return (
    <div className="w-full animate-fade-in pb-8">
      <div className="mx-auto grid w-full max-w-3xl grid-cols-2 gap-3 sm:gap-4 lg:max-w-none xl:grid-cols-12">
        <HomeGreeting
          greeting={home.greeting}
          firstName={home.firstName}
          subtitle={home.gradeLabel}
          todayLabel={home.todayLabel}
          className="col-span-2 xl:col-span-12"
        />

        <EcoSnapshotWidget
          points={home.points}
          rank={home.leaderboardRank}
          rankLoading={home.rankLoading}
          totalReports={home.totalReports}
          progressPercent={home.progressPercent}
          pointsToCertificate={home.pointsToCertificate}
          certificateUnlocked={home.certificateUnlocked}
          milestoneEarned={milestoneEarned}
          onOpenVault={() => navigate('gamification')}
          className="col-span-2 xl:col-span-7"
        />

        <CampusLiveStrip
          reportsToday={home.reportsToday}
          className="col-span-2 xl:col-span-5"
        />

        <AttentionWidget
          offenses={home.userOffenses}
          onOpen={(reportId) => onOpenOffense?.(reportId)}
          className="col-span-2 xl:col-span-12"
        />

        <RecentActivityWidget
          items={home.recentReports}
          onOpenReport={(reportId) => onOpenReport?.(reportId)}
          onReport={() => navigate('submit-report')}
          className="col-span-2 xl:col-span-7"
        />

        <CampusNewsRail className="col-span-2 xl:col-span-5" />
      </div>
    </div>
  );
};
