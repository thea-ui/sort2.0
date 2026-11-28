import dotenv from 'dotenv';
import { prisma } from '../lib/prisma.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UPLOADS_DIR } from '../lib/uploads.js';
import { clearTenantPwaIcons } from '../services/pwa-icons.service.js';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

const CONFIRM_PHRASE = 'RESET-BRANDING';
const SYNCED_LOGO_PATTERN = /^logo-enrollpro-sync(-[0-9a-f]{10})?\.(png|jpg|jpeg|webp|gif)$/i;

const DEFAULT_BRANDING = {
  schoolName: null,
  schoolAcronym: null,
  schoolId: null,
  division: null,
  region: null,
  address: null,
  schoolHeadName: null,
  logoUrl: null,
  primaryColor: '#00271D',
  secondaryColor: '#00A77C',
  accentColor: '#00A77C',
  goldColor: '#C69B26',
  blueprintPreset: 'DEFAULT',
  blueprintUrl: null,
  enrollproBrandingSyncedAt: null,
};

const dryRun = process.argv.includes('--dry-run');
const confirm = process.argv.find((arg) => arg.startsWith('--confirm='))?.slice('--confirm='.length) ?? '';

function removeSyncedLogos(): number {
  if (!fs.existsSync(UPLOADS_DIR)) return 0;
  let removed = 0;
  for (const entry of fs.readdirSync(UPLOADS_DIR, { withFileTypes: true })) {
    if (!entry.isFile() || !SYNCED_LOGO_PATTERN.test(entry.name)) continue;
    fs.rmSync(path.join(UPLOADS_DIR, entry.name), { force: true });
    removed++;
  }
  return removed;
}

async function main(): Promise<void> {
  if (confirm !== CONFIRM_PHRASE) {
    console.error(`Refusing to run: pass --confirm=${CONFIRM_PHRASE} to reset tenant branding to the SORT default.\n`);
    console.error(`Usage: npm run db:reset-branding -- --confirm=${CONFIRM_PHRASE} [--dry-run]`);
    process.exit(1);
  }

  const current = await prisma.systemSetting.findUnique({
    where: { id: 'default_setting' },
    select: { schoolName: true, schoolAcronym: true, schoolId: true, logoUrl: true, primaryColor: true },
  });

  console.log('=== SORT Branding Reset ===');
  console.log(`Current: school="${current?.schoolName ?? ''}", acronym="${current?.schoolAcronym ?? ''}", logo="${current?.logoUrl ?? ''}", primary=${current?.primaryColor ?? ''}`);
  console.log(`Target:  SORT default (null identity/logo, primary ${DEFAULT_BRANDING.primaryColor})\n`);

  if (dryRun) {
    console.log('[DRY RUN] No changes made.');
    return;
  }

  await prisma.systemSetting.update({
    where: { id: 'default_setting' },
    data: DEFAULT_BRANDING,
  });

  const removedLogos = removeSyncedLogos();
  await clearTenantPwaIcons();

  console.log('Branding reset to SORT default.');
  console.log(`  Synced logo files removed: ${removedLogos}`);
  console.log('  Tenant PWA icon dirs cleared.');
  console.log('\nNote: any running instance with RUN_SCHEDULERS enabled will re-pull EnrollPro branding');
  console.log('after 5 seconds. Keep schedulers disabled (production) or stop the dev API.');
}

main()
  .catch((error) => {
    console.error('Branding reset failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
