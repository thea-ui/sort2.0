import { chromium } from '@playwright/test';
import pptxgen from 'pptxgenjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdir, rm } from 'node:fs/promises';
import { POSTER_W_IN, POSTER_H_IN, PX_PER_IN, extractAndHideText, addTextBlocks } from './lib/poster-pptx.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const inputHtml = process.env.POSTER_HTML || 'poster.html';
const posterPrefix = process.env.POSTER_PREFIX || 'SORT-Capstone-Poster';
const posterUrl = pathToFileURL(join(here, inputHtml)).href;
const tmpDir = join(here, '.layers-tmp');
const outPath = join(here, `${posterPrefix}-Canva-Layers.pptx`);

const SHADOW_MARGIN_PX = 96;
const VIEWPORT_PAD_PX = 200;

const showcaseLayers = process.env.SHOWCASE_MODE === 'two'
  ? [
      { sel: '.gallery .shot:nth-of-type(1)', name: 'showcase-bin-map' },
      { sel: '.gallery .shot:nth-of-type(2)', name: 'showcase-recognition' },
    ]
  : [
      { sel: '.gallery .shot:nth-of-type(1)', name: 'showcase-bin-map' },
      { sel: '.gallery .shot:nth-of-type(2)', name: 'showcase-recovery' },
      { sel: '.gallery .shot:nth-of-type(3)', name: 'showcase-recognition' },
    ];

const LAYERS = [
  { sel: '.hero-inner', name: 'hero' },
  { sel: '.module-strip', name: 'module-strip' },
  { sel: '.card.abstract', name: 'card-abstract' },
  { sel: '.card.intro', name: 'card-intro' },
  { sel: '.card.method', name: 'card-method' },
  { sel: '.card.results', name: 'card-results' },
  { sel: '.stats', name: 'stats-strip' },
  ...showcaseLayers,
  { sel: '.card.conclusion', name: 'card-conclusion' },
  { sel: '.footer', name: 'footer' },
];

const selectors = LAYERS.map((l) => l.sel);

await rm(tmpDir, { recursive: true, force: true });
await mkdir(tmpDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: {
    width: POSTER_W_IN * PX_PER_IN + VIEWPORT_PAD_PX * 2,
    height: POSTER_H_IN * PX_PER_IN + VIEWPORT_PAD_PX * 2,
  },
  deviceScaleFactor: 2,
});

await page.goto(posterUrl, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);

const { blocks, sheet } = await extractAndHideText(page);

const rects = await page.evaluate((sels) => {
  return sels.map((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
}, selectors);

const setVisibility = async (visibleIndex) => {
  await page.evaluate(
    ({ sels, vis }) => {
      sels.forEach((sel, i) => {
        const el = document.querySelector(sel);
        if (el) el.style.setProperty('visibility', i === vis ? 'visible' : 'hidden', 'important');
      });
    },
    { sels: selectors, vis: visibleIndex },
  );
};

const toInches = (px) => +(px / PX_PER_IN).toFixed(4);

const clampClip = (x, y, w, h) => {
  const left = Math.max(sheet.x, x);
  const top = Math.max(sheet.y, y);
  const right = Math.min(sheet.x + sheet.width, x + w);
  const bottom = Math.min(sheet.y + sheet.height, y + h);
  return { x: left, y: top, width: right - left, height: bottom - top };
};

const images = [];

await setVisibility(-1);
await page.screenshot({
  path: join(tmpDir, '00-base.png'),
  clip: { x: sheet.x, y: sheet.y, width: sheet.width, height: sheet.height },
});

for (let i = 0; i < LAYERS.length; i++) {
  const rect = rects[i];
  if (!rect) continue;
  const clip = clampClip(
    rect.x - SHADOW_MARGIN_PX,
    rect.y - SHADOW_MARGIN_PX,
    rect.w + SHADOW_MARGIN_PX * 2,
    rect.h + SHADOW_MARGIN_PX * 2,
  );
  const fileName = `${String(i + 1).padStart(2, '0')}-${LAYERS[i].name}.png`;

  await setVisibility(i);
  await page.screenshot({ path: join(tmpDir, fileName), clip });

  images.push({
    name: LAYERS[i].name,
    path: join(tmpDir, fileName),
    x: toInches(clip.x - sheet.x),
    y: toInches(clip.y - sheet.y),
    w: toInches(clip.width),
    h: toInches(clip.height),
  });
}

await browser.close();

const pptx = new pptxgen();
pptx.defineLayout({ name: 'POSTER', width: POSTER_W_IN, height: POSTER_H_IN });
pptx.layout = 'POSTER';
pptx.title = 'S.O.R.T. Capstone Poster — Layered';
pptx.author = 'S.O.R.T. Capstone Team';

const slide = pptx.addSlide();
slide.background = { color: 'F9F3F0' };
slide.addImage({
  path: join(tmpDir, '00-base.png'),
  x: 0,
  y: 0,
  w: POSTER_W_IN,
  h: POSTER_H_IN,
  objectName: 'poster-base',
});

for (const image of images) {
  slide.addImage({
    path: image.path,
    x: image.x,
    y: image.y,
    w: image.w,
    h: image.h,
    objectName: image.name,
  });
}

const added = addTextBlocks(slide, blocks);

await pptx.writeFile({ fileName: outPath });
await rm(tmpDir, { recursive: true, force: true });

console.log(
  JSON.stringify(
    {
      output: outPath,
      slideInches: `${POSTER_W_IN}x${POSTER_H_IN}`,
      imageLayers: ['poster-base', ...images.map((i) => i.name)],
      editableTextBlocks: added,
    },
    null,
    2,
  ),
);
