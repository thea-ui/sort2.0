import { describe, expect, it } from 'vitest';
import {
  formatDateTime,
  formatRelativeTime,
  formatShortDate,
  formatTime,
  parseDateInput,
  toDateKey,
} from '../dateFormat';

describe('dateFormat', () => {
  it('returns an em-dash for null/invalid input', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatShortDate(undefined)).toBe('—');
    expect(formatTime('')).toBe('—');
    expect(toDateKey('not-a-date')).toBe('');
    expect(formatRelativeTime('not-a-date')).toBe('—');
  });

  it('parses the legacy local YYYY-MM-DD HH:mm timestamp', () => {
    const parsed = parseDateInput('2026-11-18 14:05');
    expect(parsed).not.toBeNull();
    expect(parsed?.getFullYear()).toBe(2026);
    expect(parsed?.getMonth()).toBe(10);
    expect(parsed?.getDate()).toBe(18);
    expect(parsed?.getHours()).toBe(14);
    expect(parsed?.getMinutes()).toBe(5);
  });

  it('formats a stable local date key without UTC shift', () => {
    expect(toDateKey(new Date(2026, 8, 24, 23, 30))).toBe('2026-09-24');
    expect(toDateKey(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
  });

  it('formats valid dates and times', () => {
    const date = new Date(2026, 8, 24, 14, 5);
    expect(formatShortDate(date)).toContain('2026');
    expect(formatTime(date)).toMatch(/2:05/);
    expect(formatDateTime(date)).toContain('2026');
  });

  it('formats compact relative timestamps', () => {
    const now = new Date(2026, 10, 18, 12, 0);
    expect(formatRelativeTime(new Date(2026, 10, 18, 11, 59, 30), now)).toBe('Just now');
    expect(formatRelativeTime(new Date(2026, 10, 18, 11, 59), now)).toBe('1m ago');
    expect(formatRelativeTime(new Date(2026, 10, 18, 11, 48), now)).toBe('12m ago');
    expect(formatRelativeTime(new Date(2026, 10, 18, 9, 0), now)).toBe('3h ago');
    expect(formatRelativeTime(new Date(2026, 10, 17, 10, 0), now)).toBe('Yesterday');
    expect(formatRelativeTime(new Date(2026, 10, 14, 12, 0), now)).toBe('4d ago');
    expect(formatRelativeTime(new Date(2026, 10, 18, 13, 0), now)).toBe('Just now');
  });
});
