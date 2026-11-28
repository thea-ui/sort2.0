import { describe, expect, it } from 'vitest';

import {
  PWA_APP_LABELS,
  PWA_MANIFEST_URL,
  normalizePwaPath,
  pwaAppLabel,
  pwaManifestHref,
  resolvePwaAppRole,
} from '../appRole';

describe('resolvePwaAppRole', () => {
  it('maps the staff portal paths to their install identities', () => {
    expect(resolvePwaAppRole('/')).toBe('portal');
    expect(resolvePwaAppRole('/admin')).toBe('admin');
    expect(resolvePwaAppRole('/mrf')).toBe('mrf');
  });

  it('normalizes case and trailing slashes', () => {
    expect(resolvePwaAppRole('/ADMIN/')).toBe('admin');
    expect(resolvePwaAppRole('/Mrf//')).toBe('mrf');
    expect(resolvePwaAppRole('///')).toBe('portal');
  });

  it('treats every non-portal path as the shared student/teacher app', () => {
    expect(resolvePwaAppRole('/reports/print')).toBe('portal');
    expect(resolvePwaAppRole('/admin/reports')).toBe('portal');
    expect(resolvePwaAppRole('/landing')).toBe('portal');
  });
});

describe('pwaManifestHref', () => {
  it('keeps the portal manifest URL backward compatible', () => {
    expect(pwaManifestHref('portal')).toBe(PWA_MANIFEST_URL);
  });

  it('adds the role query for staff installs', () => {
    expect(pwaManifestHref('admin')).toBe(`${PWA_MANIFEST_URL}?role=admin`);
    expect(pwaManifestHref('mrf')).toBe(`${PWA_MANIFEST_URL}?role=mrf`);
  });
});

describe('pwaAppLabel', () => {
  it('uses distinct launcher labels per role', () => {
    expect(pwaAppLabel('portal')).toBe('SORT');
    expect(pwaAppLabel('admin')).toBe('SORT - ADMIN');
    expect(pwaAppLabel('mrf')).toBe('SORT - MRF');
  });

  it('keeps every label within the manifest short_name limit', () => {
    for (const label of Object.values(PWA_APP_LABELS)) {
      expect(label.length).toBeLessThanOrEqual(12);
    }
  });
});

describe('normalizePwaPath', () => {
  it('returns a slash for the root path', () => {
    expect(normalizePwaPath('')).toBe('/');
    expect(normalizePwaPath('/')).toBe('/');
    expect(normalizePwaPath('///')).toBe('/');
  });
});
