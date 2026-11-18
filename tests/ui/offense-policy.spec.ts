import { expect, test } from '@playwright/test';
import { seedSession } from './helpers/session';

test('admin can edit the offense ladder without saving during the check', async ({ page }) => {
  const seeded = await seedSession(page, 'ADMIN');
  test.skip(!seeded, 'no usable ADMIN test identity');

  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
  await page.getByRole('button', { name: 'Points & Rewards', exact: true }).first().click();
  await page.getByRole('tab', { name: 'Offenses' }).click();

  await expect(page.getByText('Offense Policy')).toBeVisible();
  await expect(page.getByText('Current ladder')).toBeVisible();
  await expect(page.getByText('1st offense: Log only')).toBeVisible();

  await page.getByRole('button', { name: /Add tier/i }).click();
  await expect(page.getByText('4th offense', { exact: true })).toBeVisible();

  const selects = page.locator('select');
  await selects.nth(1).selectOption('SUSPENSION');
  await expect(page.locator('input[type="number"]').nth(3)).toBeEnabled();

  await page.getByRole('button', { name: /Reset defaults/i }).click();
  await expect(page.getByText('Defaults restored locally. Save to apply.')).toBeVisible();
});
