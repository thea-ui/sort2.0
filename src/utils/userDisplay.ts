import { User } from '../types';

/** Human-readable role labels shared by the profile menu and sidebar card. */
export const ROLE_LABELS: Record<User['role'], string> = {
  STUDENT: 'Student',
  TEACHER: 'Faculty',
  MRF: 'MRF Staff',
  ADMIN: 'System Administrator',
};

/** First letters of the first two name parts, e.g. "Rizal, Jose" -> "RJ". */
export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map(part => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

/**
 * Given name for greetings. Handles both "First Last" and the EnrollPro
 * "Last, First" format, and title-cases all-caps records so a greeting never
 * renders "Good evening, CRUZ,".
 */
export function getGivenName(name: string | null | undefined): string {
  const trimmed = name?.trim();
  if (!trimmed) return 'Student';

  const givenSection = trimmed.includes(',')
    ? trimmed.split(',')[1]?.trim() || trimmed
    : trimmed;
  const first = givenSection.split(/\s+/)[0] || trimmed;

  if (first !== first.toUpperCase()) return first;
  return first
    .toLowerCase()
    .replace(/(^|[-'])([a-z])/g, (_match, separator: string, letter: string) =>
      `${separator}${letter.toUpperCase()}`
    );
}
