#!/usr/bin/env node
/**
 * npm run measure
 * Reads dist/ and reports every byte budget from section 9 of the brief.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { root } from './lib.mjs';

const dist = path.join(root, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('dist/ not found. Run "npm run build" first.');
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/data/assets.manifest.json'), 'utf8'));
const size = (f) => fs.statSync(f).size;
const gz = (f) => zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length;
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const MB = (n) => `${(n / 1e6).toFixed(2)} MB`;
const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])) : []);
const dirSize = (dir, test = () => true) => walk(dir).filter(test).reduce((a, f) => a + size(f), 0);
const verdict = (value, cap) => (value <= cap ? 'PASS' : 'FAIL');

/* ---- JavaScript needed before S1 is interactive: the entry, the film core, the GL stage and S1 ---- */
const assets = path.join(dist, 'assets');
const files = fs.readdirSync(assets);
const find = (prefix) => files.find((f) => f.startsWith(prefix) && f.endsWith('.js'));
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const entry = (/src="\.\/assets\/([^"]+\.js)"/.exec(html) || [])[1];
const closure = new Set();
const follow = (file) => {
  if (!file || closure.has(file) || !fs.existsSync(path.join(assets, file))) return;
  closure.add(file);
  const code = fs.readFileSync(path.join(assets, file), 'utf8');
  for (const m of code.matchAll(/(?:from|import)\s*"\.\/([^"]+\.js)"/g)) follow(m[1]);
};
for (const start of [entry, find('film-'), find('stage-'), find('s1-')]) follow(start);
let jsGz = 0;
const jsRows = [...closure].map((f) => {
  const g = gz(path.join(assets, f));
  jsGz += g;
  return `  ${f.padEnd(34)} ${kb(g)}`;
});
const fonts = files.filter((f) => f.endsWith('.woff2'));
const fontBytes = fonts.reduce((a, f) => a + size(path.join(assets, f)), 0);
const cssGz = files.filter((f) => f.endsWith('.css')).reduce((a, f) => a + gz(path.join(assets, f)), 0);

console.log('BEFORE S1 IS INTERACTIVE');
console.log(jsRows.join('\n'));
console.log(`  JavaScript, gzipped: ${kb(jsGz)} of 400 KB  ${verdict(jsGz, 400 * 1024)}`);
console.log(`  Fonts: ${kb(fontBytes)} of 150 KB  ${verdict(fontBytes, 150 * 1024)}  (${fonts.length} files)`);
console.log(`  CSS, gzipped: ${kb(cssGz)}   HTML, gzipped: ${kb(gz(path.join(dist, 'index.html')))}`);

/* ---- per-scene sequences ---- */
console.log('\nSEQUENCES (cap 6 MB desktop, 2.5 MB mobile per scene)');
let seqDesktop = 0;
let seqMobile = 0;
for (const [id, s] of Object.entries(manifest.sequences)) {
  const d = dirSize(path.join(dist, 'seq', id, 'desktop'));
  const m = dirSize(path.join(dist, 'seq', id, 'mobile'));
  seqDesktop += d;
  seqMobile += m;
  console.log(`  ${id.padEnd(12)} ${String(s.desktop.count || s.count).padStart(3)}/${String(s.mobile.count || s.count).padEnd(3)} frames  desktop ${MB(d)} ${verdict(d, 6e6)}  mobile ${MB(m)} ${verdict(m, 2.5e6)}${s.placeholder ? '  (stand-in)' : ''}`);
}

/* ---- loops ---- */
console.log('\nS8 LOOPS (cap 1.2 MB at 720p, 700 KB at 480p)');
let loopLarge = 0;
let loopSmall = 0;
for (const [id, l] of Object.entries(manifest.loops)) {
  const a = size(path.join(dist, l.large));
  const b = size(path.join(dist, l.small));
  loopLarge += a;
  loopSmall += b;
  console.log(`  ${id.padEnd(12)} 720p ${MB(a)} ${verdict(a, 1.2e6)}  480p ${MB(b)} ${verdict(b, 7e5)}${l.placeholder ? '  (stand-in)' : ''}`);
}

/* ---- models ---- */
const models = walk(path.join(dist, 'models')).filter((f) => f.endsWith('.glb') && !f.includes(`${path.sep}mobile${path.sep}`));
const modelsMobile = walk(path.join(dist, 'models', 'mobile')).filter((f) => f.endsWith('.glb'));
const modelBytes = models.reduce((a, f) => a + size(f), 0);
const modelMobileBytes = modelsMobile.reduce((a, f) => a + size(f), 0);
const largest = models.reduce((a, f) => Math.max(a, size(f)), 0);
console.log('\nMODELS');
console.log(`  ${models.length} GLB files, ${MB(modelBytes)} of 5 MB  ${verdict(modelBytes, 5e6)}   largest ${MB(largest)} of 1.5 MB  ${verdict(largest, 1.5e6)}`);
if (!models.length) console.log('  none yet: every model is built in code, so this budget is unused');

/* ---- whole film ---- */
const posters = dirSize(path.join(dist, 'posters'));
const posterSeq = walk(path.join(dist, 'seq')).filter((f) => /poster(-m)?\.webp$/.test(f));
const sfx = dirSize(path.join(dist, 'sfx'));
const hdri = fs.existsSync(path.join(dist, 'hdri/studio.hdr')) ? size(path.join(dist, 'hdri/studio.hdr')) : 0;
const hdriM = fs.existsSync(path.join(dist, 'hdri/studio-m.hdr')) ? size(path.join(dist, 'hdri/studio-m.hdr')) : 0;
const products = dirSize(path.join(dist, 'img', 'products'), (f) => !f.endsWith('-m.webp'));
const productsM = dirSize(path.join(dist, 'img', 'products'), (f) => f.endsWith('-m.webp'));
const jsAll = files.filter((f) => f.endsWith('.js')).reduce((a, f) => a + gz(path.join(assets, f)), 0);
const code = jsAll + cssGz + fontBytes + gz(path.join(dist, 'index.html'));
const posterD = posterSeq.filter((f) => f.endsWith('poster.webp')).reduce((a, f) => a + size(f), 0);
const posterM = posterSeq.filter((f) => f.endsWith('poster-m.webp')).reduce((a, f) => a + size(f), 0);
const rows = [
  ['Sequences', seqDesktop, seqMobile],
  ['Sequence posters', posterD, posterM],
  ['S8 loops and their posters', loopLarge + dirSize(path.join(dist, 'video'), (f) => f.endsWith('.webp')), loopSmall + dirSize(path.join(dist, 'video'), (f) => f.endsWith('.webp'))],
  ['Models', modelBytes, modelMobileBytes],
  ['Product cut-outs', products, productsM],
  ['HDRI', hdri, hdriM],
  ['Audio, only after unmute', sfx, sfx],
  ['JS and CSS (gzipped), fonts, HTML', code, code],
];
let totalD = 0;
let totalM = 0;
console.log('\nWHOLE FILM TRANSFERRED');
for (const [name, d, m] of rows) {
  totalD += d;
  totalM += m;
  console.log(`  ${name.padEnd(36)} desktop ${MB(d).padStart(9)}   phone ${MB(m).padStart(9)}`);
}
console.log(`  ${'TOTAL'.padEnd(36)} desktop ${MB(totalD).padStart(9)} of 40 MB ${verdict(totalD, 40e6)}   phone ${MB(totalM).padStart(9)} of 18 MB ${verdict(totalM, 18e6)}`);
console.log(`\n  Still-presentation posters for the 3D scenes (not loaded by the film): ${MB(posters)}`);
console.log(`  dist/ on disk: ${MB(dirSize(dist))}`);
