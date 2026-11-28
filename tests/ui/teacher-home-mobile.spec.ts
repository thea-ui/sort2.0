import { test, expect } from '@playwright/test';

const teacher = {
  id: 'u-teacher-home',
  name: 'Cruz, Andrea',
  email: 'andrea.cruz@school.edu.ph',
  employeeId: 'T-HOME-TEST',
  role: 'TEACHER',
  points: 0,
  warningsCount: 0,
  certificatesEarned: [],
  classroomSection: 'Grade 8 - Makabansa',
  accountStatus: 'ACTIVE',
};

const now = Date.now();

interface ReportOptions {
  id: string;
  title: string;
  pillar: string;
  status: string;
  location: string;
  minutesAgo: number;
}

function makeReport({ id, title, pillar, status, location, minutesAgo }: ReportOptions) {
  return {
    id,
    title,
    description: `[Pillar: ${pillar}] [Observation: Reported] [Location: ${location}]`,
    status,
    urgency: 'MEDIUM',
    category: pillar === 'WASTE' ? 'RECYCLABLE' : 'GENERAL',
    coordinates: { lat: 14.6, lng: 120.98 },
    locationName: location,
    reporterId: teacher.id,
    reporterName: teacher.name,
    reporterRole: 'teacher',
    pointsAwarded: 0,
    timestamp: new Date(now - minutesAgo * 60_000).toISOString(),
    isVerified: status !== 'PENDING',
    reportType: pillar === 'WASTE' ? 'WASTE' : 'ASSET',
  };
}

const reports = [
  makeReport({ id: 't1', title: 'Overflowing recyclable bin at Canteen', pillar: 'WASTE', status: 'DISPATCHED', location: 'Canteen Annex', minutesAgo: 5 }),
  makeReport({ id: 't2', title: 'Broken armchair in Faculty Room', pillar: 'FURNITURE', status: 'RESOLVED', location: 'Faculty Room', minutesAgo: 15 }),
  makeReport({ id: 't3', title: 'Biodegradable waste at Science Lab', pillar: 'WASTE', status: 'PENDING', location: 'Science Lab 2', minutesAgo: 60 * 26 }),
  makeReport({ id: 't4', title: 'Flickering light fixture at Covered Court', pillar: 'FIXTURES', status: 'RESOLVED', location: 'Covered Court', minutesAgo: 60 * 48 }),
  makeReport({ id: 't5', title: 'Residual waste at Stockroom', pillar: 'WASTE', status: 'RESOLVED', location: 'Stockroom', minutesAgo: 60 * 72 }),
  makeReport({ id: 't6', title: 'Waste bin full near Gate 2', pillar: 'WASTE', status: 'RESOLVED', location: 'Gate 2', minutesAgo: 60 * 96 }),
  makeReport({ id: 't7', title: 'Projector not powering on', pillar: 'ELECTRONICS', status: 'DISPATCHED', location: 'Grade 8 Academic Wing', minutesAgo: 60 * 120 }),
];

const news = [
  {
    id: 'teacher-n1',
    title: 'Campus-Wide Waste Sorting Week',
    body: 'Join the sorting drive at the quadrangle. Bonus points every afternoon.',
    tag: 'EVENT',
    isPublished: true,
    createdAt: new Date(now - 2 * 3600e3).toISOString(),
  },
  {
    id: 'teacher-n2',
    title: 'New Segregation Station at the Covered Court',
    body: 'A three-stream station is now open for recyclable, residual, and special waste.',
    tag: 'NEW FACILITY',
    isPublished: true,
    createdAt: new Date(now - 2 * 24 * 3600e3).toISOString(),
  },
  {
    id: 'teacher-n3',
    title: 'Faculty reporting sync is now weekly',
    body: 'Submit infrastructure observations before Friday afternoon.',
    tag: 'FACULTY',
    isPublished: true,
    createdAt: new Date(now - 5 * 24 * 3600e3).toISOString(),
  },
];

test.use({ viewport: { width: 390, height: 844 } });

test('teacher home mirrors the student widget board with faculty content', async ({ page }) => {
  await page.addInitScript(({ user }) => {
    sessionStorage.setItem('sortv2_token', 'teacher-home-test-token');
    sessionStorage.setItem('sort_auth', 'true');
    sessionStorage.setItem('sortv2_user_id', user.id);
  }, { user: teacher });

  await page.route('**/api/**', (route) => {
    const url = route.request().url();
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

    if (url.includes('/settings/public/stream')) return route.abort();
    if (url.includes('/auth/me')) return json({ user: teacher });
    if (url.includes('/settings/public')) return json({ settings: {} });
    if (url.includes('/campus-news')) return json(news);
    if (url.includes('/users/leaderboard')) return json([teacher]);
    if (url.includes('/users/me/offenses')) return json([]);
    if (url.includes('/reports')) return json(reports);
    if (url.includes('/challenges')) return json([]);
    if (url.includes('/atlas/map')) {
      return json({ schoolId: 1, syncedAt: null, stale: true, campusImageUrl: null, buildings: [] });
    }
    if (url.includes('/users')) return json([teacher]);
    return json([]);
  });

  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: /Good (morning|afternoon|evening), Andrea/ })
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Faculty · Grade 8 - Makabansa')).toBeVisible();

  const snapshot = page.locator('section[aria-label="Your faculty snapshot"]');
  await expect(snapshot).toBeVisible();
  await expect(snapshot.getByText('7', { exact: true })).toBeVisible();
  await expect(snapshot.getByText('4', { exact: true })).toBeVisible();
  await expect(snapshot.getByText('3', { exact: true })).toBeVisible();
  await expect(snapshot.getByText('4 of 7 reports resolved')).toBeVisible();
  await expect(snapshot.getByLabel('57% of reports resolved')).toBeVisible();

  await expect(page.locator('section[aria-label^="Today\'s campus reports"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'File a report' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /view all/i })).toHaveCount(0);
  await expect(page.locator('nav[aria-label="Student shortcuts"]')).toHaveCount(0);

  const recent = page.locator('section[aria-label="Recent submissions"]');
  await expect(recent.getByRole('button', { name: /^Open / })).toHaveCount(3);
  await expect(page.getByText(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)).toHaveCount(0);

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

  const bottomNav = page.locator('[data-testid="student-bottom-nav"]');
  await expect(bottomNav).toBeVisible();
  await expect(bottomNav.getByRole('button', { name: 'Home' })).toBeVisible();
  await expect(bottomNav.getByRole('button', { name: 'Report' })).toBeVisible();
  await expect(bottomNav.getByRole('button', { name: 'Bin Map' })).toBeVisible();
  await expect(bottomNav.getByRole('button', { name: 'Activity' })).toBeVisible();
  await expect(bottomNav.getByRole('button', { name: 'Ranks' })).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 700 });
  await page.waitForTimeout(250);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
