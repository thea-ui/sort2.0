import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type OffenseSeverity = 'WARNING' | 'DEDUCT' | 'SUSPENSION';

export interface OffensePolicyTier {
  action: OffenseSeverity;
  points: number;
  hours: number;
}

export interface OffensePolicy {
  version: number;
  tiers: OffensePolicyTier[];
}

export const DEFAULT_DEDUCT_POINTS = 10;
export const DEFAULT_SUSPENSION_HOURS = 24;
export const MIN_SUSPENSION_HOURS = 1;
export const MAX_SUSPENSION_HOURS = 168;
export const MAX_OFFENSE_TIERS = 10;
export const MAX_OFFENSE_POINTS = 10000;

const SEVERITIES: readonly OffenseSeverity[] = ['WARNING', 'DEDUCT', 'SUSPENSION'];

export const DEFAULT_OFFENSE_POLICY: OffensePolicy = {
  version: 1,
  tiers: [
    { action: 'WARNING', points: 0, hours: 0 },
    { action: 'DEDUCT', points: DEFAULT_DEDUCT_POINTS, hours: 0 },
    { action: 'SUSPENSION', points: 0, hours: DEFAULT_SUSPENSION_HOURS },
  ],
};

const POLICY_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'data',
  'offense-policy.json'
);

let policyCache: { mtimeMs: number; policy: OffensePolicy } | null = null;

export function isOffenseSeverity(value: unknown): value is OffenseSeverity {
  return typeof value === 'string' && SEVERITIES.includes(value.toUpperCase() as OffenseSeverity);
}

export function normalizeSeverity(value: unknown): OffenseSeverity | undefined {
  if (typeof value !== 'string') return undefined;
  const upper = value.toUpperCase();
  return SEVERITIES.includes(upper as OffenseSeverity) ? (upper as OffenseSeverity) : undefined;
}

export function suggestSeverity(offenseCount: number, threshold = 3): OffenseSeverity {
  const level = Math.max(1, Math.floor(Number(offenseCount) || 0) + 1);
  const suspendAt = Math.max(3, Math.floor(Number(threshold) || 3));
  if (level === 1) return 'WARNING';
  return level >= suspendAt ? 'SUSPENSION' : 'DEDUCT';
}

export function resolveSeverity(
  requested: OffenseSeverity | undefined,
  offenseCount: number,
  threshold = 3
): OffenseSeverity {
  return requested ?? suggestSeverity(offenseCount, threshold);
}

export function clampDeduction(
  requested: number | undefined,
  availablePoints: number,
  fallback = DEFAULT_DEDUCT_POINTS
): number {
  const raw = Number(requested ?? fallback);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  const available = Math.max(0, Math.floor(Number(availablePoints) || 0));
  return Math.min(Math.floor(raw), available);
}

export function clampSuspensionHours(
  requested: number | undefined,
  fallback = DEFAULT_SUSPENSION_HOURS
): number {
  const raw = Number(requested ?? fallback);
  if (!Number.isFinite(raw)) return DEFAULT_SUSPENSION_HOURS;
  return Math.min(MAX_SUSPENSION_HOURS, Math.max(MIN_SUSPENSION_HOURS, Math.floor(raw)));
}

function normalizeTier(raw: unknown): OffensePolicyTier | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;
  const action = normalizeSeverity(input.action);
  if (!action) return null;

  if (action === 'WARNING') {
    return { action, points: 0, hours: 0 };
  }
  if (action === 'DEDUCT') {
    const points = Number(input.points ?? 0);
    if (!Number.isFinite(points) || points < 0) return null;
    return { action, points: Math.min(MAX_OFFENSE_POINTS, Math.floor(points)), hours: 0 };
  }
  const hours = Number(input.hours ?? DEFAULT_SUSPENSION_HOURS);
  if (!Number.isFinite(hours) || hours < MIN_SUSPENSION_HOURS) return null;
  return {
    action,
    points: 0,
    hours: Math.min(MAX_SUSPENSION_HOURS, Math.floor(hours)),
  };
}

export function normalizeOffensePolicy(raw: unknown): OffensePolicy | null {
  if (!raw) return null;
  const candidate = Array.isArray(raw)
    ? { version: 1, tiers: raw }
    : typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).tiers)
      ? (raw as Record<string, unknown>)
      : null;
  if (!candidate) return null;

  const inputTiers = candidate.tiers as unknown[];
  if (inputTiers.length < 1 || inputTiers.length > MAX_OFFENSE_TIERS) return null;

  const tiers: OffensePolicyTier[] = [];
  for (const entry of inputTiers) {
    const tier = normalizeTier(entry);
    if (!tier) return null;
    tiers.push(tier);
  }

  return { version: 1, tiers };
}

export function tierForOffenseCount(
  policy: OffensePolicy,
  offenseCount: number
): { level: number; tier: OffensePolicyTier } {
  const safePolicy = policy.tiers.length > 0 ? policy : DEFAULT_OFFENSE_POLICY;
  const level = Math.max(1, Math.floor(Number(offenseCount) || 0) + 1);
  const tier = safePolicy.tiers[Math.min(level - 1, safePolicy.tiers.length - 1)];
  return { level, tier };
}

export async function loadOffensePolicy(): Promise<OffensePolicy> {
  try {
    const info = await stat(POLICY_PATH);
    if (policyCache && policyCache.mtimeMs === info.mtimeMs) {
      return policyCache.policy;
    }
    const parsed = JSON.parse(await readFile(POLICY_PATH, 'utf8'));
    const policy = normalizeOffensePolicy(parsed) ?? DEFAULT_OFFENSE_POLICY;
    policyCache = { mtimeMs: info.mtimeMs, policy };
    return policy;
  } catch {
    return policyCache?.policy ?? DEFAULT_OFFENSE_POLICY;
  }
}

export async function saveOffensePolicy(raw: unknown): Promise<OffensePolicy> {
  const policy = normalizeOffensePolicy(raw);
  if (!policy) {
    throw Object.assign(new Error('Invalid offense policy'), { code: 'INVALID_OFFENSE_POLICY' });
  }

  await mkdir(path.dirname(POLICY_PATH), { recursive: true });
  const tempPath = `${POLICY_PATH}.${process.pid}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(policy, null, 2)}\n`, 'utf8');
  await rename(tempPath, POLICY_PATH);
  const info = await stat(POLICY_PATH);
  policyCache = { mtimeMs: info.mtimeMs, policy };
  return policy;
}

export function getOffensePolicyPath(): string {
  return POLICY_PATH;
}
