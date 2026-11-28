import React from 'react';
import type { Report, User } from '../../../types';
import { HomeGreeting } from '../../../components/overview/widgets/HomeGreeting';
import { CampusLiveStrip } from '../../../components/overview/widgets/CampusLiveStrip';
import { RecentActivityWidget } from '../../../components/overview/widgets/RecentActivityWidget';
import { CampusNewsRail } from '../../../components/overview/widgets/CampusNewsRail';
import { TeacherSnapshotWidget } from './overview/widgets/TeacherSnapshotWidget';
import { useTeacherHomeData } from './overview/hooks/useTeacherHomeData';

interface TeacherOverviewTabProps {
  currentUser: User;
  personalReports: Report[];
  reportsToday: number;
  myWasteReportsCount: number;
  myWasteResolved: number;
  myAssetReportsCount: number;
  myAssetResolved: number;
  getDisplayStatus: (status: string, title: string) => string;
  setActiveTab: (tab: string) => void;
  onOpenReport?: (reportId?: string | null) => void;
}

export const TeacherOverviewTab: React.FC<TeacherOverviewTabProps> = ({
  currentUser,
  personalReports,
  reportsToday,
  myWasteReportsCount,
  myWasteResolved,
  myAssetReportsCount,
  myAssetResolved,
  getDisplayStatus,
  setActiveTab,
  onOpenReport,
}) => {
  const home = useTeacherHomeData({
    currentUser,
    personalReports,
    reportsToday,
    wasteReports: myWasteReportsCount,
    wasteResolved: myWasteResolved,
    assetReports: myAssetReportsCount,
    assetResolved: myAssetResolved,
    getDisplayStatus,
  });

  return (
    <div className="w-full animate-fade-in pb-8">
      <div className="mx-auto grid w-full max-w-3xl grid-cols-2 gap-3 sm:gap-4 lg:max-w-none xl:grid-cols-12">
        <HomeGreeting
          greeting={home.greeting}
          firstName={home.firstName}
          subtitle={home.facultyLabel}
          todayLabel={home.todayLabel}
          className="col-span-2 xl:col-span-12"
        />

        <TeacherSnapshotWidget
          totalReports={home.totalReports}
          resolvedReports={home.resolvedReports}
          progressPercent={home.progressPercent}
          wasteReports={home.wasteReports}
          assetReports={home.assetReports}
          className="col-span-2 xl:col-span-7"
        />

        <CampusLiveStrip
          reportsToday={home.reportsToday}
          className="col-span-2 xl:col-span-5"
        />

        <RecentActivityWidget
          title="Recent submissions"
          items={home.recentReports}
          onOpenReport={(reportId) => onOpenReport?.(reportId)}
          onReport={() => setActiveTab('submit-report')}
          className="col-span-2 xl:col-span-7"
        />

        <CampusNewsRail className="col-span-2 xl:col-span-5" />
      </div>
    </div>
  );
};
