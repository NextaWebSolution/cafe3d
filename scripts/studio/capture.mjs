#!/usr/bin/env node
/**
 * Renders the animated stand-ins with the studio page and writes them to
 * assets-source/stills/<name>-standin.mp4. Needs the dev server (npm run dev),
 * ffmpeg, and Playwright with Chrome (npm i -D playwright), which the site build does not.
 *
 *   node scripts/studio/capture.mjs [http://localhost:5173] [s3 s4 s5]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { src } from '../lib.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const base = args.find((a) => a.startsWith('http')) || 'http://localhost:5173';
const wanted = args.filter((a) => /^s\d$/.test(a));
const JOBS = {
  s3: { name: 's3-roast', frames: 110 },
  s4: { name: 's4-espresso', frames: 130 },
  s5: { name: 's5-latte-art', frames: 110 },
};

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || 'chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
for (const [key, job] of Object.entries(JOBS)) {
  if (wanted.length && !wanted.includes(key)) continue;
  await page.goto(`${base}/scripts/studio/index.html?scene=${key}`);
  await page.waitForFunction('window.studioReady === true', null, { timeout: 120000 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `standin-${key}-`));
  for (let i = 0; i < job.frames; i++) {
    const data = await page.evaluate((t) => window.frameData(t), i / (job.frames - 1));
    fs.writeFileSync(path.join(dir, `${String(i + 1).padStart(4, '0')}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
  }
  const out = src('stills', `${job.name}-standin.mp4`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', '25', '-i', path.join(dir, '%04d.jpg'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-pix_fmt', 'yuv420p', out], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(1);
  fs.copyFileSync(path.join(dir, `${String(job.frames).padStart(4, '0')}.jpg`), src('stills', `${job.name}-standin-last.jpg`));
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`${job.name}-standin.mp4: ${job.frames} frames`);
}
await browser.close();
