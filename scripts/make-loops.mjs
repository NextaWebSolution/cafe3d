#!/usr/bin/env node
/**
 * make-loops: the five S8 loops as ordinary muted MP4 files.
 *
 * Source: assets-source/loops/<id>.mp4. Output per loop in public/video/:
 *   <id>-720.mp4   at most 1.2 MB     <id>-480.mp4   at most 700 KB     <id>-poster.webp
 * When a clip is missing it builds a 4 second stand-in from assets-source/stills/<id>.jpg:
 * a graded still with a slow push that eases out and back, so the loop point is invisible.
 */
import fs from 'node:fs';
import { GRADE, STANDIN_PREGRADE, exists, ffmpeg, fileStamp, mb, need, probe, pub, readManifest, src, stamp, writeManifest } from './lib.mjs';

// Aspect ratio of each tile in the S8 grid.
const LOOPS = {
  's8-barista': 4 / 5,
  's8-serve': 1,
  's8-friends': 1,
  's8-dessert': 4 / 5,
  's8-room': 3 / 2,
};
const SIZES = [
  { key: 'large', tag: '720', short: 720, budget: 1_200_000 },
  { key: 'small', tag: '480', short: 480, budget: 700_000 },
];
const even = (n) => Math.round(n / 2) * 2;

need('ffmpeg');
need('ffprobe');
const manifest = readManifest();
fs.mkdirSync(pub('video'), { recursive: true });
console.log('make-loops');

for (const [id, aspect] of Object.entries(LOOPS)) {
  const clip = src('loops', `${id}.mp4`);
  const still = src('stills', `${id}.jpg`);
  const real = exists(clip);
  const input = real ? clip : exists(still) ? still : null;
  if (!input) {
    console.log(`- ${id}: no clip and no stand-in still. Skipped.`);
    delete manifest.loops[id];
    continue;
  }
  const info = probe(input);
  let cw = Math.min(info.width, info.height * aspect);
  let ch = cw / aspect;
  cw = Math.floor(cw / 2) * 2;
  ch = Math.floor(ch / 2) * 2;
  const crop = `crop=${cw}:${ch}:${Math.round((info.width - cw) / 2)}:${Math.round((info.height - ch) / 2)}`;
  const entry = { placeholder: !real, poster: `video/${id}-poster.webp` };

  for (const size of SIZES) {
    const w = even(aspect >= 1 ? size.short * aspect : size.short);
    const h = even(aspect >= 1 ? size.short : size.short / aspect);
    const out = pub('video', `${id}-${size.tag}.mp4`);
    const filters = real
      ? `${crop},${GRADE},scale=${w}:${h}:flags=lanczos,fps=25`
      : `${crop},${STANDIN_PREGRADE},${GRADE},scale=${w * 2}:${h * 2}:flags=lanczos,` +
        `zoompan=z='1+0.05*(1-cos(2*PI*on/100))/2':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=100:s=${w}x${h}:fps=25`;
    let crf = 25;
    for (;;) {
      const inputArgs = real ? ['-t', '5', '-i', input] : ['-loop', '1', '-i', input];
      ffmpeg([
        ...inputArgs, '-vf', filters, ...(real ? [] : ['-frames:v', '100']),
        '-an', '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-preset', 'slow', '-crf', String(crf),
        '-movflags', '+faststart', out,
      ]);
      if (fs.statSync(out).size <= size.budget || crf >= 40) break;
      crf += 2;
    }
    const bytes = fs.statSync(out).size;
    entry[size.key] = `video/${id}-${size.tag}.mp4`;
    entry[`${size.key}Bytes`] = bytes;
    console.log(`- ${id} ${size.tag}p: ${w}x${h}, crf ${crf}, ${mb(bytes)} of ${mb(size.budget)}${bytes > size.budget ? '  OVER BUDGET' : ''}`);
  }
  ffmpeg(['-i', pub('video', `${id}-720.mp4`), '-frames:v', '1', '-c:v', 'libwebp', '-quality', '70', pub('video', `${id}-poster.webp`)]);
  entry.v = stamp(fileStamp(input), entry.largeBytes, entry.smallBytes);
  manifest.loops[id] = entry;
}
writeManifest(manifest);
