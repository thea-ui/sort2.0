import { test, expect } from '@playwright/test';
import { seedSession } from './helpers/session';
import { mockAtlasImage, mockAtlasMap } from './helpers/atlasRoutes';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

test('student must pin a location before photo evidence unlocks', async ({ page }) => {
  const seeded = await seedSession(page, 'STUDENT');
  test.skip(!seeded, 'no usable STUDENT test identity');

  await page.goto('/');
  await page.getByRole('button', { name: 'Report' }).first().click();

  const submit = page.getByRole('button', { name: 'Submit Report' });
  await expect(submit).toBeDisabled();
  await expect(page.getByText('1. Pin Location')).toBeVisible();
  await expect(page.getByText(/camera unlocks after a location is set/i)).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);

  // A location is the prerequisite for photo evidence, so the photo input
  // appears only after a station is selected.
  await page.locator('button[title*="Streams"]').first().click();
  await expect(page.locator('input[type="file"]')).toHaveCount(1);
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'proof.png',
    mimeType: 'image/png',
    buffer: TINY_PNG,
  });

  await expect(page.getByText('2. Photo Evidence')).toBeVisible();
});

test('teacher cannot submit before choosing a location', async ({ page }) => {
  const seeded = await seedSession(page, 'TEACHER');
  test.skip(!seeded, 'no usable TEACHER test identity');

  await mockAtlasMap(page);
  await mockAtlasImage(page, false);

  await page.goto('/');
  await page.getByRole('button', { name: 'Report' }).first().click();
  await page.getByRole('button', { name: /Waste \/ Bin/ }).first().click();

  await expect(page.getByRole('button', { name: 'Submit Report' })).toBeDisabled();
  await expect(page.getByText(/select a bin location to enable submission/i)).toBeVisible();
});
