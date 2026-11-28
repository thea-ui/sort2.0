import { expect, test } from '@playwright/test';

import { attachErrorCollector } from './helpers/errors';
import { activateServiceWorker } from './helpers/pwa';

const MANIFEST_URL = '/api/settings/public/manifest.webmanifest';

const ROLE_ENTRIES = [
  {
    role: 'portal',
    path: '/',
    href: MANIFEST_URL,
    id: '/',
    startUrl: '/',
    shortName: 'SORT',
    nameSuffix: '',
  },
  {
    role: 'admin',
    path: '/admin',
    href: `${MANIFEST_URL}?role=admin`,
    id: '/admin',
    startUrl: '/admin',
    shortName: 'SORT - ADMIN',
    nameSuffix: ' - ADMIN',
  },
  {
    role: 'mrf',
    path: '/mrf',
    href: `${MANIFEST_URL}?role=mrf`,
    id: '/mrf',
    startUrl: '/mrf',
    shortName: 'SORT - MRF',
    nameSuffix: ' - MRF',
  },
] as const;

test.describe('role install identities', () => {
  for (const entry of ROLE_ENTRIES) {
    test(`${entry.role}: ${entry.path} links and serves its own manifest`, async ({ page }) => {
      const collector = attachErrorCollector(page);

      await page.goto(entry.path);
      const manifestLink = page.locator('link#sort-pwa-manifest');
      await expect(manifestLink).toHaveAttribute('href', entry.href);

      const response = await page.request.get(entry.href);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('application/manifest+json');

      const manifest = await response.json();
      expect(manifest.id).toBe(entry.id);
      expect(manifest.start_url).toBe(entry.startUrl);
      expect(manifest.short_name).toBe(entry.shortName);
      expect(manifest.scope).toBe('/');
      expect(manifest.name.endsWith(entry.nameSuffix)).toBe(true);

      await expect(
        page.locator('meta[name="apple-mobile-web-app-title"]')
      ).toHaveAttribute('content', entry.shortName);

      await activateServiceWorker(page);

      await expect(manifestLink).toHaveAttribute('href', entry.href);
      await expect(
        page.locator('meta[name="apple-mobile-web-app-title"]')
      ).toHaveAttribute('content', entry.shortName);

      collector.assertClean(`${entry.role} role manifest`);
    });
  }
});
