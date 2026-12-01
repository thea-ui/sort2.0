import { chromium } from '@playwright/test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2304, height: 3456 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(join(here, 'poster-v8.html')).href, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(600);
await page.pdf({ path: join(here, 'SORT-Capstone-Poster-v8.pdf'), width: '24in', height: '36in', printBackground: true, preferCSSPageSize: true });
await page.screenshot({ path: join(here, 'SORT-Capstone-Poster-v8.png'), fullPage: true, scale: 'device' });
await page.screenshot({ path: join(here, 'preview-v8.png'), fullPage: true, scale: 'css' });
const info = await page.evaluate(() => {
  const footer = document.querySelector('.footer');
  const check = (sel) => { const el = document.querySelector(sel); if (!el) return null; return { client: el.clientHeight, scroll: el.scrollHeight, overflow: el.scrollHeight > el.clientHeight + 1 }; };
  return { footerBottom: Math.round(footer.getBoundingClientRect().bottom), cards: { abstract: check('.v3-abstract'), results: check('.v3-results'), intro: check('.v3-intro'), method: check('.v3-method'), conclusion: check('.v3-conclusion'), summary: check('.v3-summary'), recognition: check('.v3-recognition') } };
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
