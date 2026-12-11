#!/usr/bin/env node
/**
 * make-media: product visuals, optional models, the logo, the map image and the icon set.
 *
 *   assets-source/products/<slug>.png        -> public/img/products/<slug>.webp and <slug>-m.webp
 *   assets-source/models/product-<slug>.glb  -> public/models/ and public/models/mobile/   (glTF Transform, Meshopt, WebP)
 *   assets-source/models/bean.glb, cup.glb   -> same
 *   assets-source/logo.svg                   -> public/img/logo.svg
 *   assets-source/map.png                    -> public/img/map.webp
 * It also writes the favicon set and site.webmanifest.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { exists, fileStamp, mb, pub, readManifest, root, src, stamp, writeManifest } from './lib.mjs';

const GLTF_TRANSFORM = '@gltf-transform/cli@4.5.1';
const menu = JSON.parse(fs.readFileSync(path.join(root, 'src/data/menu.json'), 'utf8'));
const site = JSON.parse(fs.readFileSync(path.join(root, 'src/data/site.json'), 'utf8'));
const manifest = readManifest();
console.log('make-media');

/** Meshopt geometry compression, WebP textures, 2048 px at most (1024 px in the mobile set). */
function optimiseModel(input, name) {
  const out = {};
  for (const [set, size, dir] of [['desktop', 2048, pub('models')], ['mobile', 1024, pub('models', 'mobile')]]) {
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, name);
    const r = spawnSync('npx', ['--yes', GLTF_TRANSFORM, 'optimize', input, target, '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', String(size)], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`glTF Transform failed for ${name}:\n${r.stderr}`);
    out[set] = { file: path.relative(pub(), target).split(path.sep).join('/'), bytes: fs.statSync(target).size };
    console.log(`- model ${name} ${set}: ${mb(out[set].bytes)}${out[set].bytes > 1_500_000 ? '  OVER the 1.5 MB limit' : ''}`);
  }
  return out;
}

// Products: a GLB wins, then a cut-out photo, otherwise the scene uses its code-built stand-in.
// Start clean, so a source file that was removed leaves nothing stale behind.
manifest.products = {};
fs.rmSync(pub('img', 'products'), { recursive: true, force: true });
fs.rmSync(pub('models'), { recursive: true, force: true });
fs.mkdirSync(pub('img', 'products'), { recursive: true });
fs.mkdirSync(pub('models'), { recursive: true });
for (const item of menu.items) {
  const glb = src('models', `product-${item.id}.glb`);
  const png = ['png', 'webp'].map((ext) => src('products', `${item.id}.${ext}`)).find(exists);
  if (exists(glb)) {
    const m = optimiseModel(glb, `product-${item.id}.glb`);
    manifest.products[item.id] = { type: 'glb', file: m.desktop.file, mobile: m.mobile.file, v: stamp(fileStamp(glb)) };
  } else if (png) {
    const meta = await sharp(png).metadata();
    await sharp(png).resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, alphaQuality: 90 }).toFile(pub('img', 'products', `${item.id}.webp`));
    await sharp(png).resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78, alphaQuality: 88 }).toFile(pub('img', 'products', `${item.id}-m.webp`));
    manifest.products[item.id] = { type: 'image', file: `img/products/${item.id}.webp`, mobile: `img/products/${item.id}-m.webp`, aspect: +(meta.width / meta.height).toFixed(4), v: stamp(fileStamp(png)) };
    console.log(`- product ${item.id}: cut-out photo`);
  }
}
const standins = menu.items.filter((i) => !manifest.products[i.id]).length;
if (standins) console.log(`- ${standins} of ${menu.items.length} products use the code-built stand-in`);

manifest.models = {};
for (const name of ['bean', 'cup']) {
  const glb = src('models', `${name}.glb`);
  if (exists(glb)) {
    const m = optimiseModel(glb, `${name}.glb`);
    manifest.models[name] = { file: m.desktop.file, mobile: m.mobile.file, v: stamp(fileStamp(glb)) };
  }
}

// Logo
const logo = src('logo.svg');
if (exists(logo)) {
  fs.mkdirSync(pub('img'), { recursive: true });
  fs.copyFileSync(logo, pub('img', 'logo.svg'));
  manifest.logo = { file: 'img/logo.svg', v: stamp(fileStamp(logo)) };
  console.log('- logo.svg copied');
} else {
  manifest.logo = null;
  fs.rmSync(pub('img', 'logo.svg'), { force: true });
  console.log('- logo.svg missing: the brand name is set as a wordmark');
}

// Static map image
const map = ['png', 'jpg', 'jpeg', 'webp'].map((ext) => src(`map.${ext}`)).find(exists);
if (map) {
  const info = await sharp(map).resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 78 }).toFile(pub('img', 'map.webp'));
  manifest.map = { file: 'img/map.webp', w: info.width, h: info.height };
  console.log('- map image built');
} else {
  manifest.map = null;
  fs.rmSync(pub('img', 'map.webp'), { force: true });
  console.log('- map image missing: a labelled card stands in');
}

// Icon set. From logo.svg when it exists, otherwise a neutral bean mark in the palette.
const mark = exists(logo)
  ? fs.readFileSync(logo)
  : Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#0b0908"/>` +
        `<ellipse cx="32" cy="32" rx="15" ry="21" transform="rotate(28 32 32)" fill="none" stroke="#d8b98a" stroke-width="3"/>` +
        `<path d="M24.5 49.5C34 42 28 24 39.5 14.5" fill="none" stroke="#d8b98a" stroke-width="3" stroke-linecap="round"/></svg>`
    );
if (!exists(logo)) fs.writeFileSync(pub('favicon.svg'), mark);
else fs.copyFileSync(logo, pub('favicon.svg'));
const flat = (size) => sharp(mark, { density: 300 }).resize(size, size, { fit: 'contain', background: '#0b0908' }).flatten({ background: '#0b0908' }).png();
await flat(32).toFile(pub('favicon-32.png'));
await flat(180).toFile(pub('apple-touch-icon.png'));
await flat(192).toFile(pub('icon-192.png'));
await flat(512).toFile(pub('icon-512.png'));
fs.writeFileSync(
  pub('site.webmanifest'),
  JSON.stringify(
    {
      name: site.name,
      short_name: site.name,
      description: site.description,
      start_url: './',
      display: 'browser',
      background_color: '#0b0908',
      theme_color: '#0b0908',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    },
    null,
    2
  ) + '\n'
);
console.log(`- icon set written${exists(logo) ? '' : ' (stand-in mark until logo.svg is supplied)'}`);
writeManifest(manifest);
