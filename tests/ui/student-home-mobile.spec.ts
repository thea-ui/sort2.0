import { test, expect } from '@playwright/test';

const student = {
  id: 'u-home-test',
  name: 'Marielle Santillan',
  email: 'marielle.santillan@school.edu.ph',
  employeeId: 'S-HOME-TEST',
  role: 'STUDENT',
  points: 342,
  warningsCount: 0,
  certificatesEarned: [],
  classroomSection: 'Grade 9 - Rizal',
  gradeLevel: 'Grade 9',
  sectionName: 'Rizal',
  accountStatus: 'ACTIVE',
};

const users = [
  { ...student, id: 'u-rank-1', name: 'Joaquin Villamor', points: 512 },
  student,
];

const now = Date.now();
const reports = [
  {
    id: 'home-r1',
    title: 'Recyclables overflowing at Canteen Annex',
    description: 'PET bottles piled up',
    status: 'DISPATCHED',
    urgency: 'HIGH',
    category: 'RECYCLABLE',
    coordinates: { lat: 14.6, lng: 120.98 },
    locationName: 'Canteen Annex',
    reporterId: student.id,
    reporterName: student.name,
    reporterRole: 'student',
    pointsAwarded: 0,
    timestamp: new Date(now - 3 * 3600e3).toISOString(),
    isVerified: true,
    reportType: 'WASTE',
  },
  {
    id: 'home-r2',
    title: 'Biodegradable bin near Science Lab',
    description: 'Full bin',
    status: 'RESOLVED',
    urgency: 'MEDIUM',
    category: 'BIODEGRADABLE',
    coordinates: { lat: 14.6, lng: 120.98 },
    locationName: 'Science Lab 2',
    reporterId: student.id,
    reporterName: student.name,
    reporterRole: 'student',
    pointsAwarded: 12,
    timestamp: new Date(now - 26 * 3600e3).toISOString(),
    isVerified: true,
    reportType: 'WASTE',
  },
  {
    id: 'home-r3',
    title: 'Non-biodegradable waste at Gym entrance',
    description: 'Wrappers scattered',
    status: 'PENDING',
    urgency: 'LOW',
    category: 'NON_BIODEGRADABLE',
    coordinates: { lat: 14.6, lng: 120.98 },
    locationName: 'Gymnasium Entrance',
    reporterId: student.id,
    reporterName: student.name,
    reporterRole: 'student',
    pointsAwarded: 0,
    timestamp: new Date(now - 2 * 24 * 3600e3).toISOString(),
    isVerified: false,
    reportType: 'WASTE',
  },
];

const news = [
  {
    id: 'home-n1',
    title: 'Campus-wide Waste Sorting Week kicks off Monday',
    body: 'Drop by the quadrangle for live sorting demos and bonus eco-points.',
    tag: 'EVENT',
    isPublished: true,
    createdAt: new Date(now - 2 * 3600e3).toISOString(),
  },
  {
    id: 'home-n2',
    title: 'New segregation station at the covered court',
    body: 'A three-stream station for recyclable, residual, and special waste.',
    tag: 'NEW FACILITY',
    isPublished: true,
    createdAt: new Date(now - 2 * 24 * 3600e3).toISOString(),
  },
  {
    id: 'home-n3',
    title: 'PET bottle drive reaches 1,200 kg',
    body: 'Recovered bottles now count toward the quarterly certificate threshold.',
    tag: 'MILESTONE',
    isPublished: true,
    createdAt: new Date(now - 8 * 24 * 3600e3).toISOString(),
  },
];

test.use({ viewport: { width: 390, height: 844 } });

test('student home renders app-style widgets without overflow or raw timestamps', async ({ page }) => {
  await page.addInitScript(({ user }) => {
    sessionStorage.setItem('sortv2_token', 'student-home-test-token');
    sessionStorage.setItem('sort_auth', 'true');
    sessionStorage.setItem('sortv2_user_id', user.id);
  }, { user: student });

  await page.route('**/api/**', (route) => {
    const url = route.request().url();
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

    if (url.includes('/settings/public/stream')) return route.abort();
    if (url.includes('/auth/me')) return json({ user: student });
    if (url.includes('/settings/public')) return json({ settings: {} });
    if (url.includes('/campus-news')) return json(news);
    if (url.includes('/users/leaderboard')) return json(users);
    if (url.includes('/users/me/offenses')) return json([]);
    if (url.includes('/reports')) return json(reports);
    if (url.includes('/challenges')) return json([]);
    if (url.includes('/atlas/map')) {
      return json({ schoolId: 1, syncedAt: null, stale: true, campusImageUrl: null, buildings: [] });
    }
    if (url.includes('/users')) return json(users);
    return json([]);
  });

  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: /Good (morning|afternoon|evening), Marielle/ })
  ).toBeVisible({ timeout: 20_000 });

  const snapshot = page.locator('section[aria-label="Your eco snapshot"]');
  await expect(snapshot).toBeVisible();
  await expect(snapshot.getByText('342', { exact: true })).toBeVisible();
  await expect(snapshot.getByText('#2', { exact: true })).toBeVisible();

  await expect(page.locator('section[aria-label^="Today\'s campus reports"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'File a report' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /view all/i })).toHaveCount(0);
  await expect(page.locator('nav[aria-label="Student shortcuts"]')).toHaveCount(0);

  const recent = page.locator('section[aria-label="Recent activity"]');
  await expect(recent.getByRole('button', { name: /^Open / })).toHaveCount(3);
  await expect(page.getByText(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)).toHaveCount(0);
  await expect(page.locator('section[aria-label="Campus news"]')).toBeVisible();

  const newsCards = page.locator('section[aria-label="Campus news"] article');
  await expect(newsCards).toHaveCount(3);
  const cardBoxes = await newsCards.evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top };
    })
  );
  for (let index = 1; index < cardBoxes.length; index += 1) {
    expect(Math.abs(cardBoxes[index].top - cardBoxes[0].top)).toBeLessThan(2);
    expect(cardBoxes[index].left).toBeGreaterThanOrEqual(cardBoxes[index - 1].right - 1);
  }

  const carousel = page.locator('[aria-roledescription="carousel"]');
  await page.getByRole('button', { name: 'Pause campus news carousel' }).click();
  await carousel.evaluate((element) => element.scrollTo({ left: 0, behavior: 'auto' }));
  await page.getByRole('button', { name: 'Play campus news carousel' }).click();
  const initialScroll = await carousel.evaluate((element) => element.scrollLeft);
  await page.waitForTimeout(5500);
  const advancedScroll = await carousel.evaluate((element) => element.scrollLeft);
  expect(advancedScroll).toBeGreaterThan(initialScroll);

  await page.setViewportSize({ width: 320, height: 700 });
  await page.waitForTimeout(250);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
