import type { Offense } from '../types';
import { offenseLevelLabel } from './offensePolicy';

function timeOf(offense: Offense): number {
  const parsed = new Date(offense.createdAt ?? offense.timestamp).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** The offense issued for a dismissed report, if this device/server has it. */
export function findReportOffense(
  reportId: string | undefined,
  offenses?: Offense[] | null
): Offense | undefined {
  if (!reportId || !offenses || offenses.length === 0) return undefined;
  return offenses.find((offense) => offense.reportId === reportId);
}

/**
 * Ladder level for an offense. Persisted at issue time; legacy rows fall back
 * to the chronological position within the reporter's offense history.
 */
export function offenseLevelFor(offense: Offense, offenses?: Offense[] | null): number {
  if (typeof offense.level === 'number' && offense.level > 0) return offense.level;
  const ownHistory = (offenses ?? [])
    .filter((entry) => entry.userId === offense.userId)
    .slice()
    .sort((a, b) => timeOf(a) - timeOf(b));
  const index = ownHistory.findIndex((entry) => entry.id === offense.id);
  return index >= 0 ? index + 1 : 1;
}

export function offenseLevelText(offense: Offense, offenses?: Offense[] | null): string {
  return offenseLevelLabel(offenseLevelFor(offense, offenses));
}

/** Human sentence for the sanction that was applied. */
export function offenseConsequence(offense: Offense): string {
  if (offense.severity === 'SUSPENSION') {
    const hours = offense.suspensionHours;
    return typeof hours === 'number' && hours > 0
      ? `Account suspended for ${hours} hour${hours === 1 ? '' : 's'}`
      : 'Account suspension applied';
  }
  if (offense.severity === 'DEDUCT') {
    const points = offense.pointsDeducted ?? 0;
    return points > 0
      ? `${points} point${points === 1 ? '' : 's'} deducted`
      : 'Points deducted from your balance';
  }
  return 'Warning logged — no points deducted';
}
