import React from 'react';
import { Cylinder, FileText, Leaf, Package, Recycle, Trash2, Wine } from 'lucide-react';
import { Report, User as UserType } from '../../../types';
import { useRecycleMarket } from '../../../hooks/useRecycleMarket';
import { PageHeader } from '../../../components/layout/PageHeader';
import { ImpactKpiRow } from './impact/ImpactKpiRow';
import { GradeParticipationCard } from './impact/GradeParticipationCard';
import { WasteCompositionCard } from './impact/WasteCompositionCard';
import { MonthlyVolumeChart } from './impact/MonthlyVolumeChart';
import { HotspotsCard } from './impact/HotspotsCard';
import { ResidualMonitoringCard } from './impact/ResidualMonitoringCard';

export interface AdminImpactTabProps {
  reports?: Report[];
  users?: UserType[];
  onNavigate?: (tab: string) => void;
}

export const AdminImpactTab: React.FC<AdminImpactTabProps> = ({
  reports = [],
  users = [],
  onNavigate,
}) => {
  const { salesHistory } = useRecycleMarket();

  const activeUsers = users;
  const activeReports = reports;

  // Operational metrics calculation directly from real reports
  const totalReportsCount = activeReports.length;
  const studentReportsCount = activeReports.filter(
    (r) => r.reporterRole === 'student' || (!r.reporterRole && r.reporterId !== '4'),
  ).length;
  const staffReportsCount = activeReports.filter(
    (r) => (r.reporterRole ? r.reporterRole !== 'student' : r.reporterId === '4'),
  ).length;

  const collectedReports = activeReports.filter(
    (r) => r.status === 'COLLECTED' || r.status === 'RESOLVED',
  );
  const pendingReports = activeReports.filter((r) => r.status === 'PENDING');

  // Recovered mass comes from the collected reports themselves so the KPI,
  // monthly chart and composition reconcile with the seeded activity.
  const collectedWasteReports = collectedReports.filter(
    (r) => (r.reportType ?? 'WASTE') === 'WASTE' && (r.weightCollected ?? 0) > 0,
  );
  const totalCollectedKg =
    Math.round(collectedWasteReports.reduce((sum, r) => sum + (r.weightCollected || 0), 0) * 10) / 10;

  const MATERIAL_META: Record<
    string,
    { name: string; icon: React.ComponentType<{ size?: number; className?: string }> }
  > = {
    pet_plastic: { name: 'Plastic Bottles (PET / HDPE)', icon: Package },
    glass: { name: 'Glass / Beverage Bottles', icon: Wine },
    aluminum_cans: { name: 'Aluminum Cans', icon: Cylinder },
    cardboard: { name: 'Paper & Cardboard', icon: FileText },
  };

  // Collected recyclable reports carry their material mix; split the report
  // weight evenly so the composition reconciles with the weigh-in totals.
  const materialWeights: Record<string, number> = {};
  let recyclableKg = 0;
  let classifiedRecyclableKg = 0;
  for (const report of collectedWasteReports) {
    if (report.category !== 'RECYCLABLE') continue;
    const weight = report.weightCollected || 0;
    recyclableKg += weight;
    const materials = (report.materials || []).filter(Boolean);
    if (materials.length === 0) continue;
    const share = weight / materials.length;
    for (const material of materials) {
      materialWeights[material] = (materialWeights[material] || 0) + share;
    }
    classifiedRecyclableKg += weight;
  }
  const unclassifiedRecyclableKg =
    Math.max(0, Math.round((recyclableKg - classifiedRecyclableKg) * 10) / 10);

  // Selling prices are entered manually per sale, so valuations use the latest
  // realized ₱/kg per material (0 until a sale exists) — never a fixed rate.
  const latestPriceByCategory = (code: string): number => {
    let latest = 0;
    let latestAt = '';
    salesHistory.forEach((sale) => {
      if (sale.categoryCode !== code || !sale.marketPriceKg) return;
      if (!latestAt || sale.soldAt > latestAt) {
        latestAt = sale.soldAt;
        latest = sale.marketPriceKg;
      }
    });
    return latest;
  };

  const recyclableSales = salesHistory.filter((sale) => sale.weightKg > 0);
  const recyclableSaleKg = recyclableSales.reduce((sum, sale) => sum + sale.weightKg, 0);
  const recyclableSaleRevenue = recyclableSales.reduce((sum, sale) => sum + sale.totalRevenue, 0);
  const avgRecyclablePrice = recyclableSaleKg > 0 ? recyclableSaleRevenue / recyclableSaleKg : 0;

  const biodegradableKg = collectedWasteReports
    .filter((r) => r.category === 'BIODEGRADABLE')
    .reduce((sum, r) => sum + (r.weightCollected || 0), 0);
  const residualKg = collectedWasteReports
    .filter((r) => r.category === 'NON_BIODEGRADABLE')
    .reduce((sum, r) => sum + (r.weightCollected || 0), 0);

  const wasteRampShades = [
    { bgColor: 'bg-[var(--ramp-1)]/10', textColor: 'text-[var(--ramp-1)]', barColor: 'bg-[var(--ramp-1)]', valueColor: 'text-[var(--ramp-1-strong)]' },
    { bgColor: 'bg-[var(--ramp-2)]/10', textColor: 'text-[var(--ramp-2)]', barColor: 'bg-[var(--ramp-2)]', valueColor: 'text-[var(--ramp-2-strong)]' },
    { bgColor: 'bg-[var(--ramp-3)]/10', textColor: 'text-[var(--ramp-3)]', barColor: 'bg-[var(--ramp-3)]', valueColor: 'text-[var(--ramp-3-strong)]' },
    { bgColor: 'bg-[var(--ramp-4)]/10', textColor: 'text-[var(--ramp-4)]', barColor: 'bg-[var(--ramp-4)]', valueColor: 'text-[var(--ramp-4-strong)]' },
  ];

  const materialItems = Object.entries(materialWeights)
    .filter(([, weightKg]) => weightKg > 0.05)
    .map(([code, weightKg]) => {
      const meta = MATERIAL_META[code];
      return {
        id: code,
        name: meta?.name ?? code.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()),
        weightKg: Math.round(weightKg * 10) / 10,
        price: latestPriceByCategory(code),
        icon: meta?.icon ?? Recycle,
      };
    });

  const compositionSource = [
    ...materialItems,
    ...(unclassifiedRecyclableKg > 0.05
      ? [{
          id: 'other_recyclables',
          name: 'Other Recyclables',
          weightKg: unclassifiedRecyclableKg,
          price: avgRecyclablePrice,
          icon: Recycle,
        }]
      : []),
    ...(biodegradableKg > 0.05
      ? [{
          id: 'biodegradable',
          name: 'Biodegradable Waste',
          weightKg: Math.round(biodegradableKg * 10) / 10,
          price: 0,
          icon: Leaf,
        }]
      : []),
    ...(residualKg > 0.05
      ? [{
          id: 'residual',
          name: 'Residual Waste (Non-Biodegradable)',
          weightKg: Math.round(residualKg * 10) / 10,
          price: 0,
          icon: Trash2,
        }]
      : []),
  ];

  // Recovered streams wear the ramp by volume rank — the largest stream takes
  // the brand accent and the ramp steps toward gold.
  const wasteComposition = compositionSource
    .sort((a, b) => b.weightKg - a.weightKg)
    .map((item, idx) => ({
      id: item.id,
      name: item.name,
      pct: totalCollectedKg > 0 ? Math.round((item.weightKg / totalCollectedKg) * 100) : 0,
      weightKg: item.weightKg,
      estValuePhp: Math.round(item.weightKg * item.price),
      icon: item.icon,
      ...wasteRampShades[idx % wasteRampShades.length],
    }));

  const totalValuePhp = wasteComposition.reduce((sum, item) => sum + item.estValuePhp, 0);

  // Grade Level Participation Breakdown — derived from EnrollPro-synced gradeLevel
  const studentReports = activeReports.filter(
    (r) => r.reporterRole === 'student' || (!r.reporterRole && r.reporterId !== '4'),
  );
  const totalStudentReports = studentReports.length;
  const gradeColorPalette = [
    { color: 'bg-[var(--ramp-1)]', lightBg: 'bg-[var(--ramp-1)]/10', border: 'border-[var(--ramp-1)]/30' },
    { color: 'bg-[var(--ramp-2)]', lightBg: 'bg-[var(--ramp-2)]/10', border: 'border-[var(--ramp-2)]/25' },
    { color: 'bg-[var(--ramp-3)]', lightBg: 'bg-[var(--ramp-3)]/10', border: 'border-[var(--ramp-3)]/25' },
    { color: 'bg-[var(--ramp-4)]', lightBg: 'bg-[var(--ramp-4)]/10', border: 'border-[var(--ramp-4)]/25' },
  ];

  const gradeCountMap: Record<string, number> = {};
  studentReports.forEach((r) => {
    const u = activeUsers.find(
      (usr) => usr.id === r.reporterId || usr.name.toLowerCase() === r.reporterName?.toLowerCase(),
    );
    if (u && u.role !== 'STUDENT') return;
    const grade = r.reporterGradeLevel || (u as any)?.gradeLevel || 'Unknown';
    gradeCountMap[grade] = (gradeCountMap[grade] || 0) + 1;
  });

  const maxGradeSubmissions = Math.max(...Object.values(gradeCountMap), 0);
  const topGradeKey =
    Object.keys(gradeCountMap).find(
      (k) => gradeCountMap[k] === maxGradeSubmissions && maxGradeSubmissions > 0,
    ) || 'Unknown';
  const topGradeSubmissions = gradeCountMap[topGradeKey] || 0;
  const topGradeShare =
    totalStudentReports > 0
      ? ((topGradeSubmissions / totalStudentReports) * 100).toFixed(1)
      : '0';

  const gradeParticipation = Object.entries(gradeCountMap)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([grade, reportsCount], idx) => {
      const palette = gradeColorPalette[idx % gradeColorPalette.length];
      return {
        grade,
        label: grade,
        reports: reportsCount,
        pct:
          totalStudentReports > 0
            ? Number(((reportsCount / totalStudentReports) * 100).toFixed(1))
            : 0,
        activeStudents: activeUsers.filter(
          (u) => u.role === 'STUDENT' && (u as any).gradeLevel === grade,
        ).length,
        isTop: grade === topGradeKey && maxGradeSubmissions > 0,
        color: palette.color,
        lightBg: palette.lightBg,
        border: palette.border,
      };
    });

  // Monthly collection metrics — computed from actual report data
  const monthOrder = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May'];
  const calendarMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyDataMap: Record<string, { weight: number; items: number }> = {};
  monthOrder.forEach((m) => {
    monthlyDataMap[m] = { weight: 0, items: 0 };
  });
  collectedWasteReports.forEach((r) => {
    try {
      const d = new Date(r.timestamp || Date.now());
      if (Number.isNaN(d.getTime())) return;
      const key = calendarMonths[d.getMonth()];
      if (!monthlyDataMap[key]) monthlyDataMap[key] = { weight: 0, items: 0 };
      monthlyDataMap[key].weight += r.weightCollected || 0;
      monthlyDataMap[key].items += 1;
    } catch {
      /* skip invalid dates */
    }
  });
  const monthlyData = monthOrder
    .filter((m) => monthlyDataMap[m].items > 0)
    .map((m) => ({
      month: m,
      weight: Math.round(monthlyDataMap[m].weight) || 0,
      items: monthlyDataMap[m].items,
    }));

  // Campus Hotspots — dynamic grouping of open/pending reports by locationName
  const hotspotMap: Record<string, { count: number; highPriority: number }> = {};
  activeReports
    .filter((r) => r.status === 'PENDING' || r.status === 'DISPATCHED')
    .forEach((r) => {
      const loc = r.locationName || 'Unknown Location';
      if (!hotspotMap[loc]) hotspotMap[loc] = { count: 0, highPriority: 0 };
      hotspotMap[loc].count += 1;
      if (r.urgency === 'HIGH') hotspotMap[loc].highPriority += 1;
    });

  const hotspotZones = Object.entries(hotspotMap)
    .sort(([, a], [, b]) => b.count - a.count)
    .slice(0, 5)
    .map(([name, data]) => ({
      name,
      reportCount: data.count,
      highPriority: data.highPriority,
      isOverdue: data.highPriority > 0,
    }));

  const totalOpenReports = hotspotZones.reduce((sum, z) => sum + z.reportCount, 0);
  const totalHighPriority = hotspotZones.reduce((sum, z) => sum + z.highPriority, 0);

  return (
    <div className="space-y-6 animate-fade-in text-[var(--text-strong)]">
      <PageHeader
        title="Operations & Collections"
      />

      <ImpactKpiRow
        totalReportsCount={totalReportsCount}
        studentReportsCount={studentReportsCount}
        staffReportsCount={staffReportsCount}
        collectedCount={collectedReports.length}
        pendingCount={pendingReports.length}
        topGradeKey={topGradeKey}
        topGradeSubmissions={topGradeSubmissions}
        topGradeShare={topGradeShare}
        totalValuePhp={totalValuePhp}
        totalCollectedKg={totalCollectedKg}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <GradeParticipationCard
          gradeParticipation={gradeParticipation}
          activeStudentCount={activeUsers.filter((u) => u.role === 'STUDENT').length}
          topGradeKey={topGradeKey}
          topGradeSubmissions={topGradeSubmissions}
        />
        <WasteCompositionCard
          wasteComposition={wasteComposition}
          totalCollectedKg={totalCollectedKg}
          totalValuePhp={totalValuePhp}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <MonthlyVolumeChart
          monthlyData={monthlyData}
          totalCollectedKg={totalCollectedKg}
          collectedCount={collectedWasteReports.length}
        />
        <HotspotsCard
          hotspotZones={hotspotZones}
          totalOpenReports={totalOpenReports}
          totalHighPriority={totalHighPriority}
          onNavigate={onNavigate}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ResidualMonitoringCard reports={activeReports} onNavigate={onNavigate} />
      </div>
    </div>
  );
};
