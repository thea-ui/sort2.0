import { chromium } from '@playwright/test';
import pptxgen from 'pptxgenjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { rm } from 'node:fs/promises';
import { POSTER_W_IN, POSTER_H_IN, extractAndHideText, addTextBlocks } from './lib/poster-pptx.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const inputHtml = process.env.POSTER_HTML || 'poster.html';
const posterPrefix = process.env.POSTER_PREFIX || 'SORT-Capstone-Poster';
const posterUrl = pathToFileURL(join(here, inputHtml)).href;
const bgPath = join(here, '.poster-bg.tmp.png');
const outPath = join(here, `${posterPrefix}-Canva.pptx`);

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: POSTER_W_IN * 96, height: POSTER_H_IN * 96 },
  deviceScaleFactor: 2,
});

await page.goto(posterUrl, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);

const { blocks, sheet } = await extractAndHideText(page);

await page.locator('.sheet').screenshot({ path: bgPath });
await browser.close();

const pptx = new pptxgen();
pptx.defineLayout({ name: 'POSTER', width: POSTER_W_IN, height: POSTER_H_IN });
pptx.layout = 'POSTER';
pptx.title = 'S.O.R.T. Capstone Poster';
pptx.author = 'S.O.R.T. Capstone Team';

const slide = pptx.addSlide();
slide.background = { color: 'F9F3F0' };
slide.addImage({ path: bgPath, x: 0, y: 0, w: POSTER_W_IN, h: POSTER_H_IN, objectName: 'poster-background' });

const added = addTextBlocks(slide, blocks);

await pptx.writeFile({ fileName: outPath });
await rm(bgPath, { force: true });

console.log(
  JSON.stringify(
    {
      output: outPath,
      slideInches: `${POSTER_W_IN}x${POSTER_H_IN}`,
      sheetPx: { width: sheet.width, height: sheet.height },
      editableTextBlocks: added,
    },
    null,
    2,
  ),
);
