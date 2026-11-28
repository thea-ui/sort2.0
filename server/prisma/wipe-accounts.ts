import { prisma } from '../src/lib/prisma.js';

async function tableExists(name: string): Promise<boolean> {
  try {
    const rows = await prisma.$queryRawUnsafe<{ exists: boolean }[]>(
      `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = '${name}') AS exists`
    );
    return Boolean(rows[0]?.exists);
  } catch {
    return false;
  }
}

async function main() {
  console.log('=== Wipe Accounts & User Data ===\n');
  console.log('This will DELETE: users, sessions, and all user-owned data.');
  console.log('This will KEEP: bins, categories, locations, settings, inventory.\n');

  const counts: Record<string, number> = {};
  const hasNotifications = await tableExists('notifications');

  await prisma.$transaction(async (tx) => {
    if (hasNotifications) {
      counts['notifications'] = Number(await tx.$executeRawUnsafe('DELETE FROM notifications'));
    }

    counts['challenge_contributions'] = (await tx.challengeContribution.deleteMany({})).count;
    counts['user_challenge_progress'] = (await tx.userChallengeProgress.deleteMany({})).count;
    counts['point_histories'] = (await tx.pointHistory.deleteMany({})).count;
    counts['reward_claims'] = (await tx.rewardClaim.deleteMany({})).count;
    counts['walk_in_turnover_items'] = (await tx.walkInTurnoverItem.deleteMany({})).count;
    counts['walk_in_turnovers'] = (await tx.walkInTurnover.deleteMany({})).count;
    counts['certificates'] = (await tx.certificate.deleteMany({})).count;
    counts['reports'] = (await tx.report.deleteMany({})).count;
    counts['offenses'] = (await tx.offense.deleteMany({})).count;
    counts['user_point_snapshots'] = (await tx.userPointSnapshot.deleteMany({})).count;
    counts['audit_logs'] = (await tx.auditLog.deleteMany({})).count;
    counts['user_sessions'] = (await tx.userSession.deleteMany({})).count;
    counts['users'] = (await tx.user.deleteMany({})).count;
  });

  console.log('--- Wipe Results ---');
  let totalRows = 0;
  for (const [table, count] of Object.entries(counts)) {
    console.log(`  ${table}: ${count} rows deleted`);
    totalRows += count;
  }
  console.log(`\nTotal: ${totalRows} rows deleted.`);
  console.log('\nKept intact: waste_bins, asset_categories, item_presets, campus_locations,');
  console.log('room_locations, waste_types, urgency_levels, asset_conditions, point_rules,');
  console.log('academic_quarters, recycle_market_stocks, mrf_inventory_items, system_settings,');
  console.log('term_calendars, school_years, calendar_events, campus_news.\n');
  console.log('Run `npm run sync:enrollpro` to pull fresh accounts from EnrollPro.');
}

main()
  .catch((e) => {
    console.error('Wipe failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
