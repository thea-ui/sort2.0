import dotenv from 'dotenv';
import { AccountStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

const CONFIRM_PHRASE = 'WIPE-YEARS-REPORTS';
const REPORT_PHOTO_DIR = path.join(SERVER_ROOT, 'uploads', 'reports');

interface Flags {
  confirm: string;
  dryRun: boolean;
  force: boolean;
  allowRemote: boolean;
  skipFiles: boolean;
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = {
    confirm: '',
    dryRun: false,
    force: false,
    allowRemote: false,
    skipFiles: false,
  };
  for (const arg of argv) {
    if (arg === '--dry-run') flags.dryRun = true;
    else if (arg === '--force') flags.force = true;
    else if (arg === '--allow-remote') flags.allowRemote = true;
    else if (arg === '--skip-files') flags.skipFiles = true;
    else if (arg.startsWith('--confirm=')) flags.confirm = arg.slice('--confirm='.length);
  }
  return flags;
}

function usage(): void {
  console.log('Usage: npm run db:wipe-years-reports -- --confirm=WIPE-YEARS-REPORTS [--dry-run] [--force] [--allow-remote] [--skip-files]');
  console.log('');
  console.log('  --confirm=WIPE-YEARS-REPORTS  Required. Typed acknowledgement of an unrecoverable wipe.');
  console.log('  --dry-run                     Count rows that would be deleted. Performs no writes.');
  console.log('  --force                       Bypass the backend-running guard (server should still be stopped).');
  console.log('  --allow-remote                Allow wiping a DATABASE_URL that is not localhost. Off by default.');
  console.log('  --skip-files                  Keep report photos under server/uploads/reports.');
}

interface DbTarget {
  host: string;
  database: string;
  local: boolean;
  display: string;
}

function resolveDbTarget(): DbTarget {
  const raw = (process.env.DATABASE_URL || '').trim();
  if (!raw) {
    throw new Error('DATABASE_URL is not set. Add it to server/.env before running this script.');
  }
  const url = new URL(raw);
  const host = url.hostname;
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host);
  const credentials = url.username ? `${url.username}@` : '';
  return {
    host,
    database: url.pathname.replace(/^\//, ''),
    local,
    display: `${url.protocol}//${credentials}${url.host}${url.pathname}`,
  };
}

async function backendResponds(): Promise<boolean> {
  const port = process.env.PORT || '5000';
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

type Tx = Prisma.TransactionClient;

interface TableOp {
  name: string;
  count: () => Promise<number>;
  del: (tx: Tx) => Promise<number>;
}

const deleteOps: TableOp[] = [
  { name: 'challenge_contributions', count: () => prisma.challengeContribution.count(), del: async (tx) => (await tx.challengeContribution.deleteMany({})).count },
  { name: 'user_challenge_progress', count: () => prisma.userChallengeProgress.count(), del: async (tx) => (await tx.userChallengeProgress.deleteMany({})).count },
  { name: 'point_histories', count: () => prisma.pointHistory.count(), del: async (tx) => (await tx.pointHistory.deleteMany({})).count },
  { name: 'reward_claims', count: () => prisma.rewardClaim.count(), del: async (tx) => (await tx.rewardClaim.deleteMany({})).count },
  { name: 'walk_in_turnover_items', count: () => prisma.walkInTurnoverItem.count(), del: async (tx) => (await tx.walkInTurnoverItem.deleteMany({})).count },
  { name: 'walk_in_turnovers', count: () => prisma.walkInTurnover.count(), del: async (tx) => (await tx.walkInTurnover.deleteMany({})).count },
  { name: 'certificates', count: () => prisma.certificate.count(), del: async (tx) => (await tx.certificate.deleteMany({})).count },
  { name: 'reports', count: () => prisma.report.count(), del: async (tx) => (await tx.report.deleteMany({})).count },
  { name: 'offenses', count: () => prisma.offense.count(), del: async (tx) => (await tx.offense.deleteMany({})).count },
  { name: 'challenges', count: () => prisma.challenge.count(), del: async (tx) => (await tx.challenge.deleteMany({})).count },
  { name: 'recycle_sale_transactions', count: () => prisma.recycleSaleTransaction.count(), del: async (tx) => (await tx.recycleSaleTransaction.deleteMany({})).count },
  { name: 'asset_scrap_sale_transactions', count: () => prisma.assetScrapSaleTransaction.count(), del: async (tx) => (await tx.assetScrapSaleTransaction.deleteMany({})).count },
  { name: 'market_stock_snapshots', count: () => prisma.marketStockSnapshot.count(), del: async (tx) => (await tx.marketStockSnapshot.deleteMany({})).count },
  { name: 'asset_scrap_stock_snapshots', count: () => prisma.assetScrapStockSnapshot.count(), del: async (tx) => (await tx.assetScrapStockSnapshot.deleteMany({})).count },
  { name: 'user_point_snapshots', count: () => prisma.userPointSnapshot.count(), del: async (tx) => (await tx.userPointSnapshot.deleteMany({})).count },
  { name: 'enrollment_sync_logs', count: () => prisma.enrollmentSyncLog.count(), del: async (tx) => (await tx.enrollmentSyncLog.deleteMany({})).count },
  { name: 'audit_logs', count: () => prisma.auditLog.count(), del: async (tx) => (await tx.auditLog.deleteMany({})).count },
  { name: 'term_calendars', count: () => prisma.termCalendar.count(), del: async (tx) => (await tx.termCalendar.deleteMany({})).count },
  { name: 'academic_quarters', count: () => prisma.academicQuarter.count(), del: async (tx) => (await tx.academicQuarter.deleteMany({})).count },
  { name: 'school_years', count: () => prisma.schoolYear.count(), del: async (tx) => (await tx.schoolYear.deleteMany({})).count },
];

interface PreservedOp {
  name: string;
  count: () => Promise<number>;
}

const preservedOps: PreservedOp[] = [
  { name: 'users (accounts kept, student progress reset)', count: () => prisma.user.count() },
  { name: 'waste_bins (kept, fill levels reset)', count: () => prisma.wasteBin.count() },
  { name: 'campus_locations', count: () => prisma.campusLocation.count() },
  { name: 'room_locations', count: () => prisma.roomLocation.count() },
  { name: 'atlas_buildings', count: () => prisma.atlasBuilding.count() },
  { name: 'atlas_rooms', count: () => prisma.atlasRoom.count() },
  { name: 'atlas_map_snapshots', count: () => prisma.atlasMapSnapshot.count() },
  { name: 'asset_categories', count: () => prisma.assetCategory.count() },
  { name: 'item_presets', count: () => prisma.itemPreset.count() },
  { name: 'asset_conditions', count: () => prisma.assetCondition.count() },
  { name: 'mrf_asset_records (kept, year link cleared)', count: () => prisma.mrfAssetRecord.count() },
  { name: 'asset_scrap_items (kept, year link cleared)', count: () => prisma.assetScrapItem.count() },
  { name: 'asset_scrap_stocks (kg kept, approvals cleared)', count: () => prisma.assetScrapStock.count() },
  { name: 'recycle_market_stocks (config kept, kg zeroed)', count: () => prisma.recycleMarketStock.count() },
  { name: 'waste_types', count: () => prisma.wasteType.count() },
  { name: 'urgency_levels', count: () => prisma.urgencyLevel.count() },
  { name: 'point_rules', count: () => prisma.pointRule.count() },
  { name: 'material_point_rules', count: () => prisma.materialPointRule.count() },
  { name: 'rewards (catalog)', count: () => prisma.reward.count() },
  { name: 'system_settings', count: () => prisma.systemSetting.count() },
];

function countReportPhotos(): number {
  if (!fs.existsSync(REPORT_PHOTO_DIR)) return 0;
  return fs.readdirSync(REPORT_PHOTO_DIR, { withFileTypes: true }).filter((entry) => entry.isFile()).length;
}

function purgeReportPhotos(): number {
  if (!fs.existsSync(REPORT_PHOTO_DIR)) return 0;
  let removed = 0;
  for (const entry of fs.readdirSync(REPORT_PHOTO_DIR, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    fs.rmSync(path.join(REPORT_PHOTO_DIR, entry.name), { force: true });
    removed++;
  }
  return removed;
}

async function runDryRun(target: DbTarget): Promise<void> {
  console.log('--- DRY RUN: no data will be deleted ---\n');

  const deletedCounts = await Promise.all(deleteOps.map(async (op) => ({ name: op.name, count: await op.count() })));
  let total = 0;
  console.log('Will delete:');
  for (const { name, count } of deletedCounts) {
    console.log(`  ${name}: ${count} rows`);
    total += count;
  }

  const [bins, students, marketStocks, scrapStocks] = await Promise.all([
    prisma.wasteBin.count(),
    prisma.user.count({ where: { role: Role.STUDENT } }),
    prisma.recycleMarketStock.count(),
    prisma.assetScrapStock.count(),
  ]);
  console.log('\nWill reset in place:');
  console.log(`  waste_bins: ${bins} rows (fillLevel=0, activeDispatch=false)`);
  console.log(`  student accounts: ${students} rows (points=0, warnings=0, certificates=[])`);
  console.log(`  recycle_market_stocks: ${marketStocks} rows (accumulatedKg=0, approval cleared)`);
  console.log(`  asset_scrap_stocks: ${scrapStocks} rows (approval cleared, kg kept)`);

  console.log('\nWill keep untouched:');
  for (const op of preservedOps) {
    console.log(`  ${op.name}: ${await op.count()}`);
  }

  console.log('');
  console.log(`Total rows that would be deleted: ${total}`);
  console.log(`Report photos that would be purged: ${countReportPhotos()}`);
  console.log(`Target database: ${target.display}`);
  console.log('\nRe-run without --dry-run to execute the wipe.');
}

interface WipeResult {
  deleted: Record<string, number>;
  reset: Record<string, number>;
}

async function runWipe(): Promise<WipeResult> {
  const deleted: Record<string, number> = {};
  const reset: Record<string, number> = {};

  await prisma.$transaction(
    async (tx) => {
      for (const op of deleteOps) {
        deleted[op.name] = await op.del(tx);
      }

      reset['waste_bins'] = (
        await tx.wasteBin.updateMany({
          data: { fillLevel: 0, activeDispatch: false, lastEmptied: new Date() },
        })
      ).count;

      reset['recycle_market_stocks'] = (
        await tx.recycleMarketStock.updateMany({
          data: {
            accumulatedKg: 0,
            isApprovedForSale: false,
            approvedAt: null,
            approvalReference: null,
          },
        })
      ).count;

      reset['asset_scrap_stocks_approval'] = (
        await tx.assetScrapStock.updateMany({
          data: { isApprovedForSale: false, approvedAt: null, approvalReference: null },
        })
      ).count;

      reset['students'] = (
        await tx.user.updateMany({
          where: { role: Role.STUDENT },
          data: {
            points: 0,
            warningsCount: 0,
            certificates: [],
            accountStatus: AccountStatus.ACTIVE,
            suspendedUntil: null,
          },
        })
      ).count;

      const deletedTotal = Object.values(deleted).reduce((sum, n) => sum + n, 0);

      await tx.auditLog.create({
        data: {
          actorName: 'System',
          actorRole: 'SYSTEM',
          actionType: 'SCHOOL_YEAR_REPORTS_WIPE',
          details:
            `Wiped all school years and year/report activity: ${deletedTotal} rows deleted across ` +
            `${deleteOps.length} tables; ${reset['waste_bins']} bins and ${reset['students']} student balances reset. ` +
            'Users, bins/map locations, ATLAS buildings, asset catalog, asset ledger, scrap stock, and settings were preserved.',
        },
      });
    },
    { maxWait: 10_000, timeout: 180_000 }
  );

  return { deleted, reset };
}

async function printFinalState(): Promise<void> {
  const [schoolYears, reports, photos] = await Promise.all([
    prisma.schoolYear.count(),
    prisma.report.count(),
    Promise.resolve(countReportPhotos()),
  ]);
  console.log('\n--- Final state ---');
  console.log(`  school_years: ${schoolYears} (expected 0)`);
  console.log(`  reports: ${reports} (expected 0)`);
  console.log(`  report photos remaining: ${photos} (expected 0 unless --skip-files)`);
  console.log('\nNext: npm run sync:enrollpro (creates the active school year from EnrollPro), then run the Data Seeder.');
}

async function main(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));

  if (flags.confirm !== CONFIRM_PHRASE) {
    console.error(`Refusing to run: pass --confirm=${CONFIRM_PHRASE} to acknowledge a destructive, unrecoverable wipe.\n`);
    usage();
    process.exit(1);
  }

  const target = resolveDbTarget();
  if (!target.local && !flags.allowRemote) {
    console.error(`Refusing to wipe non-local database host "${target.host}". Re-run with --allow-remote only if this is intentional.\n`);
    usage();
    process.exit(1);
  }

  console.log('=== SORT School-Year & Report Wipe ===');
  console.log(`Target database: ${target.display}`);
  console.log(`Mode: ${flags.dryRun ? 'DRY RUN (read-only)' : 'LIVE WIPE'}\n`);

  const backendUp = await backendResponds();
  if (backendUp) {
    if (flags.dryRun) {
      console.warn('WARNING: backend at /health is responding. Stop it before a live wipe so schedulers do not write mid-run.\n');
    } else if (!flags.force) {
      console.error('Refusing to wipe while the backend is running (GET /health responded).');
      console.error('Stop the backend server, then re-run. Use --force only if you accept the race risk.\n');
      process.exit(1);
    } else {
      console.warn('WARNING: --force used while the backend is running. Schedulers may write during the wipe.\n');
    }
  }

  if (flags.dryRun) {
    await runDryRun(target);
    return;
  }

  const result = await runWipe();
  const purgedPhotos = flags.skipFiles ? 0 : purgeReportPhotos();

  console.log('--- Wipe Results ---');
  let total = 0;
  for (const op of deleteOps) {
    const count = result.deleted[op.name] ?? 0;
    console.log(`  ${op.name}: ${count} rows deleted`);
    total += count;
  }
  console.log('\n--- Reset in place ---');
  console.log(`  waste_bins: ${result.reset['waste_bins'] ?? 0} rows reset`);
  console.log(`  recycle_market_stocks: ${result.reset['recycle_market_stocks'] ?? 0} rows zeroed`);
  console.log(`  asset_scrap_stocks: ${result.reset['asset_scrap_stocks_approval'] ?? 0} approvals cleared`);
  console.log(`  student accounts: ${result.reset['students'] ?? 0} balances reset`);
  console.log(`  report photos purged: ${flags.skipFiles ? 'skipped' : purgedPhotos}`);

  console.log('\n--- Preserved ---');
  for (const op of preservedOps) {
    console.log(`  ${op.name}: ${await op.count()}`);
  }

  console.log(`\nTotal rows deleted: ${total}`);
  console.log(`Target database: ${target.display}`);
  await printFinalState();
}

main()
  .catch((error) => {
    console.error('Wipe failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
