import React from 'react';
import { Award, Flame } from 'lucide-react';
import { Report, User } from '../../../types';
import { DataTable } from '../../../components/data-table';
import type { TableColumn } from '../../../components/data-table';
import { PageHeader } from '../../../components/layout/PageHeader';
import { UserAvatar } from '../../../components/common/UserAvatar';

interface AdminLeaderboardTabProps {
  users: User[];
  reports?: Report[];
}

interface LeaderboardRow {
  id: string;
  rank: number;
  name: string;
  role: string;
  dept: string;
  reports: number;
  points: number;
}

const rankBadgeClass = (rank: number): string => {
  if (rank === 1) return 'bg-[var(--ramp-1)] text-white';
  if (rank === 2) return 'bg-[var(--ramp-2)] text-white';
  if (rank === 3) return 'bg-[var(--ramp-3)] text-white';
  return 'bg-[color-mix(in_srgb,var(--primary)_10%,white)] text-[var(--text-strong)]/60';
};

const rankPointsClass = (rank: number): string => {
  if (rank === 1) return 'text-[var(--ramp-1-strong)]';
  if (rank === 2) return 'text-[var(--ramp-2-strong)]';
  if (rank === 3) return 'text-[var(--ramp-3-strong)]';
  return 'text-[var(--text-strong)]/60';
};

export const AdminLeaderboardTab: React.FC<AdminLeaderboardTabProps> = ({
  users,
  reports = [],
}) => {
  // Sort student users dynamically by points descending
  const studentUsers = [...users]
    .filter((u) => u.role === 'STUDENT')
    .map((u) => {
      const userReports = reports.filter(
        (r) => r.reporterId === u.id || r.reporterName?.toLowerCase() === u.name?.toLowerCase(),
      );
      const section = (u as any).sectionName || u.classroomSection || '';
      const grade = (u as any).gradeLevel || '';
      return {
        id: u.id,
        name: u.name,
        role: grade ? `${grade} - ${section}` : section || 'Student',
        dept: grade && section ? `${grade} — ${section}` : grade || section || 'N/A',
        reports: userReports.length,
        points: u.points || 0,
      };
    })
    .sort((a, b) => b.points - a.points || b.reports - a.reports);

  const leaderboardData: LeaderboardRow[] = studentUsers
    .slice(0, 10)
    .map((item, idx) => ({ rank: idx + 1, ...item }));

  const top1 = leaderboardData[0];
  const top2 = leaderboardData[1];
  const top3 = leaderboardData[2];

  const columns: TableColumn<LeaderboardRow>[] = [
    {
      key: 'rank',
      header: 'Rank',
      skeleton: 'number',
      cell: (row) => (
        <span
          className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-black ${rankBadgeClass(
            row.rank,
          )}`}
        >
          {row.rank}
        </span>
      ),
    },
    {
      key: 'student',
      header: 'Student',
      skeleton: 'name',
      cell: (row) => (
        <div className="flex items-center gap-2.5">
          <UserAvatar
            userId={row.id}
            name={row.name}
            className="h-7 w-7 bg-[color-mix(in_srgb,var(--accent)_10%,white)] text-[var(--accent)] font-bold text-xs"
          />
          <span className="font-bold text-[var(--text-strong)]">{row.name}</span>
        </div>
      ),
    },
    {
      key: 'dept',
      header: 'Grade Level',
      skeleton: 'text',
      cell: (row) => (
        <span className="text-[var(--text-strong)]/60 font-medium">{row.dept}</span>
      ),
    },
    {
      key: 'reports',
      header: 'Reports',
      align: 'center',
      skeleton: 'number',
      cell: (row) => (
        <span className="font-semibold text-[var(--text-strong)]/70">{row.reports}</span>
      ),
    },
    {
      key: 'points',
      header: 'Points',
      align: 'right',
      skeleton: 'number',
      cell: (row) => (
        <span
          className={`font-black inline-flex items-center gap-1 ${rankPointsClass(row.rank)}`}
        >
          <Flame size={14} fill="currentColor" />
          {row.points}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Eco-Points Leaderboard"
      />

      {/* Points System Banner — neutral surface; the accent carries the
          recognition values themselves (podium, points, ranks). */}
      <div className="bg-white/90 border border-[var(--primary)]/10 rounded-2xl p-4 flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-1.5 font-bold text-[var(--text-strong)]">
          <Award size={15} className="text-[var(--accent)]" />
          <span>Points System:</span>
        </div>
        <span className="px-3 py-1 bg-[color-mix(in_srgb,var(--primary)_5%,white)] text-[var(--text-strong)]/70 font-bold rounded-full text-[11px] flex items-center gap-1">
          <Flame size={12} className="text-[var(--ramp-1)] fill-[var(--ramp-1)]" /> 15 pts — 1st reporter
        </span>
        <span className="px-3 py-1 bg-[color-mix(in_srgb,var(--primary)_5%,white)] text-[var(--text-strong)]/70 font-bold rounded-full text-[11px] flex items-center gap-1">
          <Flame size={12} className="text-[var(--ramp-2)] fill-[var(--ramp-2)]" /> 10 pts — 2nd reporter
        </span>
        <span className="px-3 py-1 bg-[color-mix(in_srgb,var(--primary)_5%,white)] text-[var(--text-strong)]/70 font-bold rounded-full text-[11px] flex items-center gap-1">
          <Flame size={12} className="text-[var(--ramp-3)] fill-[var(--ramp-3)]" /> 5 pts — 3rd reporter
        </span>
        <span className="px-3 py-1 bg-[color-mix(in_srgb,var(--primary)_5%,white)] text-[var(--text-strong)]/60 font-medium rounded-full text-[11px]">
          4th+ reporter — no points
        </span>
      </div>

      {/* Podium Cards (Rank 2, Rank 1, Rank 3) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        {top2 && (
          <div className="bg-white/90 backdrop-blur-md border border-white/80 rounded-2xl p-5 shadow-sm text-center space-y-2 relative">
            <div className="w-8 h-8 rounded-full bg-[var(--ramp-2)] text-white font-black text-xs flex items-center justify-center mx-auto -mt-8 border-2 border-white shadow-md">
              2
            </div>
            <p className="font-extrabold text-[var(--text-strong)] text-sm mt-1">{top2.name}</p>
            <p className="text-[11px] text-[var(--text-strong)]/40 font-semibold">{top2.role}</p>
            <p className="text-lg font-black text-[var(--ramp-2-strong)] flex items-center justify-center gap-1">
              <Flame size={16} fill="currentColor" /> {top2.points}
            </p>
            <p className="text-[10px] text-[var(--text-strong)]/50 font-bold">{top2.reports} reports</p>
          </div>
        )}

        {top1 && (
          <div className="bg-white/95 border border-[var(--ramp-1)]/40 rounded-2xl p-6 shadow-md text-center space-y-2 relative md:-translate-y-2">
            <div className="w-9 h-9 rounded-full bg-[var(--ramp-1)] text-white font-black text-sm flex items-center justify-center mx-auto -mt-10 border-2 border-white shadow-md">
              1
            </div>
            <p className="font-black text-[var(--text-strong)] text-base mt-1">{top1.name}</p>
            <p className="text-[11px] text-[var(--text-strong)]/50 font-semibold">{top1.role}</p>
            <p className="text-2xl font-black text-[var(--ramp-1-strong)] flex items-center justify-center gap-1">
              <Flame size={20} fill="currentColor" /> {top1.points}
            </p>
            <p className="text-xs text-[var(--text-strong)]/60 font-bold">{top1.reports} reports</p>
          </div>
        )}

        {top3 && (
          <div className="bg-white/90 backdrop-blur-md border border-white/80 rounded-2xl p-5 shadow-sm text-center space-y-2 relative">
            <div className="w-8 h-8 rounded-full bg-[var(--ramp-3)] text-white font-black text-xs flex items-center justify-center mx-auto -mt-8 border-2 border-white shadow-md">
              3
            </div>
            <p className="font-extrabold text-[var(--text-strong)] text-sm mt-1">{top3.name}</p>
            <p className="text-[11px] text-[var(--text-strong)]/40 font-semibold">{top3.role}</p>
            <p className="text-lg font-black text-[var(--ramp-3-strong)] flex items-center justify-center gap-1">
              <Flame size={16} fill="currentColor" /> {top3.points}
            </p>
            <p className="text-[10px] text-[var(--text-strong)]/50 font-bold">{top3.reports} reports</p>
          </div>
        )}
      </div>

      <DataTable
        columns={columns}
        rows={leaderboardData}
        rowKey={(row) => row.id}
        searchable
        searchPlaceholder="Search students..."
        searchText={(row) => `${row.name} ${row.dept}`}
        emptyTitle="No students on the leaderboard yet"
        emptyHint="Points appear here once student reports are verified."
        mobileCard={(row) => (
          <div className="flex items-center gap-3">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-black ${rankBadgeClass(
                row.rank,
              )}`}
            >
              {row.rank}
            </span>
            <UserAvatar
              userId={row.id}
              name={row.name}
              className="h-10 w-10 bg-[color-mix(in_srgb,var(--accent)_10%,white)] text-sm font-bold text-[var(--accent)]"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[var(--text-strong)]">{row.name}</p>
              <p className="truncate text-[11px] font-medium text-[var(--text-strong)]/50">
                {row.dept}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-[var(--text-strong)]/55">
                {row.reports} {row.reports === 1 ? 'report' : 'reports'}
              </p>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1 text-sm font-black ${rankPointsClass(
                row.rank,
              )}`}
            >
              <Flame size={14} fill="currentColor" />
              {row.points}
            </span>
          </div>
        )}
      />
    </div>
  );
};
