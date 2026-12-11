#!/usr/bin/env node
/**
 * make-posters: still posters for the real-time 3D scenes, and the Open Graph image.
 *
 * The still presentation (reduced motion, no WebGL, slow device) shows one poster per
 * scene. Film scenes use the first frame of their sequence. The 3D scenes S1, S2, S6
 * and S9 are captured here from the built site, so they always match the live scene.
 *
 * Needs a built site being served, ffmpeg is not required, and Playwright with Chrome:
 *   npm i -D playwright
 *   npm run build && npx vite preview --port 4173 &
 *   node scripts/make-posters.mjs http://localhost:4173/
 * Outputs are written to public/, so run "npm run build" once more afterwards.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import sharp from 'sharp';
import { mb, pub, readManifest, stamp, writeManifest } from './lib.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const base = (process.argv.slice(2).find((a) => a.startsWith('http')) || 'http://localhost:4173/').replace(/\/?$/, '/');
const settle = Number(process.env.POSTER_WAIT || 5000);

// Scene, section id, progress through the section.
const SHOTS = [
  ['s1', 's1', 0.66],
  ['s2', 's2', 0.7],
  ['s6', 's6', 0.085],
  ['s9', 's9', 0.12],
];
const SETS = [
  { key: 'desktop', suffix: '', viewport: { width: 1600, height: 900 }, scale: 1, out: [1600, 900] },
  { key: 'mobile', suffix: '-m', viewport: { width: 400, height: 500 }, scale: 2, out: [800, 1000] },
];

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || 'chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
const manifest = readManifest();
manifest.posters = manifest.posters || {};
fs.mkdirSync(pub('posters'), { recursive: true });
console.log('make-posters');

const scrollTo = (page, id, progress) =>
  page.evaluate(
    ([sid, p]) => {
      const el = document.getElementById(sid);
      window.scrollTo(0, Math.round(el.offsetTop + el.offsetHeight * p));
    },
    [id, progress]
  );

for (const set of SETS) {
  const context = await browser.newContext({ viewport: set.viewport, deviceScaleFactor: set.scale, isMobile: set.key === 'mobile', hasTouch: set.key === 'mobile' });
  const page = await context.newPage();
  await page.goto(`${base}?gl=force&labels=0&shot=1`, { waitUntil: 'load' });
  await page.waitForTimeout(settle);
  for (const [scene, id, progress] of SHOTS) {
    await scrollTo(page, id, progress);
    await page.waitForTimeout(settle);
    const png = await page.screenshot({ type: 'png' });
    const file = `posters/${scene}${set.suffix}.webp`;
    const info = await sharp(png).resize(set.out[0], set.out[1], { fit: 'cover' }).webp({ quality: 78 }).toFile(pub(file));
    manifest.posters[scene] = { ...(manifest.posters[scene] || {}), [set.key]: file };
    console.log(`- ${file}: ${mb(info.size)}`);
  }
  await context.close();
}
for (const scene of Object.keys(manifest.posters)) manifest.posters[scene].v = stamp(Date.now(), scene);

// Open Graph image: the hero frame of S4 with its headline, 1200 x 630.
{
  const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(`${base}?gl=force&labels=0`, { waitUntil: 'load' });
  await page.waitForTimeout(settle);
  await scrollTo(page, 's4', 0.5);
  await page.waitForTimeout(settle);
  const png = await page.screenshot({ type: 'png' });
  const info = await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toFile(pub('og.jpg'));
  console.log(`- og.jpg: ${mb(info.size)}`);
  await context.close();
}
await browser.close();
writeManifest(manifest);
console.log('Run "npm run build" to copy the posters into dist/.');
