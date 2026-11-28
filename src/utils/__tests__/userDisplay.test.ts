import { describe, expect, it } from 'vitest';
import { getGivenName, getInitials } from '../userDisplay';

describe('userDisplay', () => {
  it('builds initials from the first two name parts', () => {
    expect(getInitials('Rizal, Jose')).toBe('RJ');
    expect(getInitials('Marielle Santillan')).toBe('MS');
    expect(getInitials('  ')).toBe('');
  });

  it('extracts the given name from First Last and Last, First records', () => {
    expect(getGivenName('Marielle Santillan')).toBe('Marielle');
    expect(getGivenName('Cruz, Andrea')).toBe('Andrea');
    expect(getGivenName('Dela Cruz, Juan Miguel')).toBe('Juan');
    expect(getGivenName('Maria Clara de los Reyes')).toBe('Maria');
  });

  it('title-cases all-caps names and handles punctuation', () => {
    expect(getGivenName('CRUZ, ANDREA')).toBe('Andrea');
    expect(getGivenName("O'NEIL")).toBe("O'Neil");
    expect(getGivenName('MARIA-CLARA')).toBe('Maria-Clara');
  });

  it('falls back safely for empty names', () => {
    expect(getGivenName('')).toBe('Student');
    expect(getGivenName(null)).toBe('Student');
    expect(getGivenName('   ')).toBe('Student');
  });
});
