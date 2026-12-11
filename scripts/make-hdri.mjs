#!/usr/bin/env node
/**
 * make-hdri: shrinks assets-source/hdri/studio.hdr for use as environment light only.
 * Output: public/hdri/studio.hdr (512 x 256) and public/hdri/studio-m.hdr (256 x 128).
 * Reads and writes Radiance RGBE directly, so it needs no extra tools.
 */
import fs from 'node:fs';
import { exists, fileStamp, mb, pub, readManifest, src, stamp, writeManifest } from './lib.mjs';

function readHdr(buffer) {
  let pos = 0;
  const line = () => {
    let s = '';
    while (pos < buffer.length && buffer[pos] !== 0x0a) s += String.fromCharCode(buffer[pos++]);
    pos++;
    return s;
  };
  if (!/^#\?(RADIANCE|RGBE)/.test(line())) throw new Error('not a Radiance HDR file');
  for (let l = line(); l !== ''; l = line());
  const m = /^-Y (\d+) \+X (\d+)$/.exec(line());
  if (!m) throw new Error('unsupported HDR orientation');
  const h = +m[1];
  const w = +m[2];
  const rgbe = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    if (buffer[pos] === 2 && buffer[pos + 1] === 2 && !(buffer[pos + 2] & 0x80)) {
      pos += 4; // new-style run-length encoding, one channel at a time
      for (let c = 0; c < 4; c++) {
        let x = 0;
        while (x < w) {
          let count = buffer[pos++];
          if (count > 128) {
            count -= 128;
            const v = buffer[pos++];
            while (count--) rgbe[(y * w + x++) * 4 + c] = v;
          } else {
            while (count--) rgbe[(y * w + x++) * 4 + c] = buffer[pos++];
          }
        }
      }
    } else {
      for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) rgbe[(y * w + x) * 4 + c] = buffer[pos++];
    }
  }
  const rgb = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const e = rgbe[i * 4 + 3];
    const f = e ? Math.pow(2, e - 136) : 0;
    rgb[i * 3] = rgbe[i * 4] * f;
    rgb[i * 3 + 1] = rgbe[i * 4 + 1] * f;
    rgb[i * 3 + 2] = rgbe[i * 4 + 2] * f;
  }
  return { w, h, rgb };
}

/** Box filter down to the target size. Source dimensions must be whole multiples. */
function shrink({ w, h, rgb }, tw, th) {
  const fx = w / tw;
  const fy = h / th;
  const out = new Float32Array(tw * th * 3);
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = Math.floor(y * fy); yy < Math.floor((y + 1) * fy); yy++) {
        for (let xx = Math.floor(x * fx); xx < Math.floor((x + 1) * fx); xx++) {
          const i = (yy * w + xx) * 3;
          r += rgb[i]; g += rgb[i + 1]; b += rgb[i + 2]; n++;
        }
      }
      const o = (y * tw + x) * 3;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
    }
  }
  return { w: tw, h: th, rgb: out };
}

function writeHdr({ w, h, rgb }) {
  const head = Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`, 'ascii');
  const chunks = [head];
  const row = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const max = Math.max(rgb[i], rgb[i + 1], rgb[i + 2]);
      if (max < 1e-32) {
        row[x] = row[w + x] = row[2 * w + x] = row[3 * w + x] = 0;
      } else {
        let e = Math.ceil(Math.log2(max));
        if (max / Math.pow(2, e) >= 1) e++;
        const f = 256 / Math.pow(2, e);
        row[x] = Math.min(255, rgb[i] * f);
        row[w + x] = Math.min(255, rgb[i + 1] * f);
        row[2 * w + x] = Math.min(255, rgb[i + 2] * f);
        row[3 * w + x] = e + 128;
      }
    }
    // Run-length encode each channel of the scanline.
    const line = [2, 2, (w >> 8) & 0xff, w & 0xff];
    for (let c = 0; c < 4; c++) {
      const base = c * w;
      let x = 0;
      while (x < w) {
        let run = 1;
        while (x + run < w && run < 127 && row[base + x + run] === row[base + x]) run++;
        if (run >= 3) {
          line.push(128 + run, row[base + x]);
          x += run;
        } else {
          const start = x;
          let len = 0;
          while (x < w && len < 128) {
            let r = 1;
            while (x + r < w && r < 3 && row[base + x + r] === row[base + x]) r++;
            if (r >= 3) break;
            x++;
            len++;
          }
          line.push(len);
          for (let k = 0; k < len; k++) line.push(row[base + start + k]);
        }
      }
    }
    chunks.push(Buffer.from(line));
  }
  return Buffer.concat(chunks);
}

const input = src('hdri', 'studio.hdr');
const manifest = readManifest();
console.log('make-hdri');
if (!exists(input)) {
  console.log('- assets-source/hdri/studio.hdr is missing. The scene falls back to its two lights only.');
  manifest.hdri = null;
} else {
  const image = readHdr(fs.readFileSync(input));
  fs.mkdirSync(pub('hdri'), { recursive: true });
  for (const [name, tw] of [['studio.hdr', 512], ['studio-m.hdr', 256]]) {
    const out = writeHdr(shrink(image, tw, tw / 2));
    fs.writeFileSync(pub('hdri', name), out);
    console.log(`- ${name}: ${tw}x${tw / 2}, ${mb(out.length)}`);
  }
  const v = stamp(fileStamp(input));
  manifest.hdri = { desktop: `hdri/studio.hdr?v=${v}`, mobile: `hdri/studio-m.hdr?v=${v}` };
}
writeManifest(manifest);
