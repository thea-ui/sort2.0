/**
 * Shared date/time formatters (replaces the per-file implementations in
 * AdminReportsTab, AdminCollectionsTab, AdminReportDetailModal).
 * All formatters are null-safe and return an em-dash for invalid input.
 */

/**
 * Parses every timestamp shape SORT writes. Server rows are ISO strings, while
 * locally created reports use the legacy `YYYY-MM-DD HH:mm` form, which Safari
 * rejects via `new Date(string)`. Parse that form explicitly as local time.
 */
export function parseDateInput(input: string | number | Date | null | undefined): Date | null {
  if (input === null || input === undefined || input === '') return null;
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  if (typeof input === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(input.trim());
    if (match) {
      const date = new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        Number(match[4]),
        Number(match[5]),
        Number(match[6] ?? 0)
      );
      return Number.isNaN(date.getTime()) ? null : date;
    }
  }
  const date = new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

const toDate = parseDateInput;

export function formatDateTime(input: string | number | Date | null | undefined): string {
  const date = toDate(input);
  if (!date) return '—';
  return date.toLocaleString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatShortDate(input: string | number | Date | null | undefined): string {
  const date = toDate(input);
  if (!date) return '—';
  return date.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Long display date used by the Reports hub and its printouts:
 * "Jan 01, 2026" (always two-digit day, never a numeric-only date).
 */
export function formatLongDate(input: string | number | Date | null | undefined): string {
  const date = toDate(input);
  if (!date) return '—';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function formatTime(input: string | number | Date | null | undefined): string {
  const date = toDate(input);
  if (!date) return '—';
  return date.toLocaleTimeString('en-PH', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Compact feed timestamp: "Just now", "12m ago", "3h ago", "Yesterday",
 * "4d ago", then a short date. Future or unparseable input degrades safely.
 */
export function formatRelativeTime(
  input: string | number | Date | null | undefined,
  now: Date = new Date()
): string {
  const date = toDate(input);
  if (!date) return '—';

  const diffMs = now.getTime() - date.getTime();
  if (diffMs <= 0) return 'Just now';

  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDiff = Math.round((startOfToday.getTime() - startOfDate.getTime()) / 86_400_000);
  if (dayDiff === 1) return 'Yesterday';
  if (dayDiff > 1 && dayDiff < 7) return `${dayDiff}d ago`;

  return formatShortDate(date);
}

/** Local YYYY-MM-DD key (safe for day comparisons; no UTC shift). */
export function toDateKey(input: string | number | Date | null | undefined): string {
  const date = toDate(input);
  if (!date) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
