import React, { useState } from 'react';
import {
  Trophy,
  Search,
  Flame,
  Lightbulb,
  Medal,
  ChevronDown,
  Award,
  Recycle,
  Target,
  X,
} from 'lucide-react';
import { User, Challenge, Report, SystemSettings } from '../../../types';
import { CertificateVault } from './CertificateVault';
import { WalkInActivityCard } from './WalkInActivityCard';
import { RewardLadderCard } from './RewardLadderCard';
import { studentPage } from './ui/StudentPrimitives';
import { UserAvatar } from '../../../components/common/UserAvatar';

interface GamificationTabProps {
  currentUser: User;
  users: User[];
  reports?: Report[];
  challenges: Challenge[];
  settings?: SystemSettings | null;
  onCertificateChange?: () => void;
}

const RANKS_SECTIONS = [
  {
    id: 'leaderboard',
    label: 'Leaderboard',
    icon: Trophy,
    title: 'Eco-Champions Leaderboard',
    description: 'Top reporters for this academic quarter',
  },
  {
    id: 'challenges',
    label: 'Challenges',
    icon: Target,
    title: 'Active Challenges',
    description: 'Complete challenges to earn bonus eco-points',
  },
  {
    id: 'walk-ins',
    label: 'Walk-ins',
    icon: Recycle,
    title: 'Walk-ins & Milestone Prizes',
    description: 'Recyclable turn-ins and the prizes they unlock',
  },
  {
    id: 'certificates',
    label: 'Certificates',
    icon: Award,
    title: 'Certificate Vault',
    description: 'Your term ranked awards and milestone certificates',
  },
] as const;

type RanksSectionId = (typeof RANKS_SECTIONS)[number]['id'];

const rankBadgeClass = (rank: number) =>
  rank === 1
    ? 'bg-[var(--gold)] text-white border-[var(--gold)]'
    : rank === 2
      ? 'bg-[var(--gold)]/15 text-[var(--gold-strong)] border-[var(--gold)]/30'
      : rank === 3
        ? 'bg-[var(--background)] text-[var(--text-strong)]/70 border-[var(--primary)]/15'
        : 'bg-[var(--background)] text-[var(--text-strong)]/45 border-transparent';

export const GamificationTab: React.FC<GamificationTabProps> = ({
  currentUser,
  users,
  reports = [],
  challenges,
  settings,
  onCertificateChange,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSection, setActiveSection] = useState<RanksSectionId>('leaderboard');

  const activeMeta =
    RANKS_SECTIONS.find((section) => section.id === activeSection) ?? RANKS_SECTIONS[0];
  const ActiveIcon = activeMeta.icon;

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const currentIndex = RANKS_SECTIONS.findIndex((section) => section.id === activeSection);
    const offset = event.key === 'ArrowRight' ? 1 : -1;
    const next = RANKS_SECTIONS[(currentIndex + offset + RANKS_SECTIONS.length) % RANKS_SECTIONS.length];
    setActiveSection(next.id);
    document.getElementById(`ranks-tab-${next.id}`)?.focus();
  };

  // Anonymous API responses omit `email` (RA 10173 data minimisation), so user
  // identity must fall back to the id. Never call .toLowerCase() on it directly.
  const identityKey = (u: User) => String(u.email ?? u.id ?? '').toLowerCase();
  const isSameUser = (a: User, b: User) =>
    a.id === b.id || (!!a.email && !!b.email && a.email.toLowerCase() === b.email.toLowerCase());

  // Compute leaderboard rankings with actual report counts
  const leaderboardEntries = users
    .filter(u => u.role === 'STUDENT')
    .filter((u, index, self) => index === self.findIndex(t => identityKey(t) === identityKey(u)))
    .sort((a, b) => b.points - a.points)
    .map((u, index) => {
      const actualCount = reports.filter(r =>
        r.reporterId === u.id ||
        r.reporterName === u.name ||
        (isSameUser(u, currentUser) && r.reporterId === currentUser.id)
      ).length;

      return {
        rank: index + 1,
        studentId: u.id,
        studentName: u.name,
        gradeSection: (u as any).gradeLevel ? `${(u as any).gradeLevel} — ${(u as any).sectionName}` : u.classroomSection || 'N/A',
        pointsBalance: u.points,
        reportsCount: actualCount,
        isCurrentUser: isSameUser(u, currentUser)
      };
    });

  const filteredEntries = leaderboardEntries.filter(e =>
    e.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.gradeSection.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const rank1 = leaderboardEntries.find(e => e.rank === 1);
  const rank2 = leaderboardEntries.find(e => e.rank === 2);
  const rank3 = leaderboardEntries.find(e => e.rank === 3);

  const top3Podium = [rank2, rank1, rank3].filter(Boolean) as typeof leaderboardEntries;
  const currentEntry = leaderboardEntries.find((entry) => entry.isCurrentUser);

  return (
    <div className={studentPage}>

      <div className="overflow-hidden rounded-2xl border border-[var(--primary)]/10 bg-white">
        <div className="flex items-start gap-3 px-4 py-4 sm:px-5">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)]/10 text-[var(--accent)]">
            <ActiveIcon size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[var(--accent)]">
              Ranks
            </p>
            <h2 className="text-lg font-heading font-black leading-tight tracking-tight text-[var(--text-strong)] sm:text-xl">
              {activeMeta.title}
            </h2>
            <p className="mt-1 text-xs font-medium leading-snug text-[var(--text-strong)]/55">
              {activeMeta.description}
            </p>
          </div>
          {activeSection === 'leaderboard' && currentEntry && (
            <div className="hidden shrink-0 flex-col items-end sm:flex">
              <span className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[var(--text-strong)]/40">
                Your rank
              </span>
              <span className="text-xl font-black leading-none tabular-nums text-[var(--accent)]">
                #{currentEntry.rank}
              </span>
            </div>
          )}
        </div>

        {/* Section switcher */}
        <div className="border-t border-[var(--primary)]/8 bg-[var(--background)]/60 px-2 py-2 sm:px-3">
          <div
            role="tablist"
            aria-label="Ranks sections"
            onKeyDown={handleTabKeyDown}
            className="grid grid-cols-4 gap-1"
          >
            {RANKS_SECTIONS.map(({ id, label, icon: Icon }) => {
              const isActive = activeSection === id;
              return (
                <button
                  key={id}
                  id={`ranks-tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setActiveSection(id)}
                  className={`group flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[10px] font-bold leading-none transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 sm:flex-row sm:gap-1.5 sm:py-2.5 sm:text-xs ${
                    isActive
                      ? 'bg-[var(--primary)] text-white shadow-sm'
                      : 'text-[var(--text-strong)]/65 hover:bg-white hover:text-[var(--text-strong)]'
                  }`}
                >
                  <Icon
                    size={15}
                    className={`transition-colors ${
                      isActive ? 'text-white' : 'text-[var(--text-strong)]/45 group-hover:text-[var(--accent)]'
                    }`}
                  />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {activeSection === 'leaderboard' && (
        <div role="tabpanel" aria-labelledby="ranks-tab-leaderboard" className="space-y-5 sm:space-y-6">
      {/* Top 3: compact ranked rows on phones, podium on wider screens */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-4">
        {top3Podium.map((entry) => {
          const isUser = entry.isCurrentUser;
          const isChampion = entry.rank === 1;
          const orderClass = isChampion ? 'order-first sm:order-none' : '';
          const cardTone = isUser
            ? 'border-[var(--accent)]/40 bg-[var(--accent)]/[0.05]'
            : isChampion
              ? 'border-[var(--gold)]/35 bg-gradient-to-b from-[var(--gold)]/[0.09] to-white'
              : 'border-[var(--primary)]/10 bg-white';

          return (
            <div
              key={entry.studentId}
              className={`flex h-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors sm:flex-col sm:justify-center sm:px-4 sm:py-5 sm:text-center ${orderClass} ${cardTone}`}
            >
              <div className="relative shrink-0">
                <UserAvatar
                  userId={entry.studentId}
                  name={entry.studentName}
                  className={`h-11 w-11 text-xs font-bold sm:h-12 sm:w-12 ${
                    isUser ? 'bg-[var(--accent)] text-white' : 'bg-[var(--accent)]/15 text-[var(--accent)]'
                  }`}
                />
                <span
                  aria-label={`Rank ${entry.rank}`}
                  className={`absolute -bottom-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full border px-1 text-[9px] font-black tabular-nums ring-2 ring-white ${rankBadgeClass(entry.rank)}`}
                >
                  {entry.rank}
                </span>
              </div>

              <div className="min-w-0 flex-1 sm:flex-none">
                <h3 className={`line-clamp-2 text-xs font-bold leading-snug tracking-wide sm:mt-1 sm:text-[13px] ${isUser ? 'text-[var(--accent)] font-extrabold' : 'text-[var(--text-strong)]'}`}>
                  {entry.studentName}
                  {isUser && (
                    <span className="ml-1 align-middle text-[9px] font-black uppercase tracking-wider">
                      You
                    </span>
                  )}
                </h3>
                <p className="mt-0.5 line-clamp-1 text-[10.5px] font-medium text-[var(--text-strong)]/45 sm:mt-1">
                  {entry.gradeSection}
                </p>
              </div>

              <div className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)]/10 px-2.5 py-1 text-[11px] font-black tabular-nums text-[var(--accent)] sm:mt-3">
                <Flame size={12} className="fill-[var(--accent)] text-[var(--accent)]" />
                <span>{entry.pointsBalance}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Search Input Bar */}
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-strong)]/35" />
        <input
          type="text"
          aria-label="Search students"
          placeholder="Search students..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full rounded-xl border border-[var(--primary)]/15 bg-white py-2.5 pl-11 pr-11 text-base font-medium text-[var(--text-strong)] outline-none transition-colors placeholder:text-[var(--text-strong)]/35 focus:border-[var(--accent)] sm:text-sm"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-1 text-[var(--text-strong)]/35 transition-colors hover:bg-[var(--primary)]/5 hover:text-[var(--text-strong)]"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Full Leaderboard Directory List */}
      <div className="overflow-hidden rounded-2xl border border-[var(--primary)]/10 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--primary)]/8 px-4 py-3">
          <h3 className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--text-strong)]/45">
            Full standings
          </h3>
          <span className="rounded-full bg-[var(--primary)]/5 px-2.5 py-1 text-[10px] font-black tabular-nums text-[var(--text-strong)]/45">
            {filteredEntries.length} {filteredEntries.length === 1 ? 'student' : 'students'}
          </span>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-xs font-medium text-[var(--text-strong)]/50">
              No students found matching your search.
            </p>
          </div>
        ) : (
          <>
            <div className="divide-y divide-[var(--primary)]/8">
              {filteredEntries.slice(0, 10).map((user) => {
                const isUser = user.isCurrentUser;

                return (
                  <div
                    key={user.studentId}
                    className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                      isUser
                        ? 'border-l-2 border-[var(--accent)] bg-[var(--accent)]/[0.06] pl-[14px]'
                        : 'hover:bg-[var(--background)]/60'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[10px] font-extrabold tabular-nums ${rankBadgeClass(user.rank)}`}
                      >
                        {user.rank}
                      </span>

                      <UserAvatar
                        userId={user.studentId}
                        name={user.studentName}
                        className={`h-8 w-8 text-[10px] font-bold ${
                          isUser ? 'bg-[var(--accent)] text-white' : 'bg-[var(--accent)]/15 text-[var(--accent)]'
                        }`}
                      />

                      <div className="min-w-0">
                        <h4 className={`flex items-center gap-1.5 text-[12px] font-bold leading-snug tracking-wide ${isUser ? 'font-extrabold text-[var(--accent)]' : 'text-[var(--text-strong)]'}`}>
                          <span className="line-clamp-2">{user.studentName}</span>
                          {isUser && (
                            <span className="shrink-0 rounded-full bg-[var(--accent)]/15 px-1.5 py-0.5 text-[8.5px] font-black uppercase tracking-wider text-[var(--accent)]">
                              You
                            </span>
                          )}
                        </h4>
                        <p className="mt-0.5 truncate text-[10.5px] font-medium text-[var(--text-strong)]/45">
                          {user.gradeSection}
                          <span className="hidden min-[480px]:inline">
                            {' '}· {user.reportsCount} {user.reportsCount === 1 ? 'report' : 'reports'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)]/10 px-2 py-1 text-[10.5px] font-black tabular-nums text-[var(--accent)]">
                      <Flame size={11} className="fill-[var(--accent)] text-[var(--accent)]" />
                      {user.pointsBalance}
                    </span>
                  </div>
                );
              })}
            </div>

            {filteredEntries.length > 10 && (
              <div className="border-t border-[var(--primary)]/8 bg-[var(--background)]/50 px-4 py-2.5 text-center text-[10px] font-bold text-[var(--text-strong)]/40">
                Showing the top 10 of {filteredEntries.length} students
              </div>
            )}
          </>
        )}
      </div>

      {/* Bonus points + ranked awards */}
      <details className="group rounded-2xl border border-[var(--primary)]/10 bg-white px-4 py-3 sm:px-5">
        <summary className="flex cursor-pointer list-none select-none items-center gap-2 text-xs font-bold text-[var(--accent)] [&::-webkit-details-marker]:hidden">
          <Lightbulb className="shrink-0 text-[var(--accent)]" size={16} />
          <span>How points work</span>
          <ChevronDown size={15} className="ml-auto shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3 space-y-3">
          <p className="text-xs font-medium leading-relaxed text-[var(--text-strong)]/80">
            Only the first 3 reporters of a bin earn points once MRF collects it. Rankings reset at every daily bin reset (default 6:00 PM).
          </p>
          <div className="flex flex-wrap gap-2">
            <span className="flex items-center gap-1.5 rounded-full border border-[var(--gold)]/40 bg-[var(--gold)]/20 px-3 py-1 text-[11px] font-bold text-[var(--gold)] shadow-2xs">
              <Medal size={12} className="text-[var(--gold)]" /> <span>15 pts — 1st reporter</span>
            </span>
            <span className="flex items-center gap-1.5 rounded-full border border-[var(--primary)]/15 bg-[var(--background)] px-3 py-1 text-[11px] font-bold text-[var(--text-strong)] shadow-2xs">
              <Medal size={12} className="text-slate-400" /> <span>10 pts — 2nd reporter</span>
            </span>
            <span className="flex items-center gap-1.5 rounded-full border border-[var(--primary)]/15 bg-[var(--background)] px-3 py-1 text-[11px] font-bold text-[var(--text-strong)]/80 shadow-2xs">
              <Medal size={12} className="text-amber-700" /> <span>5 pts — 3rd reporter</span>
            </span>
          </div>
        </div>
      </details>
        </div>
      )}

      {activeSection === 'challenges' && (
        <div
          role="tabpanel"
          aria-labelledby="ranks-tab-challenges"
          className="rounded-2xl border border-[var(--primary)]/10 bg-white p-4 sm:p-5"
        >
          {challenges.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--primary)]/15 bg-[var(--background)]/40 p-6 text-center">
              <p className="text-xs font-medium text-[var(--text-strong)]/50">
                No active challenges for this term. Check back soon!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {challenges.map(ch => {
                const pct = ch.target > 0 ? Math.min(100, Math.round((ch.currentCount / ch.target) * 100)) : 0;

                return (
                  <div key={ch.id} className="space-y-3 rounded-xl border border-[var(--primary)]/10 bg-[var(--background)]/40 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)]/10 text-[var(--accent)]">
                          <Target size={15} />
                        </span>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-[var(--text-strong)]">{ch.title}</h4>
                          <p className="mt-0.5 text-[11px] leading-normal text-[var(--text-strong)]/55">{ch.description}</p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-[var(--accent)]/25 bg-[var(--accent)]/10 px-2.5 py-0.5 text-[10px] font-black text-[var(--accent)]">
                        +{ch.pointsAwarded} pts
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-semibold text-[var(--text-strong)]/50">
                        <span>{ch.currentCount} / {ch.target}</span>
                        <span className="tabular-nums">{pct}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--primary)]/10">
                        <div
                          className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
                          style={{ width: `${Math.min(pct, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSection === 'walk-ins' && (
        <div
          role="tabpanel"
          aria-labelledby="ranks-tab-walk-ins"
          className="space-y-5 sm:space-y-6"
        >
          <WalkInActivityCard />
          <RewardLadderCard />
        </div>
      )}

      {activeSection === 'certificates' && (
        <div role="tabpanel" aria-labelledby="ranks-tab-certificates">
          <CertificateVault currentUser={currentUser} settings={settings} onClaimed={onCertificateChange} />
        </div>
      )}

    </div>
  );
};
