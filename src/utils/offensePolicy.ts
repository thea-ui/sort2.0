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

export const DEFAULT_OFFENSE_POLICY: OffensePolicy = {
  version: 1,
  tiers: [
    { action: 'WARNING', points: 0, hours: 0 },
    { action: 'DEDUCT', points: DEFAULT_DEDUCT_POINTS, hours: 0 },
    { action: 'SUSPENSION', points: 0, hours: DEFAULT_SUSPENSION_HOURS },
  ],
};

const SEVERITIES: readonly OffenseSeverity[] = ['WARNING', 'DEDUCT', 'SUSPENSION'];

export function suggestSeverity(offenseCount: number, threshold = 3): OffenseSeverity {
  const level = Math.max(1, Math.floor(Number(offenseCount) || 0) + 1);
  const suspendAt = Math.max(3, Math.floor(Number(threshold) || 3));
  if (level === 1) return 'WARNING';
  return level >= suspendAt ? 'SUSPENSION' : 'DEDUCT';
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
    if (!entry || typeof entry !== 'object') return null;
    const input = entry as Record<string, unknown>;
    const action =
      typeof input.action === 'string' ? (input.action.toUpperCase() as OffenseSeverity) : null;
    if (!action || !SEVERITIES.includes(action)) return null;

    if (action === 'WARNING') {
      tiers.push({ action, points: 0, hours: 0 });
      continue;
    }
    if (action === 'DEDUCT') {
      const points = Number(input.points ?? 0);
      if (!Number.isFinite(points) || points < 0) return null;
      tiers.push({ action, points: Math.min(MAX_OFFENSE_POINTS, Math.floor(points)), hours: 0 });
      continue;
    }
    const hours = Number(input.hours ?? DEFAULT_SUSPENSION_HOURS);
    if (!Number.isFinite(hours) || hours < MIN_SUSPENSION_HOURS) return null;
    tiers.push({ action, points: 0, hours: Math.min(MAX_SUSPENSION_HOURS, Math.floor(hours)) });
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

export function offenseLevelLabel(level: number): string {
  const suffix = level % 100 >= 11 && level % 100 <= 13 ? 'th' : level % 10 === 1 ? 'st' : level % 10 === 2 ? 'nd' : level % 10 === 3 ? 'rd' : 'th';
  return `${level}${suffix} offense`;
}
