import { expect, test } from '@playwright/test';
import { seedSession } from './helpers/session';

test('warnings page is removed and dismissal uses the automatic policy', async ({ page }) => {
  const seeded = await seedSession(page, 'ADMIN');
  test.skip(!seeded, 'no usable ADMIN test identity');

  await page.goto('/');
  await expect(page.getByRole('button', { name: /Warnings & Offenses/i })).toHaveCount(0);

  await page.getByRole('button', { name: 'Verify Reports', exact: true }).first().click();
  await page.getByTitle('Inspect details & verify').first().click();

  const modal = page.getByTestId('modal-panel');
  await modal.getByRole('button', { name: /Mark Fake \/ Warning/i }).click();

  await expect(page.getByText('Report Dismissal')).toBeVisible();
  await expect(page.getByText('Offense Level (from policy)')).toBeVisible();
  await expect(page.getByText('Automatic', { exact: true })).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);

  await page.keyboard.press('Escape');
});
