interface StatusMeta {
  label: string;
  text: string;
  dot: string;
}

/**
 * Calm status language for the home feed: the dot carries the universal
 * semantic hue while the label stays readable (success green alone is below
 * 4.5:1 as small text on white).
 */
export const STATUS_META: Record<string, StatusMeta> = {
  RESOLVED: {
    label: 'Resolved',
    text: 'text-[var(--text-strong)]/75',
    dot: 'bg-[var(--success)]',
  },
  COLLECTED: {
    label: 'Collected',
    text: 'text-[var(--text-strong)]/75',
    dot: 'bg-[var(--success)]',
  },
  PENDING: {
    label: 'Pending',
    text: 'text-[var(--warning-strong)]',
    dot: 'bg-[var(--warning)]',
  },
  DISPATCHED: {
    label: 'Dispatched',
    text: 'text-[var(--info-strong)]',
    dot: 'bg-[var(--info)]',
  },
  DISMISSED: {
    label: 'Dismissed',
    text: 'text-[var(--danger-strong)]',
    dot: 'bg-[var(--danger)]',
  },
  EXPIRED: {
    label: 'Expired',
    text: 'text-[var(--danger-strong)]',
    dot: 'bg-[var(--danger)]',
  },
};

export const FALLBACK_STATUS: StatusMeta = {
  label: 'Logged',
  text: 'text-[var(--text-strong)]/60',
  dot: 'bg-[var(--primary)]/30',
};

export function statusMeta(status?: string | null): StatusMeta {
  if (!status) return FALLBACK_STATUS;
  return STATUS_META[status] ?? { ...FALLBACK_STATUS, label: status.replaceAll('_', ' ') };
}

export function greetingFor(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function todayLabelFor(date: Date = new Date()): string {
  return date.toLocaleDateString('en-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}
