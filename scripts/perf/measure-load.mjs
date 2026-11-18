import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);

function argValues(name) {
  const values = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === name && args[i + 1]) values.push(args[i + 1]);
    else if (args[i].startsWith(`${name}=`)) values.push(args[i].slice(name.length + 1));
  }
  return values;
}

function argValue(name, fallback) {
  return argValues(name).at(-1) ?? fallback;
}

const urls = argValues('--url');
if (urls.length === 0) {
  console.error('Usage: node scripts/perf/measure-load.mjs --url <url> [--url <url>] [--label <name>] [--runs 2] [--gate] [--repeat]');
  process.exit(1);
}

const label = argValue('--label', 'load');
const runs = Math.max(1, Number(argValue('--runs', '2')) || 2);
const gate = args.includes('--gate');
const measureRepeat = args.includes('--repeat');
const timeoutMs = 120_000;
const throttle = {
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};

const budgets = {
  coldMs: 3500,
  coldBytes: 700 * 1024,
  coldRequests: 25,
  lcpMs: 2500,
  repeatMs: 1500,
  errors: 0,
  failed: 0,
};

const outDir = path.resolve('test-results', 'perf');
mkdirSync(outDir, { recursive: true });

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  return sorted[Math.floor(sorted.length / 2)];
}

function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

async function applyThrottle(context, page, { disableCache = true } = {}) {
  const client = await context.newCDPSession(page);
  await client.send('Network.enable');
  await client.send('Network.setCacheDisabled', { cacheDisabled: disableCache });
  await client.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: throttle.latency,
    downloadThroughput: throttle.downloadThroughput,
    uploadThroughput: throttle.uploadThroughput,
    connectionType: 'cellular3g',
  });
}

function isAsset(url, extension) {
  return new RegExp(`/assets/[^/]+\\.${extension}(?:\\?|$)`).test(url);
}

async function measureOnce(browser, url, { repeat = false } = {}) {
  const context = await browser.newContext({
    serviceWorkers: repeat ? 'allow' : 'block',
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const responses = [];
  const responseSizes = [];

  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    failedRequests.push(`${request.method()} ${request.url()} ${request.failure()?.errorText ?? ''}`.trim());
  });
  page.on('response', (response) => {
    const contentType = response.headers()['content-type'] ?? '';
    if (contentType.includes('text/event-stream')) return;
    responses.push(response);
    const sizePromise = Promise.race([
      response.request().sizes(),
      new Promise((resolve) => setTimeout(() => resolve({ responseBodySize: 0, responseHeadersSize: 0 }), 2000)),
    ]);
    responseSizes.push(
      sizePromise.then((sizes) => ({
        url: response.url(),
        status: response.status(),
        body: sizes.responseBodySize,
        headers: sizes.responseHeadersSize,
      })).catch(() => ({ url: response.url(), status: response.status(), body: 0, headers: 0 }))
    );
  });

  await page.addInitScript(() => {
    window.__sortLcp = 0;
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.__sortLcp = entry.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {
      window.__sortLcp = 0;
    }
  });

  await applyThrottle(context, page, { disableCache: !repeat });

  if (repeat) {
    await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((resolve) => setTimeout(resolve, 8000)),
        ]);
      }
    });
    await page.waitForTimeout(3000);
  }

  const startedAt = Date.now();
  const response = await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
  const loadMs = Date.now() - startedAt;
  await page.waitForTimeout(1200);

  const metrics = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      dclMs: nav ? nav.domContentLoadedEventEnd : 0,
      loadEventMs: nav ? nav.loadEventEnd : 0,
      lcpMs: window.__sortLcp || 0,
    };
  });

  const sizes = await Promise.all(responseSizes);
  const requests = sizes.filter((entry) => entry.status > 0);
  const transferBytes = requests.reduce((total, entry) => total + entry.body, 0);
  const failed = failedRequests.length + requests.filter((entry) => entry.status >= 400).length;

  const headerTargets = {
    document: response?.url() ?? url,
    entryJs: sizes.find((entry) => isAsset(entry.url, 'js'))?.url,
    entryCss: sizes.find((entry) => isAsset(entry.url, 'css'))?.url,
    api: sizes.find((entry) => entry.url.includes('/api/users'))?.url,
  };

  const headers = {};
  for (const [name, target] of Object.entries(headerTargets)) {
    if (!target) continue;
    const matched = responses.find((item) => item.url() === target);
    if (!matched) continue;
    const all = await matched.allHeaders();
    headers[name] = {
      status: matched.status(),
      contentType: all['content-type'] ?? '',
      contentEncoding: all['content-encoding'] ?? '',
      cacheControl: all['cache-control'] ?? '',
      vary: all['vary'] ?? '',
    };
  }

  await context.close();

  return {
    url,
    mode: repeat ? 'repeat' : 'cold',
    loadMs,
    dclMs: round(metrics.dclMs),
    loadEventMs: round(metrics.loadEventMs),
    lcpMs: round(metrics.lcpMs),
    requests: requests.length,
    transferBytes,
    transferKb: round(transferBytes / 1024, 1),
    consoleErrors,
    pageErrors,
    failedRequests,
    failed,
    headers,
  };
}

async function measureTarget(browser, url) {
  const coldRuns = [];
  for (let index = 0; index < runs; index += 1) {
    coldRuns.push(await measureOnce(browser, url));
    console.log(`  ${url} cold run ${index + 1}/${runs}: ${coldRuns.at(-1).loadMs} ms, ${coldRuns.at(-1).transferKb} KB, ${coldRuns.at(-1).requests} req`);
  }

  const summary = {
    url,
    cold: {
      loadMs: median(coldRuns.map((run) => run.loadMs)),
      lcpMs: median(coldRuns.map((run) => run.lcpMs)),
      requests: median(coldRuns.map((run) => run.requests)),
      transferBytes: median(coldRuns.map((run) => run.transferBytes)),
      consoleErrors: coldRuns.reduce((total, run) => total + run.consoleErrors.length, 0),
      pageErrors: coldRuns.reduce((total, run) => total + run.pageErrors.length, 0),
      failed: coldRuns.reduce((total, run) => total + run.failed, 0),
      headers: coldRuns.at(-1).headers,
    },
    runs: coldRuns,
  };

  if (measureRepeat) {
    summary.repeat = await measureOnce(browser, url, { repeat: true });
    console.log(`  ${url} repeat: ${summary.repeat.loadMs} ms, ${summary.repeat.transferKb} KB, ${summary.repeat.requests} req`);
  }

  return summary;
}

function gateFailures(summary) {
  const failures = [];
  if (summary.cold.loadMs > budgets.coldMs) failures.push(`cold load ${summary.cold.loadMs} ms > ${budgets.coldMs} ms`);
  if (summary.cold.transferBytes > budgets.coldBytes) failures.push(`cold transfer ${round(summary.cold.transferBytes / 1024, 1)} KB > ${budgets.coldBytes / 1024} KB`);
  if (summary.cold.requests > budgets.coldRequests) failures.push(`cold requests ${summary.cold.requests} > ${budgets.coldRequests}`);
  if (summary.cold.lcpMs > budgets.lcpMs) failures.push(`LCP ${summary.cold.lcpMs} ms > ${budgets.lcpMs} ms`);
  if (summary.cold.consoleErrors > budgets.errors) failures.push(`console errors ${summary.cold.consoleErrors}`);
  if (summary.cold.pageErrors > budgets.errors) failures.push(`page errors ${summary.cold.pageErrors}`);
  if (summary.cold.failed > budgets.failed) failures.push(`failed requests ${summary.cold.failed}`);
  if (summary.repeat && summary.repeat.loadMs > budgets.repeatMs) failures.push(`repeat load ${summary.repeat.loadMs} ms > ${budgets.repeatMs} ms`);
  return failures;
}

const browser = await chromium.launch({ headless: true });
const summaries = [];

try {
  for (const url of urls) {
    console.log(`Measuring ${url} (${runs} cold run${runs === 1 ? '' : 's'})`);
    summaries.push(await measureTarget(browser, url));
  }
} finally {
  await browser.close();
}

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const outputPath = path.join(outDir, `${label}-${timestamp}.json`);
writeFileSync(outputPath, `${JSON.stringify({ label, generatedAt: new Date().toISOString(), throttle, budgets, summaries }, null, 2)}\n`);

console.log('');
console.log('Target | Cold ms | LCP ms | Requests | Transfer KB | Console | Page | Failed');
for (const summary of summaries) {
  const { cold } = summary;
  console.log(`${summary.url} | ${cold.loadMs} | ${cold.lcpMs} | ${cold.requests} | ${round(cold.transferBytes / 1024, 1)} | ${cold.consoleErrors} | ${cold.pageErrors} | ${cold.failed}`);
  if (summary.repeat) {
    console.log(`  repeat: ${summary.repeat.loadMs} ms | ${summary.repeat.requests} req | ${summary.repeat.transferKb} KB`);
  }
}
console.log(`Evidence: ${outputPath}`);

if (gate) {
  const failures = summaries.flatMap((summary) => gateFailures(summary).map((failure) => `${summary.url}: ${failure}`));
  if (failures.length > 0) {
    console.error('');
    for (const failure of failures) console.error(`GATE FAIL: ${failure}`);
    process.exit(1);
  }
  console.log('GATE PASS');
}
