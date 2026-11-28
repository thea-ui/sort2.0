import { expect, test } from '@playwright/test';
import { seedSession } from './helpers/session';
import { mockAtlasImage, mockAtlasMap } from './helpers/atlasRoutes';

const REPORT_ID = 'd19df7d2-3152-444e-b118-07150b0d0b37';

const DISMISSED_REPORT = {
  id: REPORT_ID,
  title: 'Recyclable',
  description: '[Materials: Plastic (PET/HDPE)]',
  category: 'RECYCLABLE',
  urgency: 'MEDIUM',
  status: 'DISMISSED',
  coordinates: { lat: 14.6005, lng: 120.98521 },
  locationName: 'tech building',
  reporterId: 'student-fixture',
  reporterName: 'Fixture Student',
  reporterRole: 'student',
  pointsAwarded: 0,
  reporterRank: null,
  pointsAwardedAt: null,
  timestamp: new Date().toISOString(),
  completedAt: null,
  weightCollected: null,
  isVerified: false,
  assignedMrfId: null,
  assignedMrfName: null,
  reportType: 'WASTE',
  materials: ['pet_plastic'],
};

const OFFENSE_FIXTURE = {
  id: 'offense-fixture',
  userId: 'student-fixture',
  description: 'False report submission / Non-existent waste hazard',
  severity: 'DEDUCT',
  timestamp: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  expiresAt: null,
  reportId: REPORT_ID,
  level: 3,
  pointsDeducted: 20,
  suspensionHours: null,
};

test.describe('student report detail sanction', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('shows the offense level and consequence above the app chrome', async ({ page }) => {
    const seeded = await seedSession(page, 'STUDENT');
    test.skip(!seeded, 'no usable STUDENT test identity');

    await mockAtlasMap(page);
    await mockAtlasImage(page, false);

    await page.route('**/api/reports**', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
        return;
      }
      const userId = await page
        .evaluate(() => sessionStorage.getItem('sortv2_user_id'))
        .catch(() => null);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { ...DISMISSED_REPORT, reporterId: userId || DISMISSED_REPORT.reporterId },
        ]),
      });
    });

    await page.route('**/api/users/me/offenses**', async (route) => {
      const userId = await page
        .evaluate(() => sessionStorage.getItem('sortv2_user_id'))
        .catch(() => null);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ ...OFFENSE_FIXTURE, userId: userId || OFFENSE_FIXTURE.userId }]),
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Activity', exact: true }).first().click();

    const card = page.getByRole('button', { name: 'Open details for Recyclable' }).first();
    await expect(card).toBeVisible({ timeout: 25_000 });
    await card.click();

    const overlay = page.getByTestId('report-detail-overlay');
    const panel = page.getByTestId('report-detail-panel');
    await expect(overlay).toBeVisible();

    await expect(overlay.getByText('This report was marked as invalid')).toBeVisible();
    await expect(overlay.getByText('Offense level')).toBeVisible();
    await expect(overlay.getByText('3rd offense')).toBeVisible();
    await expect(overlay.getByText('Consequence')).toBeVisible();
    await expect(overlay.getByText('20 points deducted')).toBeVisible();

    // The portaled backdrop must paint above the sticky header.
    const overlayCoversHeader = await page.evaluate(() => {
      const el = document.elementFromPoint(window.innerWidth / 2, 18);
      return Boolean(el?.closest('[data-testid="report-detail-overlay"]'));
    });
    expect(overlayCoversHeader).toBe(true);

    // The panel must stay inside the narrow viewport in both axes.
    const box = (await panel.boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);

    await page.keyboard.press('Escape');
    await expect(overlay).toHaveCount(0);
  });

  test('offense log on Home deep-links to Activity with the report modal open', async ({ page }) => {
    const seeded = await seedSession(page, 'STUDENT');
    test.skip(!seeded, 'no usable STUDENT test identity');

    await mockAtlasMap(page);
    await mockAtlasImage(page, false);

    await page.route('**/api/reports**', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
        return;
      }
      const userId = await page
        .evaluate(() => sessionStorage.getItem('sortv2_user_id'))
        .catch(() => null);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { ...DISMISSED_REPORT, reporterId: userId || DISMISSED_REPORT.reporterId },
        ]),
      });
    });

    await page.route('**/api/users/me/offenses**', async (route) => {
      const userId = await page
        .evaluate(() => sessionStorage.getItem('sortv2_user_id'))
        .catch(() => null);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ ...OFFENSE_FIXTURE, userId: userId || OFFENSE_FIXTURE.userId }]),
      });
    });

    await page.goto('/');

    const offenseLog = page.getByRole('button', {
      name: `Open the report linked to ${OFFENSE_FIXTURE.description}`,
    });
    await expect(offenseLog).toBeVisible({ timeout: 25_000 });
    await offenseLog.click();

    await expect(page.getByRole('heading', { name: 'Activity & incident history' })).toBeVisible();
    const overlay = page.getByTestId('report-detail-overlay');
    await expect(overlay).toBeVisible();
    await expect(overlay.getByText('This report was marked as invalid')).toBeVisible();
    await expect(overlay.getByText('3rd offense')).toBeVisible();
  });
});
