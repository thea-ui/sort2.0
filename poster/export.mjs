import { chromium } from '@playwright/test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const posterUrl = pathToFileURL(join(here, 'poster.html')).href;

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 2304, height: 3456 },
  deviceScaleFactor: 2,
});

await page.goto(posterUrl, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(600);

await page.screenshot({
  path: join(here, 'SORT-Capstone-Poster.png'),
  fullPage: true,
  scale: 'device',
});

await page.pdf({
  path: join(here, 'SORT-Capstone-Poster.pdf'),
  width: '24in',
  height: '36in',
  printBackground: true,
  preferCSSPageSize: true,
});

await page.screenshot({
  path: join(here, 'preview.png'),
  fullPage: true,
  scale: 'css',
});

const overflow = await page.evaluate(() => {
  const sheet = document.querySelector('.sheet');
  const footer = document.querySelector('.footer');
  const last = footer.getBoundingClientRect();
  const check = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    return { client: el.clientHeight, scroll: el.scrollHeight, overflow: el.scrollHeight > el.clientHeight + 1 };
  };
  return {
    sheet: { width: sheet.scrollWidth, height: sheet.scrollHeight },
    footerBottom: Math.round(last.bottom),
    viewport: { width: window.innerWidth, height: window.innerHeight },
    cards: {
      abstract: check('.abstract'),
      intro: check('.intro'),
      method: check('.method'),
      results: check('.results'),
      ledger: check('.ledger'),
      recog: check('.recog'),
      conclusion: check('.conclusion'),
    },
  };
});

console.log(JSON.stringify(overflow, null, 2));
await browser.close();
