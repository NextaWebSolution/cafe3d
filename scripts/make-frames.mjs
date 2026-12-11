#!/usr/bin/env node
/**
 * make-frames: turns each clip in assets-source/footage/ into a scroll-scrubbed image sequence.
 *
 *   node scripts/make-frames.mjs            all four scenes
 *   node scripts/make-frames.mjs s4-espresso
 *
 * Per scene it writes numbered WebP frames to
 *   public/seq/<scene>/desktop/   1600 px wide, 16:9
 *   public/seq/<scene>/mobile/    centred 4:5 crop, 800 px wide
 * plus poster.webp and poster-m.webp (the first frame, shown while a sequence loads),
 * still.webp and still-m.webp (one representative frame for the still presentation),
 * and updates the asset manifest.
 * The same colour grade is applied to every clip.
 *
 * Budget per scene: 6 MB desktop, 2.5 MB mobile. To stay inside it the script lowers WebP
 * quality first, then the frame count (down to 90), then softens the picture, and only as a
 * last resort goes below 90 frames. It tests
 * each setting on 8 sample frames, so the full encode normally runs once.
 *
 * When a clip is missing it builds a labelled stand-in from assets-source/stills/:
 *   <name>-standin.mp4   an animated stand-in, if present
 *   <name>.jpg           otherwise a graded still with a slow push
 * Dropping the real clip in assets-source/footage/ and running this again replaces it.
 *
 * Optional sidecar next to a clip, same name with .json:
 *   { "in": 1.2, "out": 9.4,                       trim, seconds
 *     "center": [0.5, 0.5],                        crop centre, fractions of the source frame
 *     "desktopZoom": 1.3,                          tighter desktop crop
 *     "extractStart": 4.0, "extractEnd": 30.0,     S4 only: retimed to scroll progress 0.15 to 0.8
 *     "cupCenter": [0.5, 0.5], "rimRadius": 0.2,   S5 only: cup in the last frame, radius as a fraction of frame height
 *     "handleAngle": 0 }                           S5 only: degrees, 0 is handle to the right
 */
import fs from 'node:fs';
import path from 'node:path';
import { GRADE, STANDIN_PREGRADE, dirBytes, exists, ffmpeg, fileStamp, mb, need, probe, pub, readManifest, readSidecar, src, stamp, writeManifest } from './lib.mjs';

const SCENES = {
  // stillAt: which moment represents the scene in the still presentation (reduced motion, fallback).
  's3-roast': { clip: 's3-roast.mp4', frames: 120, push: 0.1, stillAt: 0.5 },
  's4-espresso': { clip: 's4-espresso.mp4', frames: 150, push: 0, retime: true, stillAt: 0.62 },
  's5-latte': { clip: 's5-latte-art.mp4', frames: 120, push: 0, cup: true, stillAt: 1 },
  's7-cafe': { clip: 's7-walkthrough.mp4', frames: 150, push: 0.16, mobileClip: 's7-walkthrough-mobile.mp4', stillAt: 0.5 },
};
const SETS = {
  desktop: { w: 1600, h: 900, budget: 6_000_000, quality: 62 },
  mobile: { w: 800, h: 1000, budget: 2_500_000, quality: 58 },
};
const STANDIN_FRAMES = 90;
const MIN_FRAMES = 90;
/** Lower WebP quality first, then the frame count, then softening: whatever it takes to stay inside the budget. */
const QUALITIES = [62, 58, 52, 46, 40, 34, 28];
const MIN_QUALITY = 28;
/** Last resort only, when a very detailed clip cannot fit at 90 frames. */
const FLOOR_FRAMES = 48;

/** Crop rectangle in source pixels for a target aspect, zoom and centre. */
function cropRect(sw, sh, aspect, zoom, cx, cy) {
  let w = Math.min(sw, sh * aspect) / zoom;
  let h = w / aspect;
  w = Math.floor(w / 2) * 2;
  h = Math.floor(h / 2) * 2;
  const x = Math.round(Math.min(Math.max(cx * sw - w / 2, 0), sw - w));
  const y = Math.round(Math.min(Math.max(cy * sh - h / 2, 0), sh - h));
  return { x, y, w, h };
}

/** Extra softening, used only when quality and frame count alone cannot meet the budget. */
const SOFTEN = ['', 'hqdn3d=3:3:6:6,', 'hqdn3d=6:5:8:8,gblur=sigma=0.7,', 'hqdn3d=8:6:10:10,gblur=sigma=1.3,'];

function encode({ input, isStill, standin, info, set, frames, quality, side, scene, outDir, soften = 0 }) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const cfg = SETS[set];
  const [cx, cy] = side.center || [0.5, 0.5];
  const zoom = set === 'desktop' ? side.desktopZoom || 1 : 1;
  const rect = cropRect(info.width, info.height, cfg.w / cfg.h, zoom, cx, cy);
  const pre = `${SOFTEN[soften]}${standin ? `${STANDIN_PREGRADE},` : ''}`;
  const crop = `crop=${rect.w}:${rect.h}:${rect.x}:${rect.y}`;
  const webp = ['-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '5', '-an'];

  if (isStill) {
    // A graded still with a slow push. Worked at double size so the push stays smooth.
    const push = scene.push || 0;
    const zp =
      `scale=${cfg.w * 2}:${cfg.h * 2}:flags=lanczos,` +
      `zoompan=z='1+${push}*on/${Math.max(1, frames - 1)}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${cfg.w}x${cfg.h}:fps=25`;
    ffmpeg(['-loop', '1', '-i', input, '-vf', `${crop},${pre}${GRADE},${zp}`, '-frames:v', String(frames), ...webp, path.join(outDir, '%04d.webp')]);
  } else {
    const start = side.in ?? 0;
    const end = side.out ?? info.duration;
    // Segments let S4 place the extraction at scroll progress 0.15 to 0.8.
    let segments = [[start, end, frames]];
    if (scene.retime && side.extractStart != null && side.extractEnd != null) {
      const a = Math.round(frames * 0.15);
      const b = Math.round(frames * 0.65);
      segments = [
        [start, side.extractStart, a],
        [side.extractStart, side.extractEnd, b],
        [side.extractEnd, end, frames - a - b],
      ];
    }
    let n = 1;
    for (const [from, to, count] of segments) {
      if (count <= 0 || to <= from) continue;
      const fps = count / (to - from);
      ffmpeg([
        '-ss', String(from), '-t', String(to - from), '-i', input,
        '-vf', `fps=${fps.toFixed(6)},${crop},${pre}${GRADE},scale=${cfg.w}:${cfg.h}:flags=lanczos`,
        '-frames:v', String(count), '-start_number', String(n), ...webp, path.join(outDir, '%04d.webp'),
      ]);
      n += count;
    }
  }
  const made = fs.readdirSync(outDir).filter((f) => f.endsWith('.webp')).length;
  return { count: made, bytes: dirBytes(outDir, '.webp'), rect };
}

function buildScene(id, manifest) {
  const scene = SCENES[id];
  const real = src('footage', scene.clip);
  const base = scene.clip.replace(/\.[^.]+$/, '');
  const standinClip = src('stills', `${base}-standin.mp4`);
  const still = src('stills', `${base}.jpg`);
  let input = null;
  let placeholder = false;
  let isStill = false;
  if (exists(real)) input = real;
  else if (exists(standinClip)) [input, placeholder] = [standinClip, true];
  else if (exists(still)) [input, placeholder, isStill] = [still, true, true];
  if (!input) {
    console.log(`- ${id}: no clip and no stand-in still. Skipped.`);
    delete manifest.sequences[id];
    fs.rmSync(pub('seq', id), { recursive: true, force: true });
    return;
  }

  const side = readSidecar(input);
  const entry = { clip: scene.clip, placeholder, source: path.relative(src(), input) };
  let frames = placeholder && isStill ? STANDIN_FRAMES : scene.frames;
  const counts = {};

  for (const set of Object.keys(SETS)) {
    let setInput = input;
    let setSide = side;
    let setStill = isStill;
    if (set === 'mobile' && scene.mobileClip && !placeholder && exists(src('footage', scene.mobileClip))) {
      setInput = src('footage', scene.mobileClip);
      setSide = readSidecar(setInput);
      setStill = false;
    }
    const info = probe(setInput);
    const outDir = pub('seq', id, set);
    // Find the best settings on 8 sample frames first, so the full encode normally runs once.
    const budget = SETS[set].budget;
    const sampleDir = `${outDir}-sample`;
    const options = { input: setInput, isStill: setStill, standin: placeholder && isStill, info, set, side: setSide, scene };
    const fits = (quality, soften, count) => {
      const sample = encode({ ...options, frames: 8, quality, soften, outDir: sampleDir });
      return (sample.bytes / sample.count) * count <= budget * 0.94;
    };
    const ladder = [];
    for (const q of QUALITIES.filter((q) => q <= SETS[set].quality)) ladder.push([q, 0, frames]);
    for (let n = Math.round(frames * 0.85); n > MIN_FRAMES; n = Math.round(n * 0.85)) ladder.push([MIN_QUALITY, 0, n]);
    const least = Math.min(frames, MIN_FRAMES);
    for (const soften of [0, 1, 2]) ladder.push([MIN_QUALITY, soften, least]);
    for (let n = Math.round(least * 0.85); n >= FLOOR_FRAMES; n = Math.round(n * 0.85)) ladder.push([MIN_QUALITY, 2, n]);
    ladder.push([MIN_QUALITY, 3, FLOOR_FRAMES]);
    let step = ladder.findIndex(([q, soften, n]) => fits(q, soften, n));
    if (step < 0) step = ladder.length - 1;
    fs.rmSync(sampleDir, { recursive: true, force: true });
    let quality;
    let soften;
    let result;
    for (;;) {
      [quality, soften, frames] = ladder[step];
      result = encode({ ...options, frames, quality, soften, outDir });
      if (result.bytes <= budget || step >= ladder.length - 1) break;
      step++;
    }
    counts[set] = result.count;
    entry[set] = { w: SETS[set].w, h: SETS[set].h, count: result.count, bytes: result.bytes, quality, soften };

    // Cup position for the S5 to S6 match cut, converted from source-frame to output-frame fractions.
    if (scene.cup) {
      const [ux, uy] = setSide.cupCenter || [0.5, 0.5];
      const r = setSide.rimRadius ?? 0.2;
      entry[set].cup = {
        x: +((ux * info.width - result.rect.x) / result.rect.w).toFixed(4),
        y: +((uy * info.height - result.rect.y) / result.rect.h).toFixed(4),
        r: +((r * info.height) / result.rect.h).toFixed(4),
        handle: setSide.handleAngle || 0,
      };
    }
    fs.copyFileSync(path.join(outDir, '0001.webp'), pub('seq', id, set === 'desktop' ? 'poster.webp' : 'poster-m.webp'));
    const stillIndex = Math.min(result.count, Math.max(1, Math.round(scene.stillAt * (result.count - 1)) + 1));
    fs.copyFileSync(path.join(outDir, `${String(stillIndex).padStart(4, '0')}.webp`), pub('seq', id, set === 'desktop' ? 'still.webp' : 'still-m.webp'));
    const over = result.bytes > SETS[set].budget ? '  OVER BUDGET' : '';
    console.log(`- ${id} ${set}: ${result.count} frames, quality ${quality}${soften ? `, soften ${soften}` : ''}, ${mb(result.bytes)} of ${mb(SETS[set].budget)}${over}`);
  }

  // Each set keeps its own frame count: the phone set may need fewer frames to fit its smaller budget.
  entry.count = counts.desktop;

  // With a real S5 clip and its cup data, the 3D cup takes its surface from the last frame.
  if (scene.cup && !placeholder && side.cupCenter && side.rimRadius) {
    const info = probe(input);
    const r = side.rimRadius * info.height * 0.94;
    const x = Math.round(side.cupCenter[0] * info.width - r);
    const y = Math.round(side.cupCenter[1] * info.height - r);
    fs.mkdirSync(pub('tex'), { recursive: true });
    ffmpeg(['-sseof', '-0.2', '-i', input, '-vf', `crop=${Math.round(r * 2)}:${Math.round(r * 2)}:${x}:${y},${GRADE},scale=512:512`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', pub('tex', 'latte-top.webp')]);
    manifest.tex.latteTop = { file: 'tex/latte-top.webp' };
  } else if (scene.cup) {
    delete manifest.tex.latteTop;
    fs.rmSync(pub('tex', 'latte-top.webp'), { force: true });
  }

  entry.v = stamp(fileStamp(input), entry.desktop.count, entry.mobile.count, entry.desktop.bytes, entry.mobile.bytes);
  manifest.sequences[id] = entry;
}

need('ffmpeg');
need('ffprobe');
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const manifest = readManifest();
console.log('make-frames');
for (const id of Object.keys(SCENES)) {
  if (only.length && !only.includes(id)) continue;
  buildScene(id, manifest);
}
writeManifest(manifest);
