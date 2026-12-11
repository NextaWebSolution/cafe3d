#!/usr/bin/env node
/**
 * npm run assets
 *
 * The one script to run after dropping a real file into assets-source/.
 * It rebuilds every web-ready asset, updates src/data/assets.manifest.json and then
 * builds the site, so the scene picks up the real file with no code change.
 *
 *   npm run assets               everything, then the production build
 *   npm run assets -- --no-build skip the production build
 *   npm run assets -- frames     only one step: frames | loops | sfx | hdri | media
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { root } from './lib.mjs';

const steps = {
  hdri: 'make-hdri.mjs',
  media: 'make-media.mjs',
  frames: 'make-frames.mjs',
  loops: 'make-loops.mjs',
  sfx: 'make-sfx.mjs',
};
const args = process.argv.slice(2);
const wanted = args.filter((a) => steps[a]);
const run = wanted.length ? wanted : Object.keys(steps);
for (const name of run) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', steps[name])], { stdio: 'inherit', cwd: root });
  if (r.status !== 0) process.exit(r.status || 1);
}
if (!args.includes('--no-build')) {
  console.log('\nvite build');
  const r = spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'build'], { stdio: 'inherit', cwd: root });
  process.exit(r.status || 0);
}
